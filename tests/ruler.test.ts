import { describe, expect, it } from 'vitest'
import { stepIndexFor, STEPS, decimalsFor, ticksIn } from '../src/waveform/ruler'
import { formatTime, parseTime } from '../src/waveform/format'

describe('regla', () => {
  it('elige el menor paso con al menos 90 px', () => {
    expect(STEPS[stepIndexFor(100)]).toBe(1)
    expect(STEPS[stepIndexFor(10)]).toBe(10)
    expect(STEPS[stepIndexFor(60000)]).toBe(0.005)
    // cada paso divide al siguiente
    for (let i = 1; i < STEPS.length; i++) expect(Math.abs(STEPS[i] / STEPS[i - 1] - Math.round(STEPS[i] / STEPS[i - 1]))).toBeLessThan(1e-9)
  })
  it('decimales según el paso', () => {
    expect(decimalsFor(5)).toBe(0)
    expect(decimalsFor(0.5)).toBe(1)
    expect(decimalsFor(0.02)).toBe(2)
    expect(decimalsFor(0.005)).toBe(3)
  })
  it('marcas dentro del rango', () => {
    expect(ticksIn(0.95, 3.1, 1)).toEqual([1, 2, 3])
  })
})

describe('formato de tiempo', () => {
  it('formatea y redondea', () => {
    expect(formatTime(75.4321)).toBe('1:15.432')
    expect(formatTime(59.9996)).toBe('1:00.000')
    expect(formatTime(3, 0)).toBe('0:03')
  })
  it('entiende entradas', () => {
    expect(parseTime('1:15.5')).toBeCloseTo(75.5)
    expect(parseTime('12,25')).toBeCloseTo(12.25)
    expect(parseTime('abc')).toBeNull()
  })
})
