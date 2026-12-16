import SignalsmithStretch, { type StretchNode } from 'signalsmith-stretch'
import { renderLoop, buildPlainLoop, keyOf, isPlain, type LoopKey } from './loopRender'

/**
 * Motor de audio de WaveLoop. Sin dependencias de Vue.
 *
 * Tres "voces" se reparten la reproducción, siempre siguiendo el mismo modelo de tiempo:
 * - Audio original (AudioBufferSourceNode) al 100 % y sin cambio de afinación.
 * - Bucle precalculado (ver loopRender.ts) con el bucle activo: sin cortes en B→A.
 * - Signalsmith Stretch en tiempo real (WASM + AudioWorklet) para todo lo demás y
 *   mientras se precalcula el bucle.
 * - La posición del cabezal se calcula con un modelo determinista de los mismos
 *   segmentos que programamos en el worklet: así el cabezal se mueve liso a 60 fps
 *   sin esperar mensajes del hilo de audio.
 */

export type EngineState = 'idle' | 'loading' | 'ready' | 'playing' | 'error'

export interface LoadedAudio {
  duration: number
  sampleRate: number
  channels: number
  /** Mezcla mono (L+R)/2, para pintar la onda y buscar cruces por cero. */
  mono: Float32Array
}

interface Segment {
  output: number // tiempo del AudioContext en el que empieza el segmento
  input: number // posición en la canción en ese instante (s)
  rate: number
  active: boolean
  loopStart: number
  loopEnd: number
  /** Fin efectivo cuando suena el bucle precalculado (su duración exacta puede diferir unos ms de B). */
  voiceLoopEnd?: number
}

type Listener = () => void
type WrapListener = (wrapTime: number) => void

const MIN_LOOP = 0.05
const FADE = 0.005 // s, fundido al cambiar de voz (saltos y pausas)
/**
 * Fundido al cambiar de voz sin saltar (p. ej. del bucle precalculado al estirador
 * al coger A/B, y de vuelta al soltarlos). Las dos voces suenan igual pero no están
 * en fase: con 5 ms se oía un golpecito; con 40 ms el paso es inaudible.
 */
const SWAP_FADE = 0.04
const CACHE_MAX = 6

interface Voice {
  src: AudioBufferSourceNode
  gain: GainNode
  start: number
}

export class AudioEngine {
  ctx: AudioContext | null = null
  private node: StretchNode | null = null
  private gain: GainNode | null = null
  private stretchGain: GainNode | null = null
  private audio: AudioBuffer | null = null
  private voices: Voice[] = []
  private loopCache = new Map<string, AudioBuffer>()
  private plainLoop: { k: string; buf: AudioBuffer } | null = null
  private plainTimer: number | null = null
  private rendering: string | null = null
  private queued: LoopKey | null = null
  private renderTimer: number | null = null
  /** Qué voz suena ahora (para depurar y para la interfaz). */
  voice: 'original' | 'bucle' | 'tiempo real' | 'ninguna' = 'ninguna'
  private initPromise: Promise<void> | null = null
  private segs: Segment[] = [{ output: 0, input: 0, rate: 1, active: false, loopStart: 0, loopEnd: 0 }]
  private lead = 0.05
  private endTimer: number | null = null
  /** Voz original con bucle nativo que suena ahora: A/B se le cambian en caliente. */
  private liveLoop: Voice | null = null
  /** Duración del fundido para la próxima reprogramación. */
  private fade = FADE
  private listeners = new Set<Listener>()
  private beforeWrapListeners = new Set<WrapListener>()
  private wrapListeners = new Set<Listener>()
  /** Próximo salto B→A ya anunciado (tiempo del contexto) y si ya se contó. */
  private announcedWrap: number | null = null
  /** Cambio de velocidad programado para el próximo salto (aún no efectivo). */
  private pendingRate: { rate: number; at: number } | null = null
  // Reloj suavizado
  private clockT = 0
  private clockPerf = 0

  state: EngineState = 'idle'
  duration = 0
  sampleRate = 48000
  rate = 1
  semitones = 0
  loopA = 0
  loopB = 0
  loopEnabled = false

  onChange(fn: Listener) {
    this.listeners.add(fn)
    return () => this.listeners.delete(fn)
  }
  private emit() {
    this.listeners.forEach((fn) => fn())
  }
  /** Se llama ~0,15 s antes de cada salto B→A con el instante exacto del salto. */
  onBeforeWrap(fn: WrapListener) {
    this.beforeWrapListeners.add(fn)
    return () => this.beforeWrapListeners.delete(fn)
  }
  /** Se llama justo después de cada salto B→A (una repetición completada). */
  onWrap(fn: Listener) {
    this.wrapListeners.add(fn)
    return () => this.wrapListeners.delete(fn)
  }

  /** Crear el AudioContext. Llamar dentro de un gesto del usuario si es posible. */
  ensureContext(): AudioContext {
    if (!this.ctx) {
      this.ctx = new AudioContext({ latencyHint: 'interactive' })
      this.ctx.onstatechange = () => this.emit()
    }
    return this.ctx
  }

  private init(): Promise<void> {
    if (this.initPromise) return this.initPromise
    this.initPromise = (async () => {
      const ctx = this.ensureContext()
      // Ojo: el worklet necesita al menos una entrada (aunque no se conecte nada);
      // con numberOfInputs: 0 falla en pausa y deja de procesar para siempre.
      const node = await SignalsmithStretch(ctx, {
        numberOfInputs: 1,
        numberOfOutputs: 1,
        outputChannelCount: [2],
      })
      node.onprocessorerror = () => {
        this.state = 'error'
        this.emit()
      }
      await node.configure({ blockMs: null, preset: 'default', splitComputation: true })
      const gain = ctx.createGain()
      const stretchGain = ctx.createGain()
      stretchGain.gain.value = 0
      node.connect(stretchGain).connect(gain).connect(ctx.destination)
      this.stretchGain = stretchGain
      const latency = await node.latency()
      // Programar los cambios un poco por delante para que entren limpios.
      this.lead = Math.min(Math.max(latency * 0.6, 0.03), 0.15)
      this.node = node
      this.gain = gain
    })()
    return this.initPromise
  }

  get contextSuspended() {
    return !!this.ctx && this.ctx.state !== 'running'
  }

  async resume() {
    if (this.ctx && this.ctx.state !== 'running') await this.ctx.resume().catch(() => {})
  }

  async load(data: ArrayBuffer): Promise<LoadedAudio> {
    this.state = 'loading'
    this.emit()
    try {
      await this.init()
      const ctx = this.ctx!
      const node = this.node!
      this.pauseInternal()
      this.stopVoices(0)
      this.loopCache.clear()
      this.plainLoop = null
      this.queued = null
      await node.dropBuffers()
      const audio = await ctx.decodeAudioData(data)
      const channels = Math.min(audio.numberOfChannels, 2)
      const copies: Float32Array[] = []
      for (let c = 0; c < channels; c++) copies.push(new Float32Array(audio.getChannelData(c)))
      const len = audio.length
      const mono = new Float32Array(len)
      if (channels === 1) mono.set(copies[0])
      else {
        const l = copies[0], r = copies[1]
        for (let i = 0; i < len; i++) mono[i] = (l[i] + r[i]) * 0.5
      }
      await node.addBuffers(copies, copies.map((c) => c.buffer))
      this.audio = audio
      this.duration = audio.duration
      this.sampleRate = audio.sampleRate
      this.loopA = 0
      this.loopB = 0
      this.loopEnabled = false
      this.segs = [{ output: ctx.currentTime, input: 0, rate: this.rate, active: false, loopStart: 0, loopEnd: 0 }]
      await node.schedule({ outputTime: ctx.currentTime, output: ctx.currentTime, active: false, input: 0, rate: this.rate, semitones: this.semitones, loopStart: 0, loopEnd: 0 })
      this.state = 'ready'
      this.emit()
      return { duration: audio.duration, sampleRate: audio.sampleRate, channels: audio.numberOfChannels, mono }
    } catch (err) {
      this.state = 'error'
      this.emit()
      throw err
    }
  }

  unload() {
    this.pauseInternal()
    this.stopVoices(0)
    this.loopCache.clear()
    this.audio = null
    this.node?.dropBuffers()
    this.duration = 0
    this.state = 'idle'
    this.emit()
  }

  // ---------- Modelo de tiempo ----------

  private segAt(t: number): Segment {
    let seg = this.segs[0]
    for (const s of this.segs) if (s.output <= t) seg = s
    return seg
  }

  private inputAt(t: number): number {
    const seg = this.segAt(t)
    if (!seg.active) return seg.input
    let p = seg.input + Math.max(0, t - seg.output) * seg.rate
    const end = seg.voiceLoopEnd ?? seg.loopEnd
    const len = end - seg.loopStart
    if (len > 0 && p >= end) p = seg.loopStart + ((p - seg.loopStart) % len)
    return p
  }

  /**
   * Tiempo del contexto que está sonando ahora mismo, suavizado.
   * `currentTime` avanza a saltos (bloques de 128 muestras o más), lo que haría
   * temblar la onda al seguir al cabezal. Se extrapola con performance.now() y se
   * corrige poco a poco hacia el valor real, sin ir nunca hacia atrás.
   */
  private hearNow(perfNow?: number): number {
    const ctx = this.ctx!
    const perf = perfNow ?? performance.now()
    let raw: number
    const ts = ctx.getOutputTimestamp?.()
    if (ts && ts.contextTime && ts.performanceTime) raw = ts.contextTime + (perf - ts.performanceTime) / 1000
    else raw = ctx.currentTime - (ctx.outputLatency || ctx.baseLatency || 0)
    if (!this.clockPerf || perf - this.clockPerf > 250 || perf < this.clockPerf) {
      if (perf < this.clockPerf) return this.clockT + (perf - this.clockPerf) / 1000
      this.clockT = raw
      this.clockPerf = perf
      return raw
    }
    const predicted = this.clockT + (perf - this.clockPerf) / 1000
    const err = raw - predicted
    let est = Math.abs(err) > 0.04 ? raw : predicted + err * 0.06
    if (est < this.clockT) est = this.clockT
    this.clockT = est
    this.clockPerf = perf
    return est
  }

  /**
   * Posición que se está oyendo (segundos de la canción). Para pintar, pasar el
   * `timestamp` de requestAnimationFrame: así el movimiento sigue el ritmo exacto
   * de la pantalla.
   */
  position(perfNow?: number): number {
    if (!this.ctx || this.state === 'idle' || this.state === 'loading') return 0
    if (this.state !== 'playing') return Math.min(Math.max(this.segs[this.segs.length - 1].input, 0), this.duration)
    const p = this.inputAt(this.hearNow(perfNow))
    return Math.min(Math.max(p, 0), this.duration)
  }

  get playing() {
    return this.state === 'playing'
  }

  /** Aplica un cambio en el worklet y en el modelo local a la vez. */
  private apply(changes: Partial<Segment>, at?: number) {
    if (!this.ctx || !this.node) return
    const T = at ?? this.ctx.currentTime + this.lead
    if (at === undefined) {
      this.announcedWrap = null
      // Un cambio manual anula lo programado para el salto
      if (this.pendingRate && this.pendingRate.at >= T) this.pendingRate = null
    }
    this.route(this.pushSeg(changes, T), T)
  }

  /** Añade al modelo un segmento desde T con los cambios dados (sin tocar las voces). */
  private pushSeg(changes: Partial<Segment>, T: number): Segment {
    const prev = this.segAt(T)
    const next: Segment = { ...prev, input: this.inputAt(T), ...changes, output: T, voiceLoopEnd: undefined }
    const kept = this.segs.filter((s) => s.output < T)
    // Conservar solo el segmento vigente y el nuevo.
    const now = this.ctx!.currentTime
    while (kept.length > 1 && kept[1].output <= now) kept.shift()
    if (!kept.length) kept.push({ ...prev })
    kept.push(next)
    this.segs = kept
    return next
  }

  /**
   * Mover A/B mientras suena sin reiniciar nada. Reprogramar la voz en cada
   * movimiento del dedo (≈60 veces/s) metía un microcorte y, en el estirador,
   * un salto de posición cada vez: eso era el «rascado». Aquí solo se cambian los
   * límites del bucle en la voz viva (bucle nativo del navegador o el estirador,
   * sin `input`, así que no busca). Devuelve false si hace falta reprogramar.
   */
  private retargetLoop(): boolean {
    if (!this.ctx || !this.node || !this.playing) return false
    const T = this.ctx.currentTime + this.lead
    const cur = this.segAt(T)
    const f = this.loopFields()
    if (!cur.active || cur.loopEnd - cur.loopStart < MIN_LOOP || f.loopEnd - f.loopStart < MIN_LOOP) return false
    if (this.segs.some((s) => s.output > T)) return false // hay un cambio programado (modo entrenar)
    if (this.inputAt(T) >= f.loopEnd) return false
    if (this.voice === 'original' && this.liveLoop) {
      this.liveLoop.src.loopStart = f.loopStart
      this.liveLoop.src.loopEnd = f.loopEnd
    } else if (this.voice === 'tiempo real') {
      this.node.schedule({ outputTime: T, output: T, loopStart: f.loopStart, loopEnd: f.loopEnd })
    } else return false
    this.announcedWrap = null
    this.pushSeg(f, T)
    // Pedir el bucle sin cortes para cuando A/B se queden quietos
    const key = { a: f.loopStart, b: f.loopEnd, rate: cur.rate, semitones: this.semitones }
    if (this.loopBuffer(key)) this.onLoopReady(keyOf(key))
    return true
  }

  // ---------- Voces ----------

  /** Decide qué voz suena desde T para el segmento dado y la programa. */
  private route(seg: Segment, T: number) {
    const node = this.node!, sg = this.stretchGain!.gain
    const p = seg.input
    const plain = isPlain(seg.rate, this.semitones)
    const loop = seg.loopEnd - seg.loopStart >= MIN_LOOP
    const loopBuf = seg.active && loop ? this.loopBuffer({ a: seg.loopStart, b: seg.loopEnd, rate: seg.rate, semitones: this.semitones }) : null
    const useLoop = !!(loop && loopBuf && p < seg.loopEnd)
    const useStretch = seg.active && !useLoop && !(plain && this.prerender)
    // Al pasar al estirador sin saltar (coger A/B sonando el bucle precalculado), el
    // estirador arranca en silencio y solo se le da paso cuando ya está asentado; mientras,
    // sigue sonando la voz anterior, que en esos instantes es igual de válida.
    const warm = useStretch && this.fade === SWAP_FADE && this.voice !== 'tiempo real' ? 0.12 : 0
    // Lo que estaba programado desde T deja paso a lo nuevo (con un fundido corto)
    this.stopVoices(T + warm)
    this.liveLoop = null
    const stretchOn = (from: number, until?: number) => {
      node.schedule({ outputTime: from, output: from, active: true, input: seg.input, rate: seg.rate, semitones: this.semitones, loopStart: seg.loopStart, loopEnd: seg.loopEnd })
      sg.cancelScheduledValues(from)
      sg.setValueAtTime(0, from)
      if (warm) sg.setValueAtTime(0, from + warm)
      sg.linearRampToValueAtTime(1, from + warm + this.fade)
      if (until !== undefined) stretchOff(until)
    }
    const stretchOff = (from: number) => {
      // El estirador sigue sonando mientras baja su volumen y se apaga al acabar el fundido
      // (apagarlo al empezar convertía el fundido en un corte).
      const fade = this.fade
      const wasOn = this.voice === 'tiempo real' || sg.value > 0
      if (wasOn) {
        node.schedule({ outputTime: from + fade, output: from + fade, active: false })
        sg.cancelScheduledValues(from)
        sg.setValueAtTime(1, from)
        sg.linearRampToValueAtTime(0, from + fade)
      } else {
        node.schedule({ outputTime: from, output: from, active: false })
        sg.cancelScheduledValues(from)
        sg.setValueAtTime(0, from)
      }
    }

    if (!seg.active) {
      stretchOff(T)
      this.voice = 'ninguna'
      return
    }
    if (useLoop && loopBuf) {
      // El modelo de tiempo usa la duración exacta del búfer: el cabezal no se descuadra
      seg.voiceLoopEnd = seg.loopStart + loopBuf.duration * seg.rate
      if (p >= seg.loopStart) {
        stretchOff(T)
        this.startVoice(loopBuf, T, (p - seg.loopStart) / seg.rate, true)
      } else {
        // Antes de A: suena la canción hasta llegar a A y ahí entra el bucle
        const tA = T + (seg.loopStart - p) / seg.rate
        if (plain) {
          stretchOff(T)
          this.startVoice(this.audio!, T, p, false, tA)
        } else stretchOn(T, tA)
        this.startVoice(loopBuf, tA, 0, true)
      }
      this.voice = 'bucle'
    } else if (plain && this.prerender) {
      // Audio original. Con bucle (aún sin empalme preparado): bucle nativo del navegador.
      stretchOff(T)
      const native = loop && p < seg.loopEnd
      const v = this.startVoice(this.audio!, T, p, false, undefined, native ? [seg.loopStart, seg.loopEnd] : undefined)
      if (native) this.liveLoop = v
      this.voice = 'original'
    } else {
      stretchOn(T)
      this.voice = 'tiempo real'
    }
  }

  private startVoice(buffer: AudioBuffer, when: number, offset: number, loop: boolean, stopAt?: number, nativeLoop?: [number, number]): Voice {
    const ctx = this.ctx!
    const src = ctx.createBufferSource()
    src.buffer = buffer
    src.loop = loop
    if (nativeLoop) {
      src.loop = true
      src.loopStart = nativeLoop[0]
      src.loopEnd = nativeLoop[1]
    }
    const g = ctx.createGain()
    g.gain.setValueAtTime(0, when)
    g.gain.linearRampToValueAtTime(1, when + this.fade)
    src.connect(g).connect(this.gain!)
    const off = loop ? offset % buffer.duration : offset
    src.start(when, Math.max(0, off))
    const v: Voice = { src, gain: g, start: when }
    src.onended = () => {
      this.voices = this.voices.filter((x) => x !== v)
      g.disconnect()
    }
    if (stopAt !== undefined) this.fadeOut(v, stopAt)
    this.voices.push(v)
    return v
  }

  private fadeOut(v: Voice, at: number) {
    v.gain.gain.cancelScheduledValues(at)
    v.gain.gain.setValueAtTime(1, at)
    v.gain.gain.linearRampToValueAtTime(0, at + this.fade)
    try {
      v.src.stop(at + this.fade)
    } catch {
      /* ya parada */
    }
  }

  /** Para las voces desde `at`: las que aún no han empezado se cancelan. */
  private stopVoices(at: number) {
    for (const v of this.voices) {
      if (at === 0 || v.start >= at) {
        try {
          v.src.stop()
        } catch {
          /* ya parada */
        }
      } else this.fadeOut(v, at)
    }
  }

  /** Bucle precalculado listo para estos parámetros, o null (y se pide). */
  /** Solo para comparar en pruebas: false = comportamiento antiguo (bucle en el estirador). */
  prerender = true

  private loopBuffer(key: LoopKey): AudioBuffer | null {
    if (!this.prerender) return null
    const k = keyOf(key)
    // Al 100 % sin afinación el bucle es solo copiar audio y fundir el empalme.
    // Se monta cuando A/B dejan de moverse (mientras tanto, bucle nativo del navegador).
    if (isPlain(key.rate, key.semitones) && this.audio) {
      if (this.plainLoop?.k === k) return this.plainLoop.buf
      if (this.plainTimer !== null) clearTimeout(this.plainTimer)
      const audio = this.audio
      this.plainTimer = window.setTimeout(() => {
        this.plainTimer = null
        if (audio !== this.audio) return
        this.plainLoop = { k, buf: buildPlainLoop(audio, key) }
        this.onLoopReady(k)
      }, 120)
      return null
    }
    const hit = this.loopCache.get(k)
    if (hit) return hit
    this.requestLoop(key, false)
    return null
  }

  /** Pide precalcular un bucle (con retardo si viene de un arrastre). */
  requestLoop(key: LoopKey, immediate: boolean) {
    if (!this.audio || this.loopCache.has(keyOf(key))) return
    if (this.renderTimer !== null) clearTimeout(this.renderTimer)
    this.renderTimer = null
    if (immediate) {
      this.queued = key
      void this.pump()
    } else {
      this.renderTimer = window.setTimeout(() => {
        this.renderTimer = null
        this.queued = key
        void this.pump()
      }, 180)
    }
  }

  /** Prepara de antemano el bucle actual a otra velocidad (modo entrenar). */
  prepareLoop(rate: number) {
    if (this.loopB - this.loopA < MIN_LOOP) return
    const key = { a: this.loopA, b: this.loopB, rate, semitones: this.semitones }
    if (isPlain(rate, this.semitones)) {
      // Al 100 %: montarlo ya (es solo copiar audio)
      if (this.audio && this.plainLoop?.k !== keyOf(key)) this.plainLoop = { k: keyOf(key), buf: buildPlainLoop(this.audio, key) }
      return
    }
    if (this.loopCache.has(keyOf(key))) return
    this.queued = key
    void this.pump()
  }

  private async pump(): Promise<void> {
    if (this.rendering || !this.queued || !this.audio) return
    const key = this.queued
    this.queued = null
    const k = keyOf(key)
    if (this.loopCache.has(k)) return this.pump()
    this.rendering = k
    const audio = this.audio
    try {
      const buf = await renderLoop(audio, key)
      if (audio !== this.audio) return
      this.loopCache.set(k, buf)
      while (this.loopCache.size > CACHE_MAX) this.loopCache.delete(this.loopCache.keys().next().value!)
      this.onLoopReady(k)
    } catch (err) {
      console.warn('No se ha podido precalcular el bucle', err)
    } finally {
      this.rendering = null
      if (this.queued) void this.pump()
    }
  }

  /** Si el bucle recién calculado es el que suena, pasar a él sin tocar el plan. */
  private onLoopReady(k: string) {
    if (!this.ctx || !this.playing || this.voice === 'bucle') return
    const T = this.ctx.currentTime + this.lead
    const cur = this.segAt(T)
    if (keyOf({ a: cur.loopStart, b: cur.loopEnd, rate: cur.rate, semitones: this.semitones }) !== k) return
    // Re-programar desde T conservando los cambios futuros (p. ej. una subida del modo entrenar)
    const future = this.segs.filter((s) => s.output > T)
    this.fade = SWAP_FADE
    this.route({ ...cur, input: this.inputAt(T), output: T }, T)
    this.fade = FADE
    for (const f of future) this.route(f, f.output)
    this.emit()
  }

  private loopFields(): Pick<Segment, 'loopStart' | 'loopEnd'> {
    if (this.loopEnabled && this.loopB - this.loopA >= MIN_LOOP) return { loopStart: this.loopA, loopEnd: this.loopB }
    return { loopStart: 0, loopEnd: 0 }
  }

  // ---------- Transporte ----------

  play(from?: number) {
    if (!this.node || !this.ctx || this.state === 'loading' || this.state === 'idle') return
    void this.resume()
    let start = from ?? this.position()
    if (start >= this.duration - 0.01) start = this.loopEnabled ? this.loopA : 0
    if (this.loopEnabled && start >= this.loopB) start = this.loopA
    this.apply({ active: true, input: start, rate: this.rate, ...this.loopFields() })
    this.state = 'playing'
    this.startEndWatch()
    this.emit()
  }

  pause() {
    this.pauseInternal()
    this.emit()
  }

  private pauseInternal() {
    if (this.state !== 'playing') return
    const pos = this.position()
    this.apply({ active: false, input: pos })
    this.state = 'ready'
    this.stopEndWatch()
  }

  toggle() {
    if (this.playing) this.pause()
    else this.play()
  }

  seek(t: number) {
    if (this.state === 'idle' || this.state === 'loading') return
    t = Math.min(Math.max(t, 0), this.duration)
    // Saltar por detrás de B con el bucle activo lo desactiva (si no, nunca volvería a A).
    if (this.loopEnabled && t >= this.loopB) this.loopEnabled = false
    this.apply({ input: t, ...this.loopFields() })
    this.emit()
  }

  setLoop(a: number, b: number, enabled = this.loopEnabled) {
    a = Math.max(0, Math.min(a, this.duration))
    b = Math.max(0, Math.min(b, this.duration))
    this.loopA = a
    this.loopB = b
    const wasEnabled = this.loopEnabled
    this.loopEnabled = enabled
    if (!this.node) return
    const pos = this.position()
    const outside = pos < a || pos >= b
    const jump = enabled && (outside && (!wasEnabled || pos >= b))
    if (!jump && enabled && wasEnabled) {
      if (this.retargetLoop()) {
        this.emit()
        return
      }
      // Sigue sonando por el mismo sitio: solo cambia de voz, con fundido largo
      this.fade = SWAP_FADE
      this.apply(this.loopFields())
      this.fade = FADE
      this.emit()
      return
    }
    this.apply({ ...this.loopFields(), ...(jump ? { input: a } : {}) })
    this.emit()
  }

  setRate(rate: number) {
    this.rate = Math.min(Math.max(rate, 0.25), 2)
    this.apply({ rate: this.rate })
    this.emit()
  }

  /** Cambia la velocidad exactamente en el instante `at` (un salto B→A), volviendo a A. */
  setRateAt(rate: number, at: number) {
    const r = Math.min(Math.max(rate, 0.25), 2)
    this.pendingRate = { rate: r, at }
    this.apply({ rate: r, input: this.loopA }, at)
  }

  /** Afinación de referencia: de La=fromHz a La=toHz, sin cambiar el tempo. */
  setTuning(fromHz: number, toHz: number) {
    this.semitones = 12 * Math.log2(toHz / fromHz)
    this.apply({})
    this.emit()
  }

  setVolume(v: number) {
    if (this.gain && this.ctx) this.gain.gain.setTargetAtTime(v, this.ctx.currentTime, 0.02)
  }

  // Vigilancia mientras suena: final de la canción y saltos del bucle.
  private startEndWatch() {
    this.stopEndWatch()
    this.endTimer = window.setInterval(() => this.watch(), 25)
  }

  private watch() {
    if (!this.playing || !this.ctx) return
    if (!this.loopEnabled) {
      this.announcedWrap = null
      if (this.position() >= this.duration - 0.005) {
        this.pauseInternal()
        this.apply({ input: this.duration })
        this.emit()
      }
      return
    }
    const now = this.ctx.currentTime
    // ¿Ha pasado ya el salto anunciado? → una repetición completada
    if (this.announcedWrap !== null && now >= this.announcedWrap) {
      this.announcedWrap = null
      if (this.pendingRate && now >= this.pendingRate.at) {
        this.rate = this.pendingRate.rate
        this.pendingRate = null
        this.emit()
      }
      this.wrapListeners.forEach((fn) => fn())
    }
    if (this.announcedWrap !== null) return
    const seg = this.segAt(now)
    if (!seg.active || seg.loopEnd - seg.loopStart <= 0) return
    const p = this.inputAt(now)
    const wrapAt = now + ((seg.voiceLoopEnd ?? seg.loopEnd) - p) / seg.rate
    // Anunciar con margen para poder programar cambios justo en el salto
    if (wrapAt - now < this.lead + 0.12 && wrapAt - now > 0.01) {
      this.announcedWrap = wrapAt
      this.beforeWrapListeners.forEach((fn) => fn(wrapAt))
    }
  }

  private stopEndWatch() {
    if (this.endTimer !== null) clearInterval(this.endTimer)
    this.endTimer = null
  }
}

export const engine = new AudioEngine()
export { MIN_LOOP }
