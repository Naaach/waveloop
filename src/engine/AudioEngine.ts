import SignalsmithStretch, { type StretchNode } from 'signalsmith-stretch'

/**
 * Motor de audio de WaveLoop. Sin dependencias de Vue.
 *
 * - Signalsmith Stretch (WASM + AudioWorklet) reproduce el buffer, hace el bucle A/B
 *   dentro del worklet (precisión de muestra) y cambia la velocidad sin tocar el tono.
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
}

type Listener = () => void
type WrapListener = (wrapTime: number) => void

const MIN_LOOP = 0.05

export class AudioEngine {
  ctx: AudioContext | null = null
  private node: StretchNode | null = null
  private gain: GainNode | null = null
  private initPromise: Promise<void> | null = null
  private segs: Segment[] = [{ output: 0, input: 0, rate: 1, active: false, loopStart: 0, loopEnd: 0 }]
  private lead = 0.05
  private endTimer: number | null = null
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
      await node.configure({ blockMs: 100, splitComputation: true })
      const gain = ctx.createGain()
      node.connect(gain).connect(ctx.destination)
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
    const len = seg.loopEnd - seg.loopStart
    if (len > 0 && p >= seg.loopEnd) p = seg.loopStart + ((p - seg.loopStart) % len)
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
    const prev = this.segAt(T)
    const next: Segment = { ...prev, input: this.inputAt(T), ...changes, output: T }
    const kept = this.segs.filter((s) => s.output < T)
    // Conservar solo el segmento vigente y el nuevo.
    const now = this.ctx.currentTime
    while (kept.length > 1 && kept[1].output <= now) kept.shift()
    if (!kept.length) kept.push({ ...prev })
    kept.push(next)
    this.segs = kept
    this.node.schedule({
      outputTime: T,
      output: T,
      active: next.active,
      input: next.input,
      rate: next.rate,
      semitones: this.semitones,
      loopStart: next.loopStart,
      loopEnd: next.loopEnd,
    })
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
    const wrapAt = now + (seg.loopEnd - p) / seg.rate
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
