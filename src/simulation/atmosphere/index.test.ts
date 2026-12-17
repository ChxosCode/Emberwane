import { describe, expect, it } from 'vitest'
import { exponentialAtmosphere, standard1976 } from './index'

describe('U.S. Standard Atmosphere 1976', () => {
  const { densityAt } = standard1976

  it('recovers the geometric altitude rows of Table I in SI units', () => {
    for (const [m, kgM3] of [
      [0, 1.225],
      [11000, 0.3648],
      [25000, 0.040084],
      [50000, 1.0269e-3],
      [60000, 3.0968e-4],
      [70000, 8.2829e-5],
      [80000, 1.8458e-5],
      [86000, 6.958e-6],
      [90000, 3.416e-6],
      [100000, 5.604e-7],
      [110000, 9.708e-8],
      [120000, 2.222e-8],
    ] as const) {
      expect(densityAt(m)).toBe(kgM3)
    }
  })

  it('interpolates in log density and stays continuous through each knot', () => {
    for (let z = 0; z < 120000; z += 1000) {
      const a = densityAt(z)
      const b = densityAt(z + 1000)
      expect(b).toBeGreaterThan(0)
      expect(b).toBeLessThan(a)
      expect(densityAt(z + 500) / Math.sqrt(a * b)).toBeCloseTo(1, 13)
      expect(densityAt(z + 0.001) / a).toBeCloseTo(1, 6)
      expect(densityAt(z + 999.999) / b).toBeCloseTo(1, 6)
    }
  })

  it('agrees with selected intermediate Table I rows to within 0.1% relative', () => {
    // These geometric heights are not knots in the bundled table.
    for (const [m, kgM3] of [
      [500, 1.1673],
      [10500, 3.8857e-1],
      [21500, 6.9881e-2],
      [28500, 2.3206e-2],
      [37400, 5.871e-3],
      [48600, 1.2221e-3],
      [52500, 7.6061e-4],
      [60500, 2.9093e-4],
      [71500, 6.7037e-5],
      [79500, 1.9971e-5],
      [85500, 7.5641e-6],
      [86500, 6.366e-6],
      [90500, 3.126e-6],
      [95500, 1.273e-6],
      [99500, 6.139e-7],
    ] as const) {
      expect(Math.abs(densityAt(m) / kgM3 - 1)).toBeLessThan(0.001)
    }
  })

  it('allows for interpolation across the temperature gradient change near 51.4 km', () => {
    expect(Math.abs(densityAt(51500) / 8.5305e-4 - 1)).toBeLessThan(0.0025)
  })

  it('rejects invalid and out-of-envelope samples', () => {
    for (const altitude of [-0.001, 120000.001, Infinity, -Infinity, NaN]) {
      expect(() => densityAt(altitude)).toThrow(RangeError)
    }
  })
})

describe('Exponential reference atmosphere', () => {
  it('uses a selectable altitude origin and one e-fold per scale height', () => {
    const atSeaLevel = exponentialAtmosphere(1.225, 8000)
    expect(atSeaLevel.densityAt(0)).toBe(1.225)
    const reference = 3.416e-6
    const profile = exponentialAtmosphere(reference, 5600, 90000)
    expect(profile.densityAt(90000)).toBe(reference)
    expect(profile.densityAt(95600) / reference).toBeCloseTo(1 / Math.E, 14)
    expect(profile.densityAt(84400) / reference).toBeCloseTo(Math.E, 14)
  })

  it('supports exact vacuum independently of the scale height', () => {
    const vacuum = exponentialAtmosphere(0, 1, 120000)
    expect(vacuum.densityAt(0)).toBe(0)
    expect(vacuum.densityAt(120000)).toBe(0)
    expect(() => vacuum.densityAt(NaN)).toThrow(RangeError)
  })

  it('rejects invalid parameters, overflow and underflow', () => {
    for (const n of [NaN, Infinity, -Infinity]) {
      expect(() => exponentialAtmosphere(n, 1000)).toThrow(RangeError)
      expect(() => exponentialAtmosphere(1, n)).toThrow(RangeError)
      expect(() => exponentialAtmosphere(1, 1000, n)).toThrow(RangeError)
      expect(() => exponentialAtmosphere(1, 1000).densityAt(n)).toThrow(RangeError)
    }
    expect(() => exponentialAtmosphere(-1, 1)).toThrow(RangeError)
    expect(() => exponentialAtmosphere(1, 0)).toThrow(RangeError)
    expect(() => exponentialAtmosphere(1, -1)).toThrow(RangeError)
    expect(() => exponentialAtmosphere(1, 1).densityAt(1000)).toThrow(RangeError)
    expect(() => exponentialAtmosphere(1, 1, 1000).densityAt(0)).toThrow(RangeError)
  })
})
