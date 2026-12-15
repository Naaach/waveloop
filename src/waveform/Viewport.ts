/**
 * Qué trozo de la canción se ve: `start` (s) y `pps` (píxeles por segundo).
 * Las interacciones cambian `target`; `tick()` acerca `current` con suavizado
 * exponencial independiente del framerate. El zoom se interpola en log(pps) y
 * alrededor de un píxel ancla, para que el punto bajo el cursor no se mueva.
 */
export interface View {
  start: number
  pps: number
}

export const MAX_PPS = 60000 // 1 ms = 60 px

export class Viewport {
  duration = 1
  width = 1
  target: View = { start: 0, pps: 100 }
  current: View = { start: 0, pps: 100 }
  private anchorPx = 0
  tau = 90 // ms

  get minPps() {
    return this.width / Math.max(this.duration, 0.001)
  }

  setDuration(d: number) {
    this.duration = Math.max(d, 0.001)
    this.fit(true)
  }

  setWidth(w: number) {
    if (w <= 0 || w === this.width) return
    // Mantener el mismo tramo de tiempo visible al cambiar el ancho.
    const span = this.width / this.current.pps
    this.width = w
    this.target.pps = this.current.pps = w / span
    this.clampTarget()
    this.current = { ...this.target }
  }

  private clamp(v: View): View {
    const pps = Math.min(Math.max(v.pps, this.minPps), MAX_PPS)
    const span = this.width / pps
    const start = Math.min(Math.max(v.start, 0), Math.max(0, this.duration - span))
    return { start, pps }
  }
  private clampTarget() {
    this.target = this.clamp(this.target)
  }

  timeToPx(t: number, v: View = this.current) {
    return (t - v.start) * v.pps
  }
  pxToTime(x: number, v: View = this.current) {
    return v.start + x / v.pps
  }
  get end() {
    return this.current.start + this.width / this.current.pps
  }

  /** Zoom animado alrededor de un píxel. */
  zoomAt(factor: number, anchorPx: number, immediate = false) {
    const t = this.pxToTime(anchorPx, this.target)
    const pps = this.target.pps * factor
    this.target = this.clamp({ pps, start: t - anchorPx / Math.min(Math.max(pps, this.minPps), MAX_PPS) })
    this.anchorPx = anchorPx
    if (immediate) this.current = { ...this.target }
  }

  /** Desplazamiento directo (sigue al dedo, sin retardo). */
  panPx(dx: number) {
    this.target = this.clamp({ ...this.target, start: this.target.start + dx / this.target.pps })
    this.current = this.clamp({ ...this.current, start: this.current.start + dx / this.current.pps })
  }

  /** Coloca el tiempo `t` en el píxel `px` con el zoom `pps` (para pellizcos). */
  setDirect(t: number, px: number, pps: number) {
    const p = Math.min(Math.max(pps, this.minPps), MAX_PPS)
    this.target = this.clamp({ pps: p, start: t - px / p })
    this.current = { ...this.target }
  }

  /** Animar hasta que [t0, t1] llene la vista con un margen. */
  zoomTo(t0: number, t1: number, pad = 0.08) {
    const span = Math.max(t1 - t0, 0.002)
    const total = span * (1 + pad * 2)
    const pps = this.width / total
    this.target = this.clamp({ pps, start: t0 - span * pad })
    this.anchorPx = this.width / 2
  }

  fit(immediate = false) {
    this.target = this.clamp({ start: 0, pps: this.minPps })
    this.anchorPx = this.width / 2
    if (immediate) this.current = { ...this.target }
  }

  /** Mover la vista para que `t` quede en la fracción `frac` del ancho (seguimiento). */
  follow(t: number, frac: number) {
    this.target = this.clamp({ ...this.target, start: t - (this.width * frac) / this.target.pps })
    this.anchorPx = this.width * frac
  }

  /** Fija el inicio de la vista directamente (seguimiento enclavado al cabezal). */
  lockStart(start: number) {
    const v = this.clamp({ ...this.current, start })
    this.current = v
    this.target = { ...v }
  }

  /** Animar sin cambiar el zoom para que `t` quede centrado. */
  centerOn(t: number) {
    this.target = this.clamp({ ...this.target, start: t - this.width / 2 / this.target.pps })
    this.anchorPx = this.width / 2
  }

  /** Avanza la animación. Devuelve true si la vista ha cambiado. */
  tick(dtMs: number, tau = this.tau): boolean {
    const c = this.current, g = this.target
    const lc = Math.log(c.pps), lg = Math.log(g.pps)
    const ax = this.anchorPx
    const tc = c.start + ax / c.pps
    const tg = g.start + ax / g.pps
    const dPx = Math.abs(tg - tc) * g.pps
    if (Math.abs(lg - lc) < 1e-4 && dPx < 0.05) {
      if (c.start === g.start && c.pps === g.pps) return false
      this.current = { ...g }
      return true
    }
    const k = tau <= 0 ? 1 : 1 - Math.exp(-dtMs / tau)
    const pps = Math.exp(lc + (lg - lc) * k)
    const ta = tc + (tg - tc) * k
    this.current = { pps, start: ta - ax / pps }
    return true
  }

  get animating() {
    return this.current.start !== this.target.start || this.current.pps !== this.target.pps
  }
}
