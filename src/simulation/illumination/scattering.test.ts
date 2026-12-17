import { describe, expect, it } from 'vitest'
import { horizontalToEnu } from '../../astronomy/frames'
import { scale } from '../physics/path'
import { defaultFlash as settings, type FlashSource } from './types'
import { fastScatter, referenceScatter } from './scattering'

function make(rangeKm: number, altitudeDeg: number, azimuthDeg = 0): FlashSource {
  const enu = scale(horizontalToEnu({ altitudeDeg, azimuthDeg }), rangeKm)
  return { enu, lux100: 0.001, color: [1, 1, 1] }
}
const zenith = { azimuthDeg: 0, altitudeDeg: 90 }
const source = make(100, 90)
describe('Finite-distance atmospheric scattering', () => {
  it('recovers the analytic optical depth of a vertical column on the source axis', () => {
    // Direct and scattered legs partition [0,100] km. Every volume
    // element has identical total attenuation and forward phase.
    const tau = 0.2 * 0.4 * Math.LN10
    const transmission = Math.exp(-tau * (1 - Math.exp(-100 / 8)))
    const n = 4096
    let integral = 0
    for (let i = 0; i < n; i++) {
      const h = ((i + 0.5) * 30) / n
      integral += (((Math.exp(-h / 8) * tau) / 8) * (100 / (100 - h)) ** 2 * 30) / n
    }
    const expected = ((source.lux100 * transmission * 3) / (8 * Math.PI)) * integral
    const molecular = { ...settings, aerosolShare: 0 }
    const exact = referenceScatter([source], zenith, molecular, 0.2, 0)
    expect(exact / expected).toBeCloseTo(1, 6)
    expect(Math.abs(fastScatter([source], zenith, molecular, 0.2, 0) / expected - 1)).toBeLessThan(
      0.001,
    )
    expect(referenceScatter([source], zenith, { ...molecular, directionality: 0 }, 0.2, 0)).toBe(
      exact,
    )
  })

  it('separates occultation of a finite chord from visibility of the meteor at the eye', () => {
    const behind = make(1300, -2)
    const away = { azimuthDeg: 180, altitudeDeg: 0 }
    const reference = referenceScatter([behind], zenith, settings, 0.2, 0)
    expect(reference).toBeGreaterThan(0)
    expect(fastScatter([behind], zenith, settings, 0.2, 0) / reference).toBeCloseTo(1, 2)
    for (const fn of [fastScatter, referenceScatter]) {
      expect(fn([behind], away, settings, 0.2, 0)).toBe(0)
      expect(fn([make(12850, -90)], zenith, settings, 0.2, 0)).toBe(0)
      expect(fn([source], { ...away, altitudeDeg: -0.1 }, settings, 0.2, 0)).toBe(0)
    }
  })

  it('uses unextincted finite-source weights once and leaves all gain outside the transport', () => {
    const a = make(127, 44),
      b = make(180, 28, 210)
    for (const fn of [fastScatter, referenceScatter]) {
      const single = fn([a], zenith, settings, 0.2, 180)
      const other = fn([b], zenith, settings, 0.2, 180)
      expect(single).toBeGreaterThan(0)
      expect(fn([a, b], zenith, settings, 0.2, 180)).toBe(single + other)
      expect(fn([a, a], zenith, settings, 0.2, 180)).toBe(2 * single)
      expect(fn([{ ...a, lux100: 2 * a.lux100 }], zenith, settings, 0.2, 180)).toBe(2 * single)
      expect(fn([a], zenith, { ...settings, mode: 'inspect', gain: 1000 }, 0.2, 180)).toBe(single)
      expect(fn([a], zenith, settings, 0, 180)).toBe(0)
      expect(fn([], zenith, settings, 0.2, 180)).toBe(0)
      expect(fn([{ ...a, lux100: 0 }], zenith, settings, 0.2, 180)).toBe(0)
    }
  })

  it('bounds the response when a low experimental source passes through the sight line', () => {
    const beam = { azimuthDeg: 26, altitudeDeg: 45 }
    const low = make(25, 45, 26)
    const reference = referenceScatter([low], beam, settings, 0.2, 180)
    expect(Number.isFinite(reference)).toBe(true)
    expect(reference).toBeGreaterThan(0)
    expect(Math.abs(fastScatter([low], beam, settings, 0.2, 180) / reference - 1)).toBeLessThan(
      0.02,
    )
    expect(Number.isFinite(fastScatter([make(0, 0)], beam, settings, 0.2, 180))).toBe(true)
  })
  it('rejects nonphysical extinction, aerosol and source inputs', () => {
    const run = (edit: Partial<typeof settings> = {}, k = 0.2, s = source) =>
      fastScatter([s], zenith, { ...settings, ...edit }, k, 0)
    expect(() => run({ aerosolShare: 1.1 })).toThrow(RangeError)
    expect(() => run({ directionality: 1 })).toThrow(RangeError)
    expect(() => run({ scaleHeightKm: 0 })).toThrow(RangeError)
    expect(() => run({}, -0.1)).toThrow(RangeError)
    expect(() => run({}, 0.2, { ...source, lux100: -1 })).toThrow(RangeError)
  })
})
