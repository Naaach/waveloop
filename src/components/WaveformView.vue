<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { engine } from '../engine/AudioEngine'
import { player, audioData, viewport, setMarkers, setA, setB, commitMarkers, seek, scheduleSave } from '../stores/player'
import { rangeMinMax, OVERVIEW_BINS } from '../waveform/peaks'
import { STEPS, stepIndexFor, minorDivisions, decimalsFor, ticksIn, smoothstep } from '../waveform/ruler'
import { formatTime } from '../waveform/format'
import Icon from './Icon.vue'

const RULER_H = 24
const HANDLE_ZONE = 30 // franja inferior con las asas de A y B
const FOLLOW_FRAC = 0.35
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
const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)')

// ---------- Colores desde los tokens CSS ----------
function readColors() {
  const cs = getComputedStyle(document.documentElement)
  const v = (n: string) => cs.getPropertyValue(n).trim()
  colors = {
    wave: v('--wave'),
    played: v('--wave-played'),
    accent: v('--accent'),
    accentB: v('--accent-b'),
    loop: v('--loop-tint'),
    loopOn: v('--loop-tint-on'),
    playhead: v('--playhead'),
    rulerBg: v('--ruler-bg'),
    grid: v('--grid'),
    border: v('--border'),
    text2: v('--text-2'),
    text3: v('--text-3'),
    surface: v('--surface'),
    contrast: v('--accent-contrast'),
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

  if (tops.length < W + 1) {
    tops = new Float32Array(W + 1)
    bots = new Float32Array(W + 1)
  }
  let n = 0
  for (let x = 0; x <= W; x++) {
    const s0 = (v.start + x / v.pps) * sr
    if (s0 >= peaks.length) break
    const s1 = Math.min(peaks.length, s0 + spp)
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
  path.moveTo(0, tops[0])
  for (let x = 1; x < n; x++) path.lineTo(x, tops[x])
  for (let x = n - 1; x >= 0; x--) path.lineTo(x, bots[x])
  path.closePath()
  return path
}

let cachedPath: Path2D | null = null
let cachedKey = ''

function drawRuler(c: CanvasRenderingContext2D) {
  const v = viewport.current
  const t0 = v.start, t1 = viewport.end
  c.fillStyle = colors.rulerBg
  c.fillRect(0, 0, W, RULER_H)
  c.fillStyle = colors.border
  c.fillRect(0, RULER_H - 1, W, 1)

  const idx = stepIndexFor(v.pps)
  const major = STEPS[idx]
  const finer = idx > 0 ? STEPS[idx - 1] : null
  const minor = major / minorDivisions(major)
  const minorA = smoothstep(4, 12, minor * v.pps)
  const finerA = finer ? smoothstep(62, 90, finer * v.pps) : 0
  c.font = '500 11px ' + getComputedStyle(document.body).fontFamily
  c.textBaseline = 'middle'

  // Marcas menores
  if (minorA > 0) {
    c.globalAlpha = minorA * 0.7
    c.fillStyle = colors.text3
    for (const t of ticksIn(t0, t1, minor)) c.fillRect(Math.round(tx(t)), RULER_H - 5, 1, 4)
  }
  // Nivel más fino, apareciendo con suavidad
  const isMajor = (t: number) => Math.abs(t / major - Math.round(t / major)) < 1e-6
  if (finer && finerA > 0) {
    for (const t of ticksIn(t0, t1, finer)) {
      if (isMajor(t)) continue
      const x = Math.round(tx(t))
      c.globalAlpha = 0.4 + finerA * 0.6
      c.fillStyle = colors.text3
      c.fillRect(x, RULER_H - 5 - 4 * finerA, 1, 4 + 4 * finerA)
      c.globalAlpha = finerA
      c.fillStyle = colors.text2
      c.fillText(labelFor(t, finer), x + 4, 10)
    }
  }
  // Marcas mayores con etiqueta y rejilla tenue
  c.globalAlpha = 1
  for (const t of ticksIn(t0, t1, major)) {
    const x = Math.round(tx(t))
    c.fillStyle = colors.text3
    c.fillRect(x, RULER_H - 9, 1, 8)
    c.fillStyle = colors.text2
    c.fillText(labelFor(t, major), x + 4, 10)
    c.fillStyle = colors.grid
    c.fillRect(x, RULER_H, 1, waveBottom() - RULER_H)
  }
  c.globalAlpha = 1
}

function drawHandle(c: CanvasRenderingContext2D, x: number, label: string, color: string) {
  const w = 24, h = 20
  const y = H - HANDLE_ZONE + (HANDLE_ZONE - h) / 2
  c.fillStyle = color
  c.beginPath()
  c.roundRect(x - w / 2, y, w, h, 6)
  c.fill()
  c.fillStyle = colors.contrast
  c.font = '700 12px ' + getComputedStyle(document.body).fontFamily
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
    c.fillStyle = colors.accent
    c.globalAlpha = player.loopEnabled ? 0.55 : 0.3
    c.fillRect(xa, yBand - 2, xb - xa, 4)
    c.globalAlpha = 1
    // Líneas A/B
    c.fillStyle = colors.accent
    c.fillRect(Math.round(xa) - 0.75, RULER_H, 1.5, H - RULER_H - HANDLE_ZONE + 4)
    c.fillStyle = colors.accentB
    c.fillRect(Math.round(xb) - 0.75, RULER_H, 1.5, H - RULER_H - HANDLE_ZONE + 4)
    // Triángulos en la regla
    tri(c, xa, colors.accent)
    tri(c, xb, colors.accentB)
    drawHandle(c, xa, 'A', colors.accent)
    drawHandle(c, xb, 'B', colors.accentB)

    // Cursor de reproducción
    c.fillStyle = colors.playhead
    c.fillRect(Math.round(xp) - 1, RULER_H, 2, H - RULER_H - HANDLE_ZONE)
    c.beginPath()
    c.moveTo(xp - 6, RULER_H - 8)
    c.lineTo(xp + 6, RULER_H - 8)
    c.lineTo(xp, RULER_H)
    c.closePath()
    c.fill()

    // Hover (ratón)
    if (hoverX !== null && mode === 'none') {
      const th = viewport.pxToTime(hoverX)
      if (th >= 0 && th <= dur) {
        c.fillStyle = colors.text3
        c.globalAlpha = 0.6
        c.fillRect(crisp(hoverX) - 0.5, RULER_H, 1, waveBottom() - RULER_H)
        c.globalAlpha = 1
        const label = formatTime(th, 3)
        c.font = '600 11px ' + getComputedStyle(document.body).fontFamily
        const w = c.measureText(label).width + 10
        const lx = Math.min(Math.max(hoverX - w / 2, 2), W - w - 2)
        c.fillStyle = colors.playhead
        c.beginPath()
        c.roundRect(lx, 2, w, RULER_H - 6, 4)
        c.fill()
        c.fillStyle = colors.surface
        c.textBaseline = 'middle'
        c.fillText(label, lx + 5, 2 + (RULER_H - 6) / 2 + 0.5)
      }
    }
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
    c.fillStyle = colors.wave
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
  c.fillStyle = colors.accent
  c.globalAlpha = player.loopEnabled ? 0.22 : 0.12
  c.fillRect(player.a * k, 0, (player.b - player.a) * k, OH)
  c.globalAlpha = 1
  // Ventana del viewport
  const x0 = viewport.current.start * k
  const x1 = Math.max(x0 + 6, viewport.end * k)
  c.strokeStyle = colors.text2
  c.lineWidth = 1.5
  c.beginPath()
  c.roundRect(Math.max(0.75, x0), 0.75, Math.min(OW - 0.75, x1) - Math.max(0.75, x0), OH - 1.5, 4)
  c.stroke()
  // Cursor
  c.fillStyle = colors.playhead
  c.fillRect(Math.round(player.position * k) - 0.75, 0, 1.5, OH)
}

// ---------- Bucle de animación ----------
function frame(ts: number) {
  raf = requestAnimationFrame(frame)
  const dt = lastTs ? Math.min(ts - lastTs, 64) : 16
  lastTs = ts
  if (player.status === 'ready') {
    const p = engine.position()
    if (p !== player.position) {
      player.position = p
      dirty = true
    }
  }
  // Auto-desplazamiento al arrastrar un selector cerca del borde
  if ((mode === 'marker' || mode === 'band') && dragX !== null) {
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
  let tau = viewport.tau
  if (player.playing && player.follow && idle && mode === 'none' && player.status === 'ready') {
    const loopFits = player.loopEnabled && player.a >= viewport.target.start && player.b <= viewport.target.start + W / viewport.target.pps
    if (!loopFits) {
      const pos = player.position
      const x = viewport.timeToPx(pos, viewport.target)
      const jumped = x < 0 || x > W
      viewport.follow(pos, FOLLOW_FRAC)
      tau = jumped ? 180 : 120
    }
  }
  if (viewport.tick(dt, reducedMotion.matches ? 0 : tau)) dirty = true
  if (dirty) {
    dirty = false
    draw()
    drawOverview()
  }
}

// ---------- Gestos ----------
type Mode = 'none' | 'pending' | 'pan' | 'marker' | 'band' | 'pinch' | 'markerPinch'
let mode: Mode = 'none'
const pointers = new Map<number, { x: number; y: number; type: string }>()
let primaryId = -1
let startX = 0, startY = 0, lastX = 0, downTime = 0
let dragX: number | null = null
let which: 'a' | 'b' = 'a'
let grab = 0
let bandT0 = 0, bandA0 = 0, bandB0 = 0
let pinchDist = 1, pinchPps = 1, pinchT = 0
let lastTap = { t: 0, x: 0 }

function local(e: PointerEvent | WheelEvent | MouseEvent) {
  const r = cv.value!.getBoundingClientRect()
  return { x: e.clientX - r.left, y: e.clientY - r.top }
}

function hitTest(x: number, y: number, touch: boolean): 'a' | 'b' | 'band' | 'ruler' | 'wave' {
  if (!audioData.peaks) return 'wave'
  const xa = tx(player.a), xb = tx(player.b)
  const inHandles = y >= H - HANDLE_ZONE - (touch ? 12 : 0)
  const r = touch ? 22 : 13
  const da = Math.abs(x - xa), db = Math.abs(x - xb)
  if (inHandles) {
    if (da <= r || db <= r) return da <= db ? 'a' : 'b'
    if (x > xa && x < xb) return 'band'
  }
  // Las líneas también se pueden agarrar
  const lr = touch ? 10 : 5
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
    if (hit === 'a' || hit === 'b') {
      mode = 'marker'
      which = hit
      grab = tx(markerTime()) - x
      dragX = x
    } else if (hit === 'band') {
      mode = 'band'
      bandT0 = viewport.pxToTime(x)
      bandA0 = player.a
      bandB0 = player.b
      dragX = x
    } else mode = 'pending'
  } else if (pointers.size === 2) {
    pinchDist = dist()
    pinchPps = viewport.current.pps
    if (mode === 'marker') {
      mode = 'markerPinch'
    } else if (mode === 'band') {
      commitMarkers()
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
      const hit = hitTest(x, y, false)
      cv.value!.style.cursor = hit === 'a' || hit === 'b' ? 'ew-resize' : hit === 'band' ? 'grab' : 'default'
      dirty = true
    }
    return
  }
  pointers.set(e.pointerId, { x, y, type: e.pointerType })
  lastInteraction = performance.now()
  if (mode === 'pending' && Math.abs(x - startX) > 5) mode = 'pan'
  if (mode === 'pan' && e.pointerId === primaryId) {
    viewport.panPx(-(x - lastX))
    lastX = x
  } else if ((mode === 'marker' || mode === 'band') && e.pointerId === primaryId) {
    dragX = x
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
  if (mode === 'pending' && e.pointerId === primaryId) {
    const quick = performance.now() - downTime < 350 && Math.abs(x - startX) < 6 && Math.abs(y - startY) < 10
    if (quick && audioData.peaks) {
      const now = performance.now()
      if (now - lastTap.t < 320 && Math.abs(x - lastTap.x) < 24) {
        viewport.zoomAt(2, x)
        lastTap = { t: 0, x: 0 }
      } else {
        seek(viewport.pxToTime(x))
        lastTap = { t: now, x }
      }
    }
    mode = 'none'
  } else if (mode === 'marker' || mode === 'band') {
    commitMarkers(mode === 'marker' ? which : 'both')
    mode = 'none'
    dragX = null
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

function onLeave() {
  hoverX = null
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

// ---------- Ciclo de vida ----------
let ro: ResizeObserver | null = null
onMounted(() => {
  ctx = cv.value!.getContext('2d')
  octx = ov.value!.getContext('2d')
  readColors()
  scheme.addEventListener('change', readColors)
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
  <section class="wave card" aria-label="Forma de onda">
    <div ref="ovBox" class="overview">
      <canvas ref="ov" @pointerdown="onOvDown" @pointermove="onOvMove" @pointerup="onOvUp" @pointercancel="onOvUp" aria-hidden="true" />
    </div>
    <div ref="box" class="main">
      <canvas
        ref="cv"
        role="img"
        :aria-label="`Onda. A ${formatTime(player.a)}, B ${formatTime(player.b)}, posición ${formatTime(player.position)}`"
        @pointerdown="onDown"
        @pointermove="onMove"
        @pointerup="onUp"
        @pointercancel="onUp"
        @pointerleave="onLeave"
      />
      <button v-if="offA" class="edge" :class="[offA, 'a']" @click="bringMarker('a')">
        <span v-if="offA === 'left'">‹</span> A <span v-if="offA === 'right'">›</span>
      </button>
      <button v-if="offB" class="edge" :class="[offB, 'b', { stacked: offA === offB }]" @click="bringMarker('b')">
        <span v-if="offB === 'left'">‹</span> B <span v-if="offB === 'right'">›</span>
      </button>
      <div v-if="player.status === 'loading'" class="loading">Cargando audio…</div>
    </div>
    <div class="toolbar">
      <div class="group">
        <button class="btn small ghost" title="Alejar (−)" aria-label="Alejar" @click="zoomBy(0.5)"><Icon name="minus" /></button>
        <button class="btn small ghost" title="Acercar (+)" aria-label="Acercar" @click="zoomBy(2)"><Icon name="plus" /></button>
        <span class="sep" />
        <button class="btn small ghost" :disabled="loopTooSmall" title="Ver el bucle (Z)" @click="zoomLoop"><Icon name="fitLoop" /> Bucle</button>
        <button class="btn small ghost" title="Ver toda la canción (Shift+Z)" @click="zoomAll"><Icon name="fitAll" /> Todo</button>
      </div>
      <button class="btn small" :class="{ on: player.follow }" :aria-pressed="player.follow" title="Seguir el cursor" @click="player.follow = !player.follow">
        <Icon name="follow" /> Seguir
      </button>
    </div>
  </section>
</template>

<style scoped>
.wave {
  padding: 10px;
  display: flex;
  flex-direction: column;
  gap: 8px;
}
.overview {
  height: 40px;
  border-radius: 8px;
  background: var(--surface-2);
  overflow: hidden;
}
.overview canvas {
  display: block;
  width: 100%;
  height: 100%;
  touch-action: none;
  cursor: pointer;
}
.main {
  position: relative;
  height: clamp(190px, 34vh, 320px);
  border-radius: 10px;
  overflow: hidden;
  background: var(--surface);
  border: 1px solid var(--border);
}
.main canvas {
  display: block;
  width: 100%;
  height: 100%;
  touch-action: none;
  user-select: none;
  -webkit-user-select: none;
}
.edge {
  position: absolute;
  top: 32px;
  height: 28px;
  padding: 0 10px;
  border: none;
  border-radius: 999px;
  font-size: 12px;
  font-weight: 700;
  color: var(--accent-contrast);
  box-shadow: var(--shadow);
  animation: pop var(--t-base) var(--ease);
}
.edge.left {
  left: 8px;
}
.edge.right {
  right: 8px;
}
.edge.a {
  background: var(--accent);
}
.edge.b {
  background: var(--accent-b);
}
.edge.stacked {
  top: 66px;
}
@keyframes pop {
  from {
    opacity: 0;
    transform: scale(0.9);
  }
}
.loading {
  position: absolute;
  inset: 0;
  display: grid;
  place-items: center;
  color: var(--text-2);
  font-size: 14px;
}
.toolbar {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  flex-wrap: wrap;
}
.group {
  display: flex;
  align-items: center;
  gap: 2px;
}
.sep {
  width: 1px;
  height: 20px;
  background: var(--border);
  margin: 0 6px;
}
</style>
