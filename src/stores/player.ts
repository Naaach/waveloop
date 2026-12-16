import { reactive, watch } from 'vue'
import { engine, MIN_LOOP } from '../engine/AudioEngine'
import { snapToZeroCrossing } from '../engine/zeroCross'
import type { PeaksData } from '../waveform/peaks'
import { Viewport } from '../waveform/Viewport'
import * as store from '../data/db'
import type { Loop, SongMeta, SongState } from '../data/db'
import { buildLoopFile, parseLoopFile, safeFileName, shareOrDownload } from '../data/loopFile'
import { toast, ui } from './ui'
import { settings } from './settings'
import { t } from '../i18n'
import { minutesBucket, track } from '../analytics'

export const LOOP_COLORS = ['#0e8f86', '#c2571e', '#6a5acd', '#c43d7a', '#3d7cc4', '#8a8f1e']
export const SPEED_STEPS = [100, 90, 80, 70, 60, 50]
export const TUNING_PRESETS = [432, 440, 442, 444]

export const player = reactive({
  song: null as SongMeta | null,
  status: 'idle' as 'idle' | 'loading' | 'ready' | 'error',
  error: '' as '' | 'notFound' | 'decode',
  playing: false,
  suspended: false,
  position: 0,
  duration: 0,
  a: 0,
  b: 0,
  loopEnabled: false,
  rate: 1,
  tuningFrom: 440,
  tuningTo: 440,
  volume: 1,
  follow: true,
  snapZero: true,
  loops: [] as Loop[],
  activeLoopId: null as string | null,
  /** Sube cuando cambian los datos de la onda, para que el canvas se repinte. */
  dataVersion: 0,
})

/** Datos grandes fuera de la reactividad de Vue. */
export const audioData = {
  mono: null as Float32Array | null,
  peaks: null as PeaksData | null,
  overview: null as Int8Array | null,
}

export const viewport = new Viewport()

engine.onChange(() => {
  player.playing = engine.playing
  player.suspended = engine.contextSuspended && engine.playing
  player.loopEnabled = engine.loopEnabled
  if (!engine.loopEnabled && training.active) {
    stopTraining()
    toast(t().training.stoppedLoopOff)
  }
})

function buildPeaksInWorker(mono: Float32Array, sampleRate: number): Promise<{ mono: Float32Array; peaks: PeaksData }> {
  return new Promise((resolve, reject) => {
    const w = new Worker(new URL('../workers/peaks.worker.ts', import.meta.url), { type: 'module' })
    w.onmessage = (e) => {
      resolve(e.data)
      w.terminate()
    }
    w.onerror = (e) => {
      reject(new Error(e.message))
      w.terminate()
    }
    w.postMessage({ mono, sampleRate }, [mono.buffer])
  })
}

let openToken = 0

export async function openSong(id: string) {
  const token = ++openToken
  engine.ensureContext() // dentro del gesto del usuario si venimos de un clic
  await flushState()
  const meta = await store.getSong(id)
  const blob = await store.getFile(id)
  if (!meta || !blob) {
    player.status = 'error'
    player.error = 'notFound'
    track('song-error', { reason: 'notFound' })
    return
  }
  playedThisOpen = false
  player.song = meta
  player.status = 'loading'
  player.error = ''
  player.position = 0
  player.loops = await store.getLoops(id)
  audioData.mono = null
  audioData.peaks = null
  audioData.overview = meta.overview ?? null
  player.duration = meta.duration
  player.dataVersion++
  try {
    const loaded = await engine.load(await blob.arrayBuffer())
    if (token !== openToken) return
    const { mono, peaks } = await buildPeaksInWorker(loaded.mono, loaded.sampleRate)
    if (token !== openToken) return
    audioData.mono = mono
    audioData.peaks = peaks
    audioData.overview = peaks.overview
    player.duration = loaded.duration
    viewport.setDuration(loaded.duration)

    const st = await store.getSongState(id)
    applyState(st, loaded.duration)

    meta.duration = loaded.duration
    meta.overview = peaks.overview
    meta.lastOpenedAt = Date.now()
    await store.putSong({ ...meta, overview: peaks.overview })
    player.status = 'ready'
    player.dataVersion++
    setupMediaSession(meta.title)
  } catch (err) {
    if (token !== openToken) return
    console.error(err)
    player.status = 'error'
    player.error = 'decode'
    track('song-error', { reason: 'decode', format: (meta.fileName.split('.').pop() ?? '').toLowerCase().slice(0, 8) })
  }
}

/** Primera reproducción desde que se abrió la canción (una por apertura). */
let playedThisOpen = false
function notePlay() {
  if (playedThisOpen || !engine.playing) return
  playedThisOpen = true
  track('song-first-play', { minutes: minutesBucket(player.duration) })
}

function applyState(st: SongState | undefined, duration: number) {
  player.rate = st?.rate ?? 1
  player.tuningFrom = st?.tuningFromHz ?? 440
  player.tuningTo = st?.tuningToHz ?? 440
  player.volume = st?.volume ?? 1
  player.follow = settings.followByDefault
  player.snapZero = settings.snapByDefault
  training.active = false
  training.finished = false
  training.reps = 0
  training.total = 0
  Object.assign(training, { startPct: 60, stepPct: 5, every: 2, targetPct: 100 }, st?.training ?? {})
  // Si hay bucles guardados, siempre hay uno activo.
  player.activeLoopId = player.loops.find((l) => l.id === st?.activeLoopId)?.id ?? player.loops[0]?.id ?? null
  engine.setRate(player.rate)
  engine.setTuning(player.tuningFrom, player.tuningTo)
  engine.setVolume(player.volume)

  const active = player.loops.find((l) => l.id === player.activeLoopId)
  // A y B vuelven tal como se dejaron (aunque no se hubieran guardado en el bucle)
  const loop = st?.draftLoop ?? active ?? { a: duration * 0.25, b: duration * 0.5 }
  player.a = Math.min(loop.a, duration)
  player.b = Math.min(Math.max(loop.b, player.a + MIN_LOOP), duration)
  engine.setLoop(player.a, player.b, false)
  if (st?.viewport) {
    viewport.target = { start: st.viewport.start, pps: st.viewport.pps }
    viewport.current = { ...viewport.target }
    viewport.zoomAt(1, 0, true) // re-ajustar límites
  } else viewport.fit(true)
  engine.seek(Math.min(st?.lastPosition ?? 0, duration))
  if (st?.loopEnabled) engine.setLoop(player.a, player.b, true)
  player.position = engine.position()
}

export function closeSong() {
  stopTraining()
  ui.marker = null
  void flushState()
  engine.pause()
  openToken++
  player.song = null
  player.status = 'idle'
}

// ---------- Transporte ----------

export function togglePlay() {
  if (player.status !== 'ready') return
  engine.toggle()
  notePlay()
}
export function seek(t: number) {
  engine.seek(t)
  player.position = engine.position()
  scheduleSave()
}
export function skip(sec: number) {
  seek(engine.position() + sec)
}
export function goToA() {
  seek(player.a)
}

// ---------- Bucle ----------

/** Mueve los selectores (en vivo, durante el arrastre). */
export function setMarkers(a: number, b: number) {
  const d = player.duration
  a = Math.max(0, Math.min(a, d - MIN_LOOP))
  b = Math.min(d, Math.max(b, a + MIN_LOOP))
  player.a = a
  player.b = b
  engine.setLoop(a, b)
}
export function setA(t: number) {
  setMarkers(Math.min(t, player.b - MIN_LOOP), player.b)
}
export function setB(t: number) {
  setMarkers(player.a, Math.max(t, player.a + MIN_LOOP))
}

/** Al soltar un selector: ajuste a cruce por cero y guardado. */
export function commitMarkers(which: 'a' | 'b' | 'both' = 'both', snap = true) {
  if (snap && player.snapZero && audioData.mono) {
    const sr = engine.sampleRate
    const a = which !== 'b' ? snapToZeroCrossing(audioData.mono, sr, player.a) : player.a
    const b = which !== 'a' ? snapToZeroCrossing(audioData.mono, sr, player.b) : player.b
    setMarkers(a, b)
  }
  // Los bucles guardados no se tocan aquí: solo cambian con «Guardar cambios».
  scheduleSave()
}

export function nudge(which: 'a' | 'b', ms: number) {
  if (which === 'a') setA(player.a + ms / 1000)
  else setB(player.b + ms / 1000)
  commitMarkers(which, false)
}

export function markerHere(which: 'a' | 'b') {
  const t = engine.position()
  if (which === 'a') setMarkers(t, Math.max(player.b, t + MIN_LOOP))
  else setMarkers(Math.min(player.a, t - MIN_LOOP), t)
  commitMarkers(which)
}

export function setMarkerTime(which: 'a' | 'b', t: number) {
  if (which === 'a') setA(t)
  else setB(t)
  commitMarkers(which, false)
}

/**
 * Trozo recién marcado arrastrando sobre la onda: pasa a ser la selección de
 * trabajo (sin tocar los bucles guardados), se activa Repetir y suena desde A.
 */
export function playSelection(a: number, b: number) {
  player.activeLoopId = null
  setMarkers(a, b)
  commitMarkers('both')
  engine.setLoop(player.a, player.b, true)
  engine.play(player.a)
  notePlay()
  player.position = engine.position()
  scheduleSave()
}

export function setLoopEnabled(on: boolean) {
  track('loop-toggle', { on })
  if (!on && training.active) {
    stopTraining()
    toast(t().training.stoppedNeedsLoop)
  }
  engine.setLoop(player.a, player.b, on)
  scheduleSave()
}
export function toggleLoop() {
  setLoopEnabled(!player.loopEnabled)
}

/** Guarda A y B tal como están ahora como un bucle nuevo con nombre, y lo deja activo. */
export async function newLoop(name?: string) {
  if (!player.song) return
  const n = player.loops.length
  const loop: Loop = {
    id: store.uid(),
    songId: player.song.id,
    name: name?.trim() || t().loops.defaultName(n + 1),
    a: player.a,
    b: player.b,
    color: 0,
    order: n,
    createdAt: Date.now(),
  }
  await store.putLoop(loop)
  player.loops.push(loop)
  player.activeLoopId = loop.id
  scheduleSave()
  track('loop-save', { total: player.loops.length, named: !!name?.trim() })
}

const EPS = 0.0005
/** ¿A/B difieren del bucle activo guardado? */
export function activeModified() {
  const l = player.loops.find((x) => x.id === player.activeLoopId)
  return !!l && (Math.abs(l.a - player.a) > EPS || Math.abs(l.b - player.b) > EPS)
}

/** Guarda la posición actual de A y B en el bucle activo. */
export async function saveActiveLoop() {
  const l = player.loops.find((x) => x.id === player.activeLoopId)
  if (!l) return
  l.a = player.a
  l.b = player.b
  await store.putLoop({ ...l })
  toast(t().loops.saved(l.name))
  track('loop-update')
}

/** Vuelve a poner A y B como están guardados en el bucle activo. */
export function revertActiveLoop() {
  const l = player.loops.find((x) => x.id === player.activeLoopId)
  if (!l) return
  setMarkers(l.a, l.b)
  viewport.zoomTo(l.a, l.b)
  scheduleSave()
  track('loop-revert')
}

function activate(loop: Loop) {
  player.activeLoopId = loop.id
  setMarkers(loop.a, loop.b)
  engine.setLoop(loop.a, loop.b, true)
  if (!engine.playing) engine.seek(loop.a)
  player.position = engine.position()
  viewport.zoomTo(loop.a, loop.b)
  scheduleSave()
}

/** Cambia al bucle elegido (solo hay uno activo a la vez). */
export function selectLoop(id: string) {
  const loop = player.loops.find((l) => l.id === id)
  if (!loop) return
  if (player.activeLoopId === id) {
    if (activeModified()) revertActiveLoop()
    return
  }
  if (activeModified()) {
    const cur = player.loops.find((l) => l.id === player.activeLoopId)
    if (cur && !confirm(t().loops.discardConfirm(cur.name, loop.name))) return
  }
  activate(loop)
  track('loop-switch', { total: player.loops.length })
}

export async function renameLoop(id: string, name: string) {
  const loop = player.loops.find((l) => l.id === id)
  if (!loop || !name.trim()) return
  loop.name = name.trim()
  await store.putLoop({ ...loop })
  track('loop-rename')
}

export async function recolorLoop(id: string) {
  const loop = player.loops.find((l) => l.id === id)
  if (!loop) return
  loop.color = (loop.color + 1) % LOOP_COLORS.length
  await store.putLoop({ ...loop })
}

export async function removeLoop(id: string) {
  await store.deleteLoop(id)
  track('loop-delete')
  const i = player.loops.findIndex((l) => l.id === id)
  player.loops = player.loops.filter((l) => l.id !== id)
  if (player.activeLoopId === id) {
    const next = player.loops[Math.min(i, player.loops.length - 1)]
    if (next) activate(next)
    else player.activeLoopId = null
  }
  scheduleSave()
}

export async function moveLoop(id: string, dir: -1 | 1) {
  const i = player.loops.findIndex((l) => l.id === id)
  const j = i + dir
  if (i < 0 || j < 0 || j >= player.loops.length) return
  const list = [...player.loops]
  ;[list[i], list[j]] = [list[j], list[i]]
  list.forEach((l, k) => (l.order = k))
  player.loops = list
  await Promise.all(list.map((l) => store.putLoop({ ...l })))
}

export async function exportLoops() {
  if (!player.song) return
  if (!player.loops.length) {
    toast(t().loops.noneToExport)
    return
  }
  const file = buildLoopFile(player.song, player.loops, player.rate, { fromHz: player.tuningFrom, toHz: player.tuningTo })
  await shareOrDownload(safeFileName(player.song.title), JSON.stringify(file, null, 2))
  track('loops-export', { count: player.loops.length })
}

export async function importLoops(file: File) {
  if (!player.song) return
  try {
    const data = parseLoopFile(await file.text())
    const d = player.duration
    if (data.song.duration && Math.abs(data.song.duration - d) > 0.5)
      toast(t().loops.otherVersion)
    const names = new Set(player.loops.map((l) => l.name))
    let added = 0, dropped = 0
    for (const l of data.loops) {
      if (l.a >= d) {
        dropped++
        continue
      }
      let name = l.name
      let k = 2
      while (names.has(name)) name = `${l.name} (${k++})`
      names.add(name)
      const loop: Loop = {
        id: store.uid(),
        songId: player.song.id,
        name,
        a: l.a,
        b: Math.min(l.b, d),
        color: ((l.color % LOOP_COLORS.length) + LOOP_COLORS.length) % LOOP_COLORS.length,
        order: player.loops.length,
        createdAt: Date.now(),
      }
      if (loop.b - loop.a < MIN_LOOP) {
        dropped++
        continue
      }
      await store.putLoop(loop)
      player.loops.push(loop)
      added++
    }
    toast(t().loops.imported(added, dropped))
    track('loops-import', { ok: true, count: added })
  } catch (e) {
    toast((e as Error).message)
    track('loops-import', { ok: false, count: 0 })
  }
}

// ---------- Velocidad y afinación ----------

export function setRatePct(pct: number) {
  const p = Math.round(Math.min(Math.max(pct, 25), 150))
  player.rate = p / 100
  engine.setRate(player.rate)
  // Un cambio manual durante el entrenamiento reinicia la cuenta a esa velocidad
  training.reps = 0
  training.pendingPct = null
  scheduleSave()
}

// ---------- Entrenar: subir la velocidad cada N repeticiones ----------

export const training = reactive({
  active: false,
  startPct: 60,
  stepPct: 5,
  every: 2,
  targetPct: 100,
  /** Repeticiones completadas a la velocidad actual. */
  reps: 0,
  /** Repeticiones completadas desde que empezó. */
  total: 0,
  pendingPct: null as number | null,
  finished: false,
  /** Velocidad a la que empezó esta sesión (para dibujar los escalones). */
  runStart: 60,
})

export function setTrainingOption(key: 'startPct' | 'stepPct' | 'every' | 'targetPct', value: number) {
  if (!Number.isFinite(value)) return
  const limits = { startPct: [25, 150], stepPct: [1, 50], every: [1, 50], targetPct: [25, 150] } as const
  const [lo, hi] = limits[key]
  training[key] = Math.round(Math.min(Math.max(value, lo), hi))
  scheduleSave()
}

export function startTraining(fromPct?: number) {
  if (player.status !== 'ready' || player.b - player.a < MIN_LOOP) return
  const start = Math.min(fromPct ?? training.startPct, training.targetPct)
  training.runStart = start
  setRatePct(start)
  training.reps = 0
  training.total = 0
  training.pendingPct = null
  training.finished = false
  training.active = true
  engine.setLoop(player.a, player.b, true)
  engine.play(player.a)
  notePlay()
  prepareNextStep()
  track('auto-speed-start', { from: start, step: training.stepPct, every: training.every, target: training.targetPct })
}

/** Precalcula de antemano el bucle a la siguiente velocidad del plan (sin cortes al subir). */
function prepareNextStep() {
  const pct = Math.round(engine.rate * 100)
  if (pct < training.targetPct) engine.prepareLoop(Math.min(pct + training.stepPct, training.targetPct) / 100)
}

export function stopTraining() {
  if (training.active) track('auto-speed-stop', { at: Math.round(engine.rate * 100) })
  training.active = false
  training.pendingPct = null
}

// Justo antes del salto B→A: si toca subir, se programa el cambio en el salto exacto.
engine.onBeforeWrap((at) => {
  if (!training.active) return
  const pct = Math.round(engine.rate * 100)
  if (training.reps + 1 >= training.every && pct < training.targetPct) {
    const next = Math.min(pct + training.stepPct, training.targetPct)
    training.pendingPct = next
    engine.setRateAt(next / 100, at)
  }
})

// Después del salto: una repetición más; si se aplicó la subida, se reinicia la cuenta.
engine.onWrap(() => {
  if (!training.active) return
  training.total++
  const pct = Math.round(engine.rate * 100)
  if (training.pendingPct !== null && pct === training.pendingPct) {
    player.rate = engine.rate
    training.reps = 0
    training.pendingPct = null
    prepareNextStep()
    if (pct >= training.targetPct) {
      training.active = false
      training.finished = true
      toast(t().training.goal(pct))
      track('auto-speed-finish', { loops: training.total })
    }
  } else {
    training.pendingPct = null
    training.reps++
  }
})

export function setTuning(fromHz: number, toHz: number) {
  const clamp = (v: number) => Math.round(Math.min(Math.max(v, 400), 480) * 10) / 10
  player.tuningFrom = clamp(fromHz)
  player.tuningTo = clamp(toHz)
  engine.setTuning(player.tuningFrom, player.tuningTo)
  scheduleSave()
  // Una sola vez cuando deja de tocarse (los campos cambian con cada tecla)
  if (tuningTimer !== null) clearTimeout(tuningTimer)
  tuningTimer = window.setTimeout(() => {
    tuningTimer = null
    track('tuning-change', { hz: player.tuningTo, from: player.tuningFrom })
  }, 1500)
}
let tuningTimer: number | null = null

export function tuningCents() {
  return 1200 * Math.log2(player.tuningTo / player.tuningFrom)
}

export function setVolume(v: number) {
  player.volume = Math.min(Math.max(v, 0), 1)
  engine.setVolume(player.volume)
  scheduleSave()
}

// ---------- Guardado del estado por canción ----------

let saveTimer: number | null = null
export function scheduleSave() {
  if (saveTimer !== null) clearTimeout(saveTimer)
  saveTimer = window.setTimeout(() => void flushState(), 500)
}

export async function flushState() {
  if (saveTimer !== null) clearTimeout(saveTimer)
  saveTimer = null
  if (!player.song || player.status !== 'ready') return
  const state: SongState = {
    songId: player.song.id,
    rate: player.rate,
    tuningFromHz: player.tuningFrom,
    tuningToHz: player.tuningTo,
    volume: player.volume,
    lastPosition: engine.position(),
    activeLoopId: player.activeLoopId,
    loopEnabled: player.loopEnabled,
    draftLoop: { a: player.a, b: player.b },
    viewport: { start: viewport.target.start, pps: viewport.target.pps },
    follow: player.follow,
    snapZero: player.snapZero,
    training: { startPct: training.startPct, stepPct: training.stepPct, every: training.every, targetPct: training.targetPct },
  }
  await store.putSongState(state)
}

watch(
  () => settings.followByDefault,
  (v) => (player.follow = v),
)
watch(
  () => settings.snapByDefault,
  (v) => (player.snapZero = v),
)

// Bucles precalculados (Ajustes › Reproducción)
watch(
  () => settings.prerender,
  (on) => {
    engine.prerender = on
  },
  { immediate: true },
)

if (typeof document !== 'undefined')
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'hidden') void flushState()
  })

// ---------- Media Session (pantalla de bloqueo, auriculares) ----------

function setupMediaSession(title: string) {
  if (!('mediaSession' in navigator)) return
  navigator.mediaSession.metadata = new MediaMetadata({ title, artist: 'WaveLoop' })
  const set = (a: MediaSessionAction, h: MediaSessionActionHandler) => {
    try {
      navigator.mediaSession.setActionHandler(a, h)
    } catch {
      /* acción no soportada */
    }
  }
  set('play', () => engine.play())
  set('pause', () => engine.pause())
  set('seekbackward', () => skip(-5))
  set('seekforward', () => skip(5))
  set('previoustrack', () => goToA())
}
