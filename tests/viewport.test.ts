import { describe, expect, it } from 'vitest'
import { Viewport, MAX_PPS } from '../src/waveform/Viewport'
import { buildPeaks, rangeMinMax } from '../src/waveform/peaks'
import { snapToZeroCrossing } from '../src/engine/zeroCross'

describe('viewport', () => {
  const make = () => {
    const v = new Viewport()
    v.setWidth(1000)
    v.setDuration(100)
    return v
  }
  it('arranca mostrando toda la canción', () => {
    const v = make()
    expect(v.current.pps).toBeCloseTo(10)
    expect(v.current.start).toBe(0)
  })
  it('el zoom mantiene fijo el punto bajo el cursor', () => {
    const v = make()
    const t = v.pxToTime(400)
    v.zoomAt(4, 400, true)
    expect(v.pxToTime(400)).toBeCloseTo(t, 6)
  })
  it('la animación converge sin mover el ancla', () => {
    const v = make()
    const t = v.pxToTime(250)
    v.zoomAt(8, 250)
    for (let i = 0; i < 200; i++) {
      v.tick(16)
      expect(v.pxToTime(250)).toBeCloseTo(t, 4)
    }
    expect(v.animating).toBe(false)
  })
  it('respeta los límites', () => {
    const v = make()
    v.zoomAt(1e9, 500, true)
    expect(v.current.pps).toBe(MAX_PPS)
    v.fit(true)
    v.panPx(-5000)
    expect(v.current.start).toBe(0)
  })
})

describe('picos', () => {
  it('normaliza y agrega min/max', () => {
    const sr = 1000
    const mono = new Float32Array(10000)
    for (let i = 0; i < mono.length; i++) mono[i] = 0.5 * Math.sin((i / sr) * 2 * Math.PI * 5)
    const p = buildPeaks(mono, sr)
    const out: [number, number] = [0, 0]
    rangeMinMax(p, mono, 0, 10000, out)
    expect(out[1]).toBeCloseTo(1, 1)
    expect(out[0]).toBeCloseTo(-1, 1)
  })
  it('encuentra el cruce por cero', () => {
    const sr = 48000
    const mono = new Float32Array(sr)
    for (let i = 0; i < sr; i++) mono[i] = Math.sin((i / sr) * 2 * Math.PI * 100)
    const t = snapToZeroCrossing(mono, sr, 0.0123)
    const i = Math.round(t * sr)
    expect(Math.abs(mono[i])).toBeLessThan(0.02)
    expect(Math.abs(t - 0.0123)).toBeLessThan(0.005)
  })
})
