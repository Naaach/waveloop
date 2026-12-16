<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { engine } from '../engine/AudioEngine'
import { secondsBucket, track } from '../analytics'
import { player, audioData, viewport, setMarkers, setA, setB, commitMarkers, seek, scheduleSave, playSelection } from '../stores/player'
import { rangeMinMax, OVERVIEW_BINS } from '../waveform/peaks'
import { STEPS, stepIndexFor, minorDivisions, decimalsFor, ticksIn, smoothstep } from '../waveform/ruler'
import { formatTime } from '../waveform/format'
import { toast, ui } from '../stores/ui'
import { reduceMotion, settings } from '../stores/settings'
import { m } from '../i18n'
import { ZoomIn, ZoomOut, Scan, Maximize2 } from 'lucide-vue-next'

const RULER_H = 24
const HANDLE_ZONE = 30 // franja inferior con las asas de A y B
const FOLLOW_FRAC = 0.35
const FOLLOW_TAU = 140 // ms
const IDLE_BEFORE_FOLLOW = 2500

const box = ref<HTMLDivElement>()
const cv = ref<HTMLCanvasElement>()
const ovBox = ref<HTMLDivElement>()
const ov = ref<HTMLCanvasElement>()
const offA = ref<'left' | 'right' | null>(null)
const offB = ref<'left' | 'right' | null>(null)

let W = 1, H = 1, OW = 1, OH = 1, dpr = 1
let ctx: CanvasRenderingContext2D | null = null
let octx: CanvasRenderingContext2D | null = null
let ovCache: HTMLCanvasElement | null = null
let colors: Record<string, string> = {}
let raf = 0
let lastTs = 0
let dirty = true
let lastInteraction = 0
let hoverX: number | null = null
/** Ratón sobre la regla: se ilumina para indicar que ahí se marca un trozo. */
let hoverRuler = false

// ---------- Colores desde los tokens CSS ----------
function readColors() {
  const cs = getComputedStyle(document.documentElement)
  const v = (n: string) => cs.getPropertyValue(n).trim()
  colors = {
    wave: v('--wave'),
    played: v('--wave-played'),
    loop: v('--loop-band'),
    loopOn: v('--loop-band-on'),
    ink: v('--window-ink'),
    ink2: v('--window-ink-2'),
    ink3: v('--window-ink-3'),
    win: v('--window'),
    win2: v('--window-2'),
    led: v('--led'),
    grid: 'rgba(255,255,255,0.045)',
    font: getComputedStyle(document.body).fontFamily,
  }
  ovCache = null
  dirty = true
}
const scheme = matchMedia('(prefers-color-scheme: dark)')

// ---------- Tamaños ----------
function resize() {
  if (!box.value || !cv.value || !ovBox.value || !ov.value) return
  dpr = Math.min(window.devicePixelRatio || 1, 3)
  const r = box.value.getBoundingClientRect()
  W = Math.max(1, Math.round(r.width))
  H = Math.max(1, Math.round(r.height))
  cv.value.width = Math.round(W * dpr)
  cv.value.height = Math.round(H * dpr)
  const o = ovBox.value.getBoundingClientRect()
  OW = Math.max(1, Math.round(o.width))
  OH = Math.max(1, Math.round(o.height))
  ov.value.width = Math.round(OW * dpr)
  ov.value.height = Math.round(OH * dpr)
  viewport.setWidth(W)
  ovCache = null
  dirty = true
}

// ---------- Utilidades ----------
const waveTop = () => RULER_H
const waveBottom = () => H - HANDLE_ZONE
const tx = (t: number) => viewport.timeToPx(t)
const crisp = (x: number) => Math.round(x) + 0.5
function labelFor(t: number, step: number) {
  let s = formatTime(t, decimalsFor(step))
  if (s.includes('.')) s = s.replace(/0+$/, '').replace(/\.$/, '')
  return s
}

// ---------- Dibujo principal ----------
const mm: [number, number] = [0, 0]
let tops = new Float32Array(0)
let bots = new Float32Array(0)

function buildWavePath(): Path2D | null {
  const peaks = audioData.peaks
  if (!peaks) return null
  const v = viewport.current
  const sr = peaks.sampleRate
  const mono = audioData.mono
  const y0 = waveTop(), y1 = waveBottom()
  const mid = (y0 + y1) / 2
  const half = ((y1 - y0) / 2) * 0.9
  const spp = sr / v.pps
  const path = new Path2D()

  // Zoom muy profundo: línea muestra a muestra.
  if (spp < 1.5 && mono) {
    const i0 = Math.max(0, Math.floor(v.start * sr) - 1)
    const i1 = Math.min(mono.length - 1, Math.ceil((v.start + W / v.pps) * sr) + 1)
    for (let i = i0; i <= i1; i++) {
      const x = (i / sr - v.start) * v.pps
      const y = mid - mono[i] * peaks.gain * half
      if (i === i0) path.moveTo(x, y)
      else path.lineTo(x, y)
    }
    return path
  }

  // Columnas ancladas al tiempo absoluto: al desplazar, cada columna sigue
  // representando las mismas muestras y solo se traslada (sin titileo).
  const base = Math.floor(v.start * v.pps)
  const frac = v.start * v.pps - base
  if (tops.length < W + 3) {
    tops = new Float32Array(W + 3)
    bots = new Float32Array(W + 3)
  }
  let n = 0
  for (let x = 0; x <= W + 1; x++) {
    const s0 = ((base + x) / v.pps) * sr
    if (s0 >= peaks.length) break
    const s1 = Math.min(peaks.length, ((base + x + 1) / v.pps) * sr)
    rangeMinMax(peaks, mono, s0, s1, mm)
    let top = mid - mm[1] * half
    let bot = mid - mm[0] * half
    if (bot - top < 1) {
      const c = (top + bot) / 2
      top = c - 0.5
      bot = c + 0.5
    }
    tops[x] = top
    bots[x] = bot
    n = x + 1
  }
  if (!n) return path
  path.moveTo(-frac, tops[0])
  for (let x = 1; x < n; x++) path.lineTo(x - frac + 0.5, tops[x])
  for (let x = n - 1; x >= 0; x--) path.lineTo(x - frac + 0.5, bots[x])
  path.closePath()
  return path
}

let cachedPath: Path2D | null = null
let cachedKey = ''

function drawRuler(c: CanvasRenderingContext2D) {
  const v = viewport.current
  const t0 = v.start, t1 = viewport.end
  c.fillStyle = colors.win2
  c.fillRect(0, 0, W, RULER_H)
  if (hoverRuler || mode === 'select') {
    c.fillStyle = 'rgba(255, 255, 255, 0.07)'
    c.fillRect(0, 0, W, RULER_H)
  }

  const idx = stepIndexFor(v.pps)
  const major = STEPS[idx]
  // Nivel fino: el mayor paso que divide exactamente al actual (5 → 1, 10 → 5, 60 → 30…)
  let finer: number | null = null
  for (let k = idx - 1; k >= 0; k--) {
    const r = major / STEPS[k]
    if (Math.abs(r - Math.round(r)) < 1e-6) {
      finer = STEPS[k]
      break
    }
  }
  const minor = major / minorDivisions(major)
  const minorA = smoothstep(4, 12, minor * v.pps)
  const finerA = finer ? smoothstep(62, 90, finer * v.pps) : 0
  c.font = '500 11px ' + colors.font
  c.textBaseline = 'middle'

  // Marcas menores
  if (minorA > 0) {
    c.globalAlpha = minorA * 0.7
    c.fillStyle = colors.ink3
    for (const t of ticksIn(t0, t1, minor)) c.fillRect(tx(t), RULER_H - 5, 1, 4)
  }
  // Nivel más fino, apareciendo con suavidad
  const isMajor = (t: number) => Math.abs(t / major - Math.round(t / major)) < 1e-6
  if (finer && finerA > 0) {
    for (const t of ticksIn(t0, t1, finer)) {
      if (isMajor(t)) continue
      const x = tx(t)
      c.globalAlpha = 0.4 + finerA * 0.6
      c.fillStyle = colors.ink3
      c.fillRect(x, RULER_H - 5 - 4 * finerA, 1, 4 + 4 * finerA)
      c.globalAlpha = finerA
      c.fillStyle = colors.ink2
      c.fillText(labelFor(t, finer), x + 4, 10)
    }
  }
  // Marcas mayores con etiqueta y rejilla tenue
  c.globalAlpha = 1
  for (const t of ticksIn(t0, t1, major)) {
    const x = tx(t)
    c.fillStyle = colors.ink3
    c.fillRect(x, RULER_H - 9, 1, 8)
    c.fillStyle = colors.ink2
    c.fillText(labelFor(t, major), x + 4, 10)
    c.fillStyle = colors.grid
    c.fillRect(x, RULER_H, 1, waveBottom() - RULER_H)
  }
  c.globalAlpha = 1
}

function drawHandle(c: CanvasRenderingContext2D, x: number, label: string, solid: boolean) {
  const w = 22, h = 20
  const y = H - HANDLE_ZONE + (HANDLE_ZONE - h) / 2
  c.beginPath()
  c.roundRect(x - w / 2, y, w, h, 5)
  if (solid) {
    c.fillStyle = colors.ink
    c.fill()
  } else {
    c.fillStyle = colors.win
    c.fill()
    c.strokeStyle = colors.ink
    c.lineWidth = 1.5
    c.stroke()
  }
  c.fillStyle = solid ? colors.win : colors.ink
  c.font = '700 12px ' + colors.font
  c.textAlign = 'center'
  c.textBaseline = 'middle'
  c.fillText(label, x, y + h / 2 + 0.5)
  c.textAlign = 'start'
}

function draw() {
  const c = ctx
  if (!c) return
  c.setTransform(dpr, 0, 0, dpr, 0, 0)
  c.clearRect(0, 0, W, H)
  const v = viewport.current
  const dur = player.duration
  const hasData = !!audioData.peaks

  // Región del bucle (detrás de la onda)
  const xa = tx(player.a), xb = tx(player.b)
  if (hasData && player.b > player.a) {
    c.fillStyle = player.loopEnabled ? colors.loopOn : colors.loop
    c.fillRect(xa, RULER_H, xb - xa, H - RULER_H)
  }

  drawRuler(c)

  // Final de la canción
  if (hasData) {
    const xe = tx(dur)
    if (xe < W) {
      c.fillStyle = colors.grid
      c.fillRect(xe, RULER_H, W - xe, H - RULER_H)
    }
  }

  // Onda
  const key = `${v.start}|${v.pps}|${W}|${H}|${player.dataVersion}`
  if (key !== cachedKey) {
    cachedPath = buildWavePath()
    cachedKey = key
  }
  const pos = player.position
  const xp = tx(pos)
  if (cachedPath) {
    const sr = audioData.peaks!.sampleRate
    const lineMode = sr / v.pps < 1.5
    const paint = (color: string) => {
      if (lineMode) {
        c.strokeStyle = color
        c.lineWidth = 1.5
        c.stroke(cachedPath!)
      } else {
        c.fillStyle = color
        c.fill(cachedPath!)
      }
    }
    paint(colors.wave)
    if (xp > 0) {
      c.save()
      c.beginPath()
      c.rect(0, RULER_H, Math.min(xp, W), H)
      c.clip()
      paint(colors.played)
      c.restore()
    }
    // Puntos de muestra en el zoom máximo
    if (lineMode && v.pps / sr >= 5 && audioData.mono) {
      const mono = audioData.mono, gain = audioData.peaks!.gain
      const mid = (waveTop() + waveBottom()) / 2, half = ((waveBottom() - waveTop()) / 2) * 0.9
      c.fillStyle = colors.played
      const i0 = Math.max(0, Math.floor(v.start * sr)), i1 = Math.min(mono.length - 1, Math.ceil(viewport.end * sr))
      for (let i = i0; i <= i1; i++) {
        c.beginPath()
        c.arc((i / sr - v.start) * v.pps, mid - mono[i] * gain * half, 1.8, 0, Math.PI * 2)
        c.fill()
      }
    }
  } else {
    // Esqueleto mientras carga
    c.fillStyle = colors.grid
    const mid = (waveTop() + waveBottom()) / 2
    c.fillRect(0, mid - 1, W, 2)
  }

  if (hasData) {
    // Franja del bucle en la zona de asas (se arrastra para mover el bucle entero)
    const yBand = H - HANDLE_ZONE / 2
    c.fillStyle = colors.ink
    c.globalAlpha = player.loopEnabled ? 0.5 : 0.22
    c.fillRect(xa, yBand - 1, xb - xa, 2)
    c.globalAlpha = 1
    // Asa central de la franja (mueve el bucle entero)
    const g = bandGripX()
    if (g !== null) {
      c.fillStyle = colors.win2
      c.strokeStyle = colors.ink2
      c.lineWidth = 1
      c.beginPath()
      c.roundRect(g - 16, yBand - 8, 32, 16, 8)
      c.fill()
      c.stroke()
      c.fillStyle = colors.ink2
      for (const d of [-4, 0, 4]) c.fillRect(g + d - 0.5, yBand - 4, 1, 8)
    }
    // Líneas A/B
    c.fillStyle = colors.ink
    c.globalAlpha = 0.85
    c.fillRect(xa - 0.5, RULER_H, 1, H - RULER_H - HANDLE_ZONE + 4)
    c.setLineDash([3, 3])
    c.strokeStyle = colors.ink
    c.lineWidth = 1
    c.beginPath()
    c.moveTo(xb, RULER_H)
    c.lineTo(xb, H - HANDLE_ZONE + 4)
    c.stroke()
    c.setLineDash([])
    c.globalAlpha = 1
    tri(c, xa, colors.ink)
    tri(c, xb, colors.ink)
    // Primer uso: A y B laten una vez (≈2 s)
    const pt = pulseStart ? (performance.now() - pulseStart) / 1000 : 9
    if (pt < 2.2 && !reduceMotion()) {
      const k = (pt % 1.1) / 1.1
      c.strokeStyle = colors.ink
      c.globalAlpha = 1 - k
      c.lineWidth = 2
      for (const xx of [xa, xb]) {
        c.beginPath()
        c.arc(xx, H - HANDLE_ZONE / 2, 12 + k * 16, 0, Math.PI * 2)
        c.stroke()
      }
      c.globalAlpha = 1
      dirty = true
    }
    drawHandle(c, xa, 'A', true)
    drawHandle(c, xb, 'B', false)

    // Cabezal (rojo, el único color)
    c.fillStyle = colors.led
    c.fillRect(xp - 0.75, RULER_H, 1.5, H - RULER_H - HANDLE_ZONE)
    c.beginPath()
    c.moveTo(xp - 5, RULER_H - 7)
    c.lineTo(xp + 5, RULER_H - 7)
    c.lineTo(xp, RULER_H)
    c.closePath()
    c.fill()

    // Hover (ratón)
    if (hoverX !== null && mode === 'none') {
      const th = viewport.pxToTime(hoverX)
      if (th >= 0 && th <= dur) {
        c.fillStyle = colors.ink3
        c.globalAlpha = 0.6
        c.fillRect(crisp(hoverX) - 0.5, RULER_H, 1, waveBottom() - RULER_H)
        c.globalAlpha = 1
        // En la regla, la etiqueta dice también qué se hace ahí (sin necesidad de tutorial)
        const label = hoverRuler ? `${formatTime(th, 3)}   ${m.value.wave.rulerHint}` : formatTime(th, 3)
        c.font = '600 11px ' + colors.font
        const w = c.measureText(label).width + 10
        const lx = Math.min(Math.max(hoverX - w / 2, 2), W - w - 2)
        c.fillStyle = colors.ink
        c.beginPath()
        c.roundRect(lx, 2, w, RULER_H - 6, 4)
        c.fill()
        c.fillStyle = colors.win
        c.textBaseline = 'middle'
        c.fillText(label, lx + 5, 2 + (RULER_H - 6) / 2 + 0.5)
      }
    }
  }

  // Mantener pulsado: línea donde empezará el trozo
  if (mode === 'selectArmed') {
    c.fillStyle = colors.ink
    c.globalAlpha = 0.9
    c.fillRect(armX - 1, RULER_H, 2, H - RULER_H)
    c.globalAlpha = 1
  }

  // Pestañas de selectores fuera de la vista
  const sideOf = (t: number) => (t < v.start ? 'left' : t > viewport.end ? 'right' : null)
  const na = hasData ? sideOf(player.a) : null
  const nb = hasData ? sideOf(player.b) : null
  if (na !== offA.value) offA.value = na
  if (nb !== offB.value) offB.value = nb
}

function tri(c: CanvasRenderingContext2D, x: number, color: string) {
  c.fillStyle = color
  c.beginPath()
  c.moveTo(x - 5, RULER_H - 7)
  c.lineTo(x + 5, RULER_H - 7)
  c.lineTo(x, RULER_H - 1)
  c.closePath()
  c.fill()
}

// ---------- Minimapa ----------
function buildOverviewCache() {
  const data = audioData.overview
  const cnv = document.createElement('canvas')
  cnv.width = Math.round(OW * dpr)
  cnv.height = Math.round(OH * dpr)
  const c = cnv.getContext('2d')!
  c.setTransform(dpr, 0, 0, dpr, 0, 0)
  if (data) {
    const mid = OH / 2, half = OH / 2 - 3
    c.fillStyle = colors.ink3
    c.beginPath()
    const bins = OVERVIEW_BINS
    const tops: number[] = [], bots: number[] = []
    for (let x = 0; x < OW; x++) {
      const b0 = Math.floor((x / OW) * bins), b1 = Math.max(b0 + 1, Math.floor(((x + 1) / OW) * bins))
      let lo = 127, hi = -127
      for (let b = b0; b < b1 && b < bins; b++) {
        lo = Math.min(lo, data[b * 2])
        hi = Math.max(hi, data[b * 2 + 1])
      }
      tops.push(mid - (hi / 127) * half)
      bots.push(mid - (lo / 127) * half + 0.6)
    }
    c.moveTo(0, tops[0])
    tops.forEach((y, x) => c.lineTo(x, y))
    for (let x = OW - 1; x >= 0; x--) c.lineTo(x, bots[x])
    c.closePath()
    c.fill()
  }
  ovCache = cnv
}

function drawOverview() {
  const c = octx
  if (!c) return
  if (!ovCache) buildOverviewCache()
  c.setTransform(1, 0, 0, 1, 0, 0)
  c.clearRect(0, 0, ov.value!.width, ov.value!.height)
  c.drawImage(ovCache!, 0, 0)
  c.setTransform(dpr, 0, 0, dpr, 0, 0)
  const dur = player.duration
  if (!dur) return
  const k = OW / dur
  // Bucle
  c.fillStyle = colors.ink
  c.globalAlpha = player.loopEnabled ? 0.16 : 0.08
  c.fillRect(player.a * k, 0, (player.b - player.a) * k, OH)
  c.globalAlpha = 1
  // Ventana del viewport
  const x0 = viewport.current.start * k
  const x1 = Math.max(x0 + 6, viewport.end * k)
  c.strokeStyle = colors.ink2
  c.lineWidth = 1.5
  c.beginPath()
  c.roundRect(Math.max(0.75, x0), 0.75, Math.min(OW - 0.75, x1) - Math.max(0.75, x0), OH - 1.5, 4)
  c.stroke()
  // Cabezal
  c.fillStyle = colors.led
  c.fillRect(player.position * k - 0.75, 0, 1.5, OH)
}

// ---------- Bucle de animación ----------
function frame(ts: number) {
  raf = requestAnimationFrame(frame)
  const dt = lastTs ? Math.min(ts - lastTs, 64) : 16
  lastTs = ts
  if (player.status === 'ready') {
    const p = engine.position(ts)
    if (p !== player.position) {
      player.position = p
      dirty = true
    }
  }
  // Auto-desplazamiento al arrastrar un selector cerca del borde
  if ((mode === 'marker' || mode === 'band' || mode === 'select') && dragX !== null && edgeArmed) {
    const edge = 28
    let d = 0
    if (dragX < edge) d = -(edge - dragX) * 0.6
    else if (dragX > W - edge) d = (dragX - (W - edge)) * 0.6
    if (d) {
      viewport.panPx(d)
      applyDrag(dragX)
      dirty = true
    }
  }
  // Seguimiento suave del cursor
  const idle = performance.now() - lastInteraction > IDLE_BEFORE_FOLLOW
  if (player.playing && player.follow && idle && mode === 'none' && player.status === 'ready') {
    const loopFits = player.loopEnabled && player.a >= viewport.target.start && player.b <= viewport.target.start + W / viewport.target.pps
    const zooming = viewport.target.pps !== viewport.current.pps
    if (!loopFits && !zooming) {
      // La vista va pegada al cabezal (movimiento continuo, sin retraso). Si estaba
      // desplazada (al empezar a seguir o tras un salto del bucle), la diferencia se
      // reduce de forma exponencial mientras sigue moviéndose con la canción.
      const pps = viewport.current.pps
      const desired = player.position - (W * FOLLOW_FRAC) / pps
      let off = viewport.current.start - desired
      off *= reduceMotion() ? 0 : Math.exp(-dt / FOLLOW_TAU)
      if (Math.abs(off) * pps < 0.25) off = 0
      viewport.lockStart(desired + off)
      dirty = true
    }
  }
  if (viewport.tick(dt, reduceMotion() ? 0 : viewport.tau)) dirty = true
  const all = viewport.target.pps <= viewport.minPps * 1.15
  if (all !== showingAll.value) showingAll.value = all
  if (dirty) {
    dirty = false
    draw()
    drawOverview()
  }
}

// ---------- Gestos ----------
type Mode = 'none' | 'pending' | 'pan' | 'markerPending' | 'marker' | 'bandPending' | 'band' | 'pinch' | 'markerPinch' | 'selectArmed' | 'select'
let mode: Mode = 'none'
const pointers = new Map<number, { x: number; y: number; type: string }>()
let primaryId = -1
let startX = 0, startY = 0, lastX = 0, downTime = 0
let dragX: number | null = null
// Arrastrar la onda desplaza la canción (ratón y táctil, lo natural).
// Marcar un trozo: arrastrar por la regla de tiempo (como en un editor de audio),
// mantener pulsado y arrastrar sobre la onda, o Mayús + arrastrar con el ratón.
const LONG_PRESS = 420 // ms
let pressTimer: number | null = null
let startHit: ReturnType<typeof hitTest> = 'wave'
let selT0 = 0
let selPrev: [number, number] = [0, 0]
let armX = 0
/** Mayús pulsada al empezar: el arrastre marca en vez de desplazar. */
let shiftSelect = false
/** Segunda pulsación de un doble clic/toque: A queda ahí y arrastrar mueve B. */
let doubleArmed = false
function clearPress() {
  if (pressTimer !== null) clearTimeout(pressTimer)
  pressTimer = null
}
/** El auto-desplazamiento en los bordes solo se activa tras salir de ellos una vez. */
let edgeArmed = false
let which: 'a' | 'b' = 'a'
let grab = 0
let bandT0 = 0, bandA0 = 0, bandB0 = 0
let pinchDist = 1, pinchPps = 1, pinchT = 0
let lastTap = { t: 0, x: 0 }

function local(e: PointerEvent | WheelEvent | MouseEvent) {
  const r = cv.value!.getBoundingClientRect()
  return { x: e.clientX - r.left, y: e.clientY - r.top }
}

const BAND_GRIP_MIN = 70 // px: por debajo, la franja no tiene agarre (A y B están muy juntos)

function bandGripX() {
  const xa = tx(player.a), xb = tx(player.b)
  return xb - xa >= BAND_GRIP_MIN ? (Math.max(xa, 0) + Math.min(xb, W)) / 2 : null
}

/**
 * Qué hay bajo el dedo/ratón. En táctil las zonas son más generosas y la
 * franja del bucle solo se agarra por su asa central, para no mover el bucle
 * entero por accidente al tocar entre A y B.
 */
function hitTest(x: number, y: number, touch: boolean): 'a' | 'b' | 'band' | 'ruler' | 'wave' {
  if (!audioData.peaks) return 'wave'
  const xa = tx(player.a), xb = tx(player.b)
  const inHandles = y >= H - HANDLE_ZONE - (touch ? 22 : 0)
  const r = touch ? 26 : 13
  const da = Math.abs(x - xa), db = Math.abs(x - xb)
  if (inHandles) {
    if (da <= r || db <= r) return da <= db ? 'a' : 'b'
    const g = bandGripX()
    if (g !== null && Math.abs(x - g) <= (touch ? 24 : 14)) return 'band'
  }
  // Las líneas también se pueden agarrar
  const lr = touch ? 12 : 5
  if (y > RULER_H && (da <= lr || db <= lr)) return da <= db ? 'a' : 'b'
  if (y < RULER_H) return 'ruler'
  return 'wave'
}

function markerTime() {
  return which === 'a' ? player.a : player.b
}

function applyDrag(x: number) {
  if (mode === 'marker' || mode === 'markerPinch') {
    const t = viewport.pxToTime(x + grab)
    if (which === 'a') setA(t)
    else setB(t)
  } else if (mode === 'select') {
    const t = Math.min(Math.max(viewport.pxToTime(x), 0), player.duration)
    setMarkers(Math.min(selT0, t), Math.max(selT0, t))
  } else if (mode === 'band') {
    const len = bandB0 - bandA0
    let a = bandA0 + (viewport.pxToTime(x) - bandT0)
    a = Math.max(0, Math.min(a, player.duration - len))
    setMarkers(a, a + len)
  }
}

function dist() {
  const p = [...pointers.values()]
  return Math.max(10, Math.hypot(p[0].x - p[1].x, p[0].y - p[1].y))
}
function midX() {
  const p = [...pointers.values()]
  return (p[0].x + p[1].x) / 2
}

function onDown(e: PointerEvent) {
  if (e.button !== 0 && e.pointerType === 'mouse') return
  const { x, y } = local(e)
  cv.value!.setPointerCapture(e.pointerId)
  pointers.set(e.pointerId, { x, y, type: e.pointerType })
  lastInteraction = performance.now()
  dirty = true
  if (pointers.size === 1) {
    primaryId = e.pointerId
    startX = lastX = x
    startY = y
    downTime = performance.now()
    const hit = hitTest(x, y, e.pointerType !== 'mouse')
    // Agarrar no mueve nada: solo cuando el dedo se desplaza de verdad (evita
    // que un toque o el temblor del dedo cambie A/B).
    startHit = hit
    shiftSelect = e.shiftKey && e.pointerType === 'mouse'
    doubleArmed = false
    if (hit === 'a' || hit === 'b') {
      mode = 'markerPending'
      which = hit
    } else if (hit === 'band') mode = 'bandPending'
    else if (
      hit === 'wave' &&
      audioData.peaks &&
      downTime - lastTap.t < 320 &&
      Math.abs(x - lastTap.x) < 24
    ) {
      // Doble clic (o doble toque) y mantener: A en ese punto y, al arrastrar, se mueve B.
      // Si se suelta sin arrastrar, sigue siendo el doble clic de siempre (zoom).
      clearPress()
      doubleArmed = true
      mode = 'selectArmed'
      armX = x
      selT0 = viewport.pxToTime(x)
      selPrev = [player.a, player.b]
      lastTap = { t: 0, x: 0 }
    } else {
      mode = 'pending'
      // Mantener pulsado sobre la onda prepara el marcado de un trozo (ratón y táctil)
      if (hit === 'wave' && !shiftSelect && audioData.peaks) {
        clearPress()
        pressTimer = window.setTimeout(() => {
          pressTimer = null
          if (mode !== 'pending' || pointers.size !== 1) return
          mode = 'selectArmed'
          armX = startX
          selT0 = viewport.pxToTime(startX)
          selPrev = [player.a, player.b]
          navigator.vibrate?.(12)
          dirty = true
        }, LONG_PRESS)
      }
    }
  } else if (pointers.size === 2) {
    clearPress()
    if (mode === 'select' || mode === 'selectArmed') setMarkers(selPrev[0], selPrev[1])
    pinchDist = dist()
    pinchPps = viewport.current.pps
    if (mode === 'marker' || mode === 'markerPending') {
      grab = tx(markerTime()) - pointers.get(primaryId)!.x
      mode = 'markerPinch'
    } else if (mode === 'band' || mode === 'bandPending') {
      if (mode === 'band') commitMarkers()
      mode = 'pinch'
      pinchT = viewport.pxToTime(midX())
    } else {
      mode = 'pinch'
      pinchT = viewport.pxToTime(midX())
    }
  }
}

function onMove(e: PointerEvent) {
  const { x, y } = local(e)
  if (!pointers.has(e.pointerId)) {
    if (e.pointerType === 'mouse') {
      hoverX = x
      hoverRuler = hitTest(x, y, false) === 'ruler'
      const hit = hitTest(x, y, false)
      // Regla: marcar (cruz). Onda: mano para desplazar (cruz con Mayús). Selectores: flechas.
      cv.value!.style.cursor =
        hit === 'a' || hit === 'b' ? 'ew-resize' : hit === 'band' ? 'grab' : hit === 'ruler' || e.shiftKey ? 'crosshair' : 'grab'
      dirty = true
    }
    return
  }
  pointers.set(e.pointerId, { x, y, type: e.pointerType })
  lastInteraction = performance.now()
  const slop = e.pointerType === 'mouse' ? 5 : 10
  const dragSlop = e.pointerType === 'mouse' ? 3 : 8
  if (mode === 'pending' && Math.abs(x - startX) > slop) {
    clearPress()
    // Desde la regla (o con Mayús) se marca un trozo; desde la onda se desplaza.
    if ((startHit === 'ruler' || (shiftSelect && startHit === 'wave')) && audioData.peaks) {
      mode = 'select'
      selT0 = viewport.pxToTime(startX)
      selPrev = [player.a, player.b]
      edgeArmed = true
    } else mode = 'pan'
  }
  if (mode === 'pending' && Math.abs(y - startY) > slop) clearPress()
  if (mode === 'selectArmed' && Math.abs(x - startX) > dragSlop) {
    mode = 'select'
    edgeArmed = true
  }
  if (e.pointerId === primaryId && (mode === 'markerPending' || mode === 'bandPending') && Math.abs(x - startX) > dragSlop) {
    // Empieza el arrastre desde donde está el dedo ahora: sin salto.
    if (mode === 'markerPending') {
      mode = 'marker'
      grab = tx(markerTime()) - x
    } else {
      mode = 'band'
      bandT0 = viewport.pxToTime(x)
      bandA0 = player.a
      bandB0 = player.b
    }
    edgeArmed = x > 40 && x < W - 40
  }
  if (mode === 'pan' && e.pointerId === primaryId) {
    if (e.pointerType === 'mouse') cv.value!.style.cursor = 'grabbing'
    viewport.panPx(-(x - lastX))
    lastX = x
  } else if (mode === 'select' && e.pointerId === primaryId) {
    dragX = x
    applyDrag(x)
  } else if ((mode === 'marker' || mode === 'band') && e.pointerId === primaryId) {
    dragX = x
    if (x > 40 && x < W - 40) edgeArmed = true
    applyDrag(x)
  } else if (mode === 'pinch') {
    viewport.setDirect(pinchT, midX(), (pinchPps * dist()) / pinchDist)
  } else if (mode === 'markerPinch') {
    const fp = pointers.get(primaryId)
    if (!fp) return
    if (e.pointerId === primaryId) applyDrag(fp.x)
    // El selector se queda bajo su dedo mientras el otro dedo hace zoom.
    viewport.setDirect(markerTime(), fp.x + grab, (pinchPps * dist()) / pinchDist)
    dragX = fp.x
  }
  dirty = true
}

function onUp(e: PointerEvent) {
  if (!pointers.has(e.pointerId)) return
  const { x, y } = local(e)
  pointers.delete(e.pointerId)
  lastInteraction = performance.now()
  dirty = true
  clearPress()
  if ((mode === 'select' || mode === 'marker' || mode === 'band') && !settings.seenHint) settings.seenHint = true
  if (mode === 'select' && e.pointerId === primaryId) {
    // Trozo marcado: suena en bucle. Demasiado corto = era un clic.
    if (player.b - player.a >= 0.1) {
      playSelection(player.a, player.b)
      track('loop-mark', { input: e.pointerType || 'mouse', seconds: secondsBucket(player.b - player.a) })
    }
    else {
      setMarkers(selPrev[0], selPrev[1])
      seek(viewport.pxToTime(x))
    }
    mode = 'none'
    dragX = null
  } else if (mode === 'selectArmed') {
    if (doubleArmed) viewport.zoomAt(2, x) // doble clic sin arrastrar: zoom, como siempre
    mode = 'none'
  } else if (mode === 'pending' && e.pointerId === primaryId) {
    const quick = performance.now() - downTime < 350 && Math.abs(x - startX) < 10 && Math.abs(y - startY) < 12
    if (quick && audioData.peaks) {
      const now = performance.now()
      if (now - lastTap.t < 320 && Math.abs(x - lastTap.x) < 24) {
        viewport.zoomAt(2, x)
        lastTap = { t: 0, x: 0 }
      } else {
        const t = viewport.pxToTime(x)
        if (player.loopEnabled && t >= player.b) toast(m.value.wave.jumpedAfterB)
        seek(t)
        lastTap = { t: now, x }
      }
    }
    mode = 'none'
  } else if (mode === 'marker' || mode === 'band') {
    commitMarkers(mode === 'marker' ? which : 'both')
    mode = 'none'
    dragX = null
  } else if (mode === 'markerPending' || mode === 'bandPending') {
    // Toque sin arrastrar sobre A o B: abre el ajuste fino
    if (mode === 'markerPending') {
      ui.marker = which
      track('marker-fine', { marker: which, from: 'wave' })
    }
    mode = 'none'
  } else if (mode === 'markerPinch') {
    if (e.pointerId === primaryId) {
      commitMarkers(which)
      mode = 'none'
      dragX = null
    } else {
      mode = 'marker'
      const fp = pointers.get(primaryId)
      if (fp) grab = tx(markerTime()) - fp.x
    }
  } else if (mode === 'pinch') {
    if (pointers.size === 1) {
      const [id, p] = [...pointers.entries()][0]
      primaryId = id
      lastX = p.x
      mode = 'pan'
    }
  }
  if (pointers.size === 0) {
    if (mode !== 'none') mode = 'none'
    dragX = null
    scheduleSave()
  }
}

/** El navegador se ha quedado el gesto (p. ej. desplazar la página): no es un toque. */
function onCancel(e: PointerEvent) {
  if (!pointers.has(e.pointerId)) return
  pointers.delete(e.pointerId)
  clearPress()
  if (mode === 'select' || mode === 'selectArmed') setMarkers(selPrev[0], selPrev[1])
  if (mode === 'marker' || mode === 'band' || mode === 'markerPinch') commitMarkers(mode === 'band' ? 'both' : which)
  if (pointers.size === 0) {
    mode = 'none'
    dragX = null
  } else if (mode === 'pinch' || mode === 'markerPinch') mode = 'none'
  dirty = true
}

function onLeave() {
  hoverX = null
  hoverRuler = false
  dirty = true
}

function onWheel(e: WheelEvent) {
  if (!audioData.peaks) return
  e.preventDefault()
  lastInteraction = performance.now()
  const { x } = local(e)
  const dy = e.deltaMode === 1 ? e.deltaY * 16 : e.deltaY
  const dx = e.deltaMode === 1 ? e.deltaX * 16 : e.deltaX
  // Arrastrando un selector con el ratón: zoom anclado en el selector.
  const anchor = mode === 'marker' ? tx(markerTime()) : x
  if (e.ctrlKey) viewport.zoomAt(Math.exp(-dy * 0.01), anchor)
  else if (e.shiftKey || Math.abs(dx) > Math.abs(dy)) {
    const d = Math.abs(dx) > Math.abs(dy) ? dx : dy
    viewport.panPx(d)
  } else viewport.zoomAt(Math.exp(-dy * 0.0025), anchor)
  scheduleSave()
  dirty = true
}

// ---------- Minimapa: gestos ----------
let ovDrag = false, ovGrab = 0
function ovTime(e: PointerEvent) {
  const r = ov.value!.getBoundingClientRect()
  return ((e.clientX - r.left) / r.width) * player.duration
}
function onOvDown(e: PointerEvent) {
  if (!player.duration) return
  ov.value!.setPointerCapture(e.pointerId)
  ovDrag = true
  lastInteraction = performance.now()
  const t = ovTime(e)
  const v = viewport.current
  const span = W / v.pps
  if (t >= v.start && t <= v.start + span) ovGrab = t - (v.start + span / 2)
  else {
    ovGrab = 0
    viewport.centerOn(t)
  }
}
function onOvMove(e: PointerEvent) {
  if (!ovDrag) return
  lastInteraction = performance.now()
  const center = ovTime(e) - ovGrab
  viewport.setDirect(center, W / 2, viewport.target.pps)
  dirty = true
}
function onOvUp() {
  ovDrag = false
  scheduleSave()
}

// ---------- Barra de herramientas ----------
function zoomBy(f: number) {
  lastInteraction = performance.now()
  const xp = tx(player.position)
  viewport.zoomAt(f, xp >= 0 && xp <= W ? xp : W / 2)
  scheduleSave()
}
function zoomLoop() {
  track('zoom-loop')
  viewport.zoomTo(player.a, player.b)
  lastInteraction = performance.now()
  scheduleSave()
}
function zoomAll() {
  viewport.fit()
  scheduleSave()
}
function bringMarker(m: 'a' | 'b') {
  viewport.centerOn(m === 'a' ? player.a : player.b)
  lastInteraction = performance.now()
}
const loopTooSmall = computed(() => player.b - player.a <= 0)
/** ¿Se ve (casi) toda la canción? Decide si el botón ofrece «Ver A–B» o «Ver toda». */
const showingAll = ref(true)
// Primer uso: una sola pista y A/B laten una vez
const coarse = matchMedia('(pointer: coarse)').matches
const showHint = computed(() => !settings.seenHint && player.status === 'ready')
let pulseStart = 0
watch(
  () => player.status,
  (s) => {
    if (s === 'ready' && !settings.seenHint) pulseStart = performance.now()
  },
)

// ---------- Ciclo de vida ----------
let ro: ResizeObserver | null = null
onMounted(() => {
  ctx = cv.value!.getContext('2d')
  octx = ov.value!.getContext('2d')
  readColors()
  scheme.addEventListener('change', readColors)
  window.addEventListener('waveloop:theme', readColors)
  ro = new ResizeObserver(resize)
  ro.observe(box.value!)
  ro.observe(ovBox.value!)
  resize()
  cv.value!.addEventListener('wheel', onWheel, { passive: false })
  raf = requestAnimationFrame(frame)
})
onBeforeUnmount(() => {
  cancelAnimationFrame(raf)
  ro?.disconnect()
  scheme.removeEventListener('change', readColors)
  window.removeEventListener('waveloop:theme', readColors)
  cv.value?.removeEventListener('wheel', onWheel)
})
watch(
  () => [player.a, player.b, player.loopEnabled, player.dataVersion, player.status],
  () => {
    dirty = true
  },
)
watch(
  () => player.dataVersion,
  () => {
    ovCache = null
    cachedKey = ''
  },
)
</script>

<template>
  <section class="wave" :aria-label="m.wave.label">
    <div class="window">
      <div ref="ovBox" class="overview">
        <canvas ref="ov" @pointerdown="onOvDown" @pointermove="onOvMove" @pointerup="onOvUp" @pointercancel="onOvUp" aria-hidden="true" />
      </div>
      <div ref="box" class="main">
        <canvas
          ref="cv"
          role="img"
          :aria-label="m.wave.aria(formatTime(player.a), formatTime(player.b), formatTime(player.position))"
          @pointerdown="onDown"
          @pointermove="onMove"
          @pointerup="onUp"
          @pointercancel="onCancel"
          @pointerleave="onLeave"
        />
        <button v-if="offA" class="edge solid" :class="offA" @click="bringMarker('a')">
          <span v-if="offA === 'left'">‹</span> A <span v-if="offA === 'right'">›</span>
        </button>
        <button v-if="offB" class="edge" :class="[offB, { stacked: offA === offB }]" @click="bringMarker('b')">
          <span v-if="offB === 'left'">‹</span> B <span v-if="offB === 'right'">›</span>
        </button>
        <div v-if="player.status === 'loading'" class="loading">{{ m.wave.loading }}</div>
        <div v-else-if="showHint" class="hint" role="note">
          <span>{{ coarse ? m.wave.hintTouch : m.wave.hintMouse }}</span>
          <button class="hint-ok" @click="settings.seenHint = true">{{ m.wave.hintClose }}</button>
        </div>
      </div>
    </div>
    <div class="toolbar">
      <button class="flat" :title="`${m.wave.zoomOut} (−)`" :aria-label="m.wave.zoomOut" @click="zoomBy(0.5)"><ZoomOut /></button>
      <button class="flat" :title="`${m.wave.zoomIn} (+)`" :aria-label="m.wave.zoomIn" @click="zoomBy(2)"><ZoomIn /></button>
      <button v-if="showingAll" class="flat" :disabled="loopTooSmall" :title="m.wave.fitLoopTitle" @click="zoomLoop"><Scan /> {{ m.wave.fitLoop }}</button>
      <button v-else class="flat" :title="m.wave.fitAllTitle" @click="zoomAll"><Maximize2 /> {{ m.wave.fitAll }}</button>
    </div>
  </section>
</template>

<style scoped>
.wave {
  display: flex;
  flex-direction: column;
  gap: 10px;
}
/* Ventana de la cinta: grafito con bisel */
.window {
  background: var(--window);
  border-radius: var(--r-window);
  padding: 8px;
  display: flex;
  flex-direction: column;
  gap: 6px;
  box-shadow: inset 0 2px 6px rgba(0, 0, 0, 0.55), 0 0 0 1px var(--shell-edge), 0 1px 0 1px var(--shell-light);
}
.overview {
  height: 34px;
  border-radius: 6px;
  background: var(--window-2);
  overflow: hidden;
}
.overview canvas {
  display: block;
  width: 100%;
  height: 100%;
  touch-action: pan-y;
  cursor: pointer;
}
.main {
  position: relative;
  height: clamp(190px, 32vh, 300px);
  border-radius: 6px;
  overflow: hidden;
}
.main canvas {
  display: block;
  width: 100%;
  height: 100%;
  /* Deslizar en vertical desplaza la página; en horizontal mueve la onda. */
  touch-action: pan-y;
  user-select: none;
  -webkit-user-select: none;
}
.edge {
  position: absolute;
  top: 32px;
  height: 26px;
  padding: 0 10px;
  border-radius: 6px;
  font-size: 12px;
  font-weight: 700;
  border: 1.5px solid var(--window-ink);
  background: var(--window);
  color: var(--window-ink);
  animation: pop var(--t-base) var(--ease);
}
.edge.solid {
  background: var(--window-ink);
  color: var(--window);
}
.edge.left {
  left: 8px;
}
.edge.right {
  right: 8px;
}
.edge.stacked {
  top: 64px;
}
@keyframes pop {
  from {
    opacity: 0;
    transform: scale(0.92);
  }
}
.hint {
  position: absolute;
  left: 50%;
  top: 34px;
  transform: translateX(-50%);
  width: min(92%, 440px);
  display: flex;
  align-items: center;
  gap: 10px;
  padding: 8px 8px 8px 14px;
  border-radius: 10px;
  background: var(--window-ink);
  color: var(--window);
  font-size: 13.5px;
  line-height: 1.35;
  box-shadow: 0 8px 24px -8px rgba(0, 0, 0, 0.6);
  animation: pop var(--t-base) var(--ease);
  pointer-events: none;
}
.hint span {
  flex: 1;
}
.hint-ok {
  pointer-events: auto;
  flex: none;
  border: none;
  border-radius: 7px;
  padding: 6px 10px;
  background: var(--window);
  color: var(--window-ink);
  font: inherit;
  font-weight: 600;
}
.loading {
  position: absolute;
  inset: 0;
  display: grid;
  place-items: center;
  color: var(--window-ink-2);
  font-size: 14px;
}
.toolbar {
  display: flex;
  align-items: center;
  gap: 2px;
}
.group {
  display: flex;
  align-items: center;
  gap: 2px;
  flex-wrap: wrap;
}
</style>
