/**
 * Pirámide de picos: niveles con bins de 32, 64, … 65536 muestras, min/max en Int8.
 * Por debajo de 32 muestras por píxel se pinta directamente desde la mezcla mono.
 */
export interface PeaksLevel {
  binSize: number
  min: Int8Array
  max: Int8Array
}

export interface PeaksData {
  sampleRate: number
  length: number
  /** Factor para normalizar: valor real × gain → [-1, 1]. */
  gain: number
  levels: PeaksLevel[]
  /** Resumen para el minimapa: OVERVIEW_BINS pares min,max intercalados. */
  overview: Int8Array
}

export const OVERVIEW_BINS = 2000
const FIRST_BIN = 32
const LAST_BIN = 65536

const q = (v: number) => Math.max(-127, Math.min(127, Math.round(v * 127)))

export function buildPeaks(mono: Float32Array, sampleRate: number): PeaksData {
  const n = mono.length
  let peak = 0
  for (let i = 0; i < n; i++) {
    const a = Math.abs(mono[i])
    if (a > peak) peak = a
  }
  const gain = peak > 1e-6 ? 1 / peak : 1

  const levels: PeaksLevel[] = []
  // Nivel base desde las muestras.
  const count0 = Math.ceil(n / FIRST_BIN)
  const min0 = new Int8Array(count0)
  const max0 = new Int8Array(count0)
  for (let b = 0; b < count0; b++) {
    let lo = Infinity, hi = -Infinity
    const end = Math.min(n, (b + 1) * FIRST_BIN)
    for (let i = b * FIRST_BIN; i < end; i++) {
      const v = mono[i]
      if (v < lo) lo = v
      if (v > hi) hi = v
    }
    min0[b] = q(lo * gain)
    max0[b] = q(hi * gain)
  }
  levels.push({ binSize: FIRST_BIN, min: min0, max: max0 })
  // Cada nivel siguiente combina pares del anterior.
  while (levels[levels.length - 1].binSize < LAST_BIN) {
    const prev = levels[levels.length - 1]
    const count = Math.ceil(prev.min.length / 2)
    const min = new Int8Array(count)
    const max = new Int8Array(count)
    for (let b = 0; b < count; b++) {
      const i = b * 2, j = Math.min(i + 1, prev.min.length - 1)
      min[b] = Math.min(prev.min[i], prev.min[j])
      max[b] = Math.max(prev.max[i], prev.max[j])
    }
    levels.push({ binSize: prev.binSize * 2, min, max })
  }

  const overview = new Int8Array(OVERVIEW_BINS * 2)
  for (let b = 0; b < OVERVIEW_BINS; b++) {
    const s0 = Math.floor((b * n) / OVERVIEW_BINS)
    const s1 = Math.max(s0 + 1, Math.floor(((b + 1) * n) / OVERVIEW_BINS))
    // Usar el nivel base para ir rápido.
    let lo = 127, hi = -127
    const b0 = Math.floor(s0 / FIRST_BIN), b1 = Math.min(count0 - 1, Math.floor((s1 - 1) / FIRST_BIN))
    for (let k = b0; k <= b1; k++) {
      if (min0[k] < lo) lo = min0[k]
      if (max0[k] > hi) hi = max0[k]
    }
    overview[b * 2] = lo
    overview[b * 2 + 1] = hi
  }
  return { sampleRate, length: n, gain, levels, overview }
}

/** Elige el nivel más detallado cuyo bin no supere las muestras por píxel. null → usar la mezcla mono. */
export function levelFor(levels: PeaksLevel[], samplesPerPx: number): PeaksLevel | null {
  let best: PeaksLevel | null = null
  for (const l of levels) if (l.binSize <= samplesPerPx) best = l
  return best
}

/** Min/max normalizados [-1,1] del rango de muestras [s0, s1). */
export function rangeMinMax(peaks: PeaksData, mono: Float32Array | null, s0: number, s1: number, out: [number, number]) {
  const spp = s1 - s0
  const level = levelFor(peaks.levels, spp)
  let lo = Infinity, hi = -Infinity
  if (level) {
    const b0 = Math.max(0, Math.floor(s0 / level.binSize))
    const b1 = Math.min(level.min.length - 1, Math.max(b0, Math.ceil(s1 / level.binSize) - 1))
    for (let b = b0; b <= b1; b++) {
      if (level.min[b] < lo) lo = level.min[b]
      if (level.max[b] > hi) hi = level.max[b]
    }
    out[0] = lo / 127
    out[1] = hi / 127
  } else if (mono) {
    const i0 = Math.max(0, Math.floor(s0)), i1 = Math.min(mono.length, Math.max(i0 + 1, Math.ceil(s1)))
    for (let i = i0; i < i1; i++) {
      const v = mono[i]
      if (v < lo) lo = v
      if (v > hi) hi = v
    }
    out[0] = lo * peaks.gain
    out[1] = hi * peaks.gain
  } else {
    out[0] = 0
    out[1] = 0
  }
  if (!Number.isFinite(out[0])) out[0] = 0
  if (!Number.isFinite(out[1])) out[1] = 0
}
