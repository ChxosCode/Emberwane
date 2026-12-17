import { describe, expect, it } from 'vitest'
import {
  camoPhotometry,
  constantPhotometry,
  gmnPhotometry,
  magnitudeToPower,
  opticalSample,
  powerToMagnitude,
} from './index'

describe('Intrinsic photometric conventions', () => {
  it('ties absolute magnitude at 100 km to the adopted instrumental zero point', () => {
    expect(powerToMagnitude(1210, gmnPhotometry)).toBe(0)
    expect(powerToMagnitude(840, camoPhotometry)).toBe(0)
    expect(powerToMagnitude(1210, camoPhotometry)).toBeLessThan(0)
    expect(powerToMagnitude(12.1, gmnPhotometry)).toBeCloseTo(5, 13)
    expect(powerToMagnitude(121000, gmnPhotometry)).toBeCloseTo(-5, 13)
    for (const model of [gmnPhotometry, camoPhotometry, constantPhotometry(0.003, 945)]) {
      for (const mag of [-11.91, -4, 0, 3.7, 6.5, 25.1]) {
        expect(powerToMagnitude(magnitudeToPower(mag, model), model)).toBeCloseTo(mag, 12)
      }
      expect(powerToMagnitude(0, model)).toBe(Infinity)
      expect(magnitudeToPower(Infinity, model)).toBe(0)
    }
  })

  it('maps mechanical watts to optical watts using a fraction, including zero', () => {
    const s = opticalSample(gmnPhotometry, 1e-6, 35000, 1000)
    expect(s.opticalW).toBe(7)
    expect(s.efficiency).toBe(0.007)
    expect(s.extrapolated).toBe(false)
    expect(opticalSample(constantPhotometry(0.007), 1e-8, 11200, 1000)).toEqual(s)
    expect(opticalSample(constantPhotometry(0), 1e-6, 35000, 5000)).toEqual({
      efficiency: 0,
      opticalW: 0,
      absoluteMag: Infinity,
      extrapolated: false,
    })
    expect(opticalSample(camoPhotometry, 1e-6, 35000, 0).absoluteMag).toBe(Infinity)
    expect(opticalSample(constantPhotometry(1), 1e-6, 35000, 5000).opticalW).toBe(5000)
  })

  // Independent calculations with natural logs, v in km/s and m in kg.
  // The last two cases use the rounded inputs of Vida et al. (2024), Table 1.
  it.each([
    [1e-6, 25000, 0.007420099511406438],
    [1e-6, 35000, 0.006762504128707531],
    [1e-6, 65000, 0.001895961509866599],
    [2.67e-7, 35910, 0.00902758697324493],
    [5.69e-5, 62400, 0.0009628553024724071],
  ])('uses instantaneous CAMO parameters at %s kg, %s m/s', (mass, speed, efficiency) => {
    const sample = opticalSample(camoPhotometry, mass, speed, 1e6)
    expect(sample.efficiency).toBeCloseTo(efficiency, 14)
    expect(sample.opticalW).toBeCloseTo(efficiency * 1e6, 9)
    expect(sample.extrapolated).toBe(false)
  })

  it('marks extrapolation beyond the sample and bounds low-speed behavior', () => {
    const sample = (mass: number, speed: number) => opticalSample(camoPhotometry, mass, speed, 1)
    expect(sample(1.7e-7, 13030).extrapolated).toBe(false)
    expect(sample(5.69e-5, 68900).extrapolated).toBe(false)
    for (const mass of [1e-9, 1e-4]) expect(sample(mass, 35000).extrapolated).toBe(true)
    for (const speed of [0, 1, 1000, 2500, 13029, 68901, 71000]) {
      const s = sample(1e-6, speed)
      expect(s.extrapolated).toBe(true)
      expect(s.efficiency).toBeGreaterThanOrEqual(0)
      expect(s.efficiency).toBeLessThan(1)
    }
    expect(sample(1e-6, 500).efficiency).toBe(sample(1e-6, 1000).efficiency / 2)
    expect(sample(1e-6, 0).efficiency).toBe(0)
    expect(sample(1e-6, 35000).efficiency).toBeGreaterThan(sample(1e-5, 35000).efficiency)
  })

  it('rejects invalid inputs and conversions', () => {
    for (const bad of [NaN, -1, Infinity]) {
      expect(() => constantPhotometry(bad)).toThrow(RangeError)
      expect(() => constantPhotometry(0.5, bad)).toThrow(RangeError)
      expect(() => powerToMagnitude(bad, gmnPhotometry)).toThrow(RangeError)
      expect(() => opticalSample(gmnPhotometry, bad, 1, 1)).toThrow(RangeError)
      expect(() => opticalSample(gmnPhotometry, 1, bad, 1)).toThrow(RangeError)
      expect(() => opticalSample(gmnPhotometry, 1, 1, bad)).toThrow(RangeError)
    }
    expect(() => constantPhotometry(1.1)).toThrow(RangeError)
    expect(() => constantPhotometry(0.1, 0)).toThrow(RangeError)
    expect(() => opticalSample(camoPhotometry, 0, 1, 1)).toThrow(RangeError)
    for (const mag of [NaN, -Infinity, 1e6, -1e6])
      expect(() => magnitudeToPower(mag, gmnPhotometry)).toThrow(RangeError)
  })
})
