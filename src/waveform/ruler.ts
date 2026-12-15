/** Regla de tiempo adaptativa: elige el paso según el zoom y decide cuántos decimales mostrar. */
// Cada paso divide al siguiente: al hacer zoom las etiquetas nuevas aparecen entre las existentes, sin saltos de rejilla.
export const STEPS = [0.001, 0.005, 0.01, 0.05, 0.1, 0.5, 1, 5, 10, 30, 60, 300, 600]
export const MIN_LABEL_PX = 90

export function stepIndexFor(pps: number, minPx = MIN_LABEL_PX): number {
  for (let i = 0; i < STEPS.length; i++) if (STEPS[i] * pps >= minPx) return i
  return STEPS.length - 1
}

export function minorDivisions(step: number): number {
  if (step === 15 || step === 30) return 3
  if (step === 60 || step === 120) return 4
  const mant = Math.round(step / 10 ** Math.floor(Math.log10(step) + 1e-9))
  return mant === 2 ? 4 : 5
}

export function decimalsFor(step: number): number {
  if (step >= 1) return 0
  if (step >= 0.1) return 1
  if (step >= 0.01) return 2
  return 3
}

/** Marcas visibles de un paso en [t0, t1]. */
export function ticksIn(t0: number, t1: number, step: number): number[] {
  const out: number[] = []
  const first = Math.ceil(t0 / step - 1e-9)
  for (let k = first; k * step <= t1 + 1e-9; k++) out.push(+(k * step).toFixed(6))
  return out
}

export const smoothstep = (e0: number, e1: number, x: number) => {
  const t = Math.min(Math.max((x - e0) / (e1 - e0), 0), 1)
  return t * t * (3 - 2 * t)
}
