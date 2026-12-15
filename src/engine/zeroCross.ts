/** Busca el cruce por cero más cercano a `t` (±windowMs). Evita clics en el salto del bucle. */
export function snapToZeroCrossing(mono: Float32Array, sampleRate: number, t: number, windowMs = 5): number {
  const center = Math.round(t * sampleRate)
  const radius = Math.round((windowMs / 1000) * sampleRate)
  const n = mono.length
  if (center <= 0 || center >= n - 1) return t
  for (let d = 0; d <= radius; d++) {
    for (const i of [center + d, center - d]) {
      if (i <= 0 || i >= n) continue
      const a = mono[i - 1], b = mono[i]
      if (a === 0 || (a < 0 && b >= 0) || (a > 0 && b <= 0)) {
        // Elegir la muestra más cercana a cero de las dos.
        const k = Math.abs(a) < Math.abs(b) ? i - 1 : i
        return k / sampleRate
      }
    }
  }
  return t
}
