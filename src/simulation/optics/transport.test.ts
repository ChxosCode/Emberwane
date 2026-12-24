import { describe, expect, it } from 'vitest'
import { airProfile, flashForAir, normalAir, tauPerMag } from './profile'
import { compose, direct, groundLight, pathColumns, probe } from './transport'
import { defaultFlash } from '../illumination/types'
import { transmission } from '../visibility/atmosphere'

describe('local vertical extinction', () => {
  it.each([0, 0.05, 0.12, 0.2, 0.45, 0.8])('conserves the %.2f mag input at each site', (k) => {
    for (const height of [-500, 0, 180, 2300, 10000]) {
      const air = airProfile(k, height)
      expect(air.molecularDepth + air.aerosolDepth + air.ozoneDepth).toBeCloseTo(tauPerMag * k, 12)
      expect(Math.min(air.molecularDepth, air.aerosolDepth, air.ozoneDepth)).toBeGreaterThanOrEqual(
        0,
      )
      expect(direct(air, 0, 1)[1]).toBeCloseTo(transmission(k), 3)
      expect(air.extinction).toBe(k)
    }
  })
  it('keeps the same nominal effective flash mixture and independent overrides', () => {
    expect(flashForAir(defaultFlash, airProfile(0.2, 180))).toBe(defaultFlash)
    const haze = airProfile(0.45, 180)
    expect(flashForAir(defaultFlash, haze).aerosolShare).toBeGreaterThan(0.7)
    const local = { ...defaultFlash, localAir: true, aerosolShare: 0.3 }
    expect(flashForAir(local, haze)).toBe(local)
    expect(flashForAir(defaultFlash, null)).toBe(defaultFlash)
  })
  it('bounds profile inputs independently of display quality', () => {
    for (const change of [
      { directionality: 1 },
      { molecules: -1 },
      { ozone: NaN },
      { aerosolHeight: 0 },
      { albedo: 1.01 },
      { ground: Infinity },
    ]) {
      expect(() => airProfile(0.2, 0, { ...normalAir, ...change })).toThrow()
    }
    const air = airProfile(0.2, 0, { ...normalAir, ozone: 0, aerosols: 0 })
    expect(air.extinction).toBeLessThan(0.2)
    expect(air.ozoneDepth + air.aerosolDepth).toBe(0)
  })
})
describe('spherical optical segments', () => {
  const air = airProfile(0.2, 180)
  it('clips the source leg at the emitter or solid Earth, including a tangent', () => {
    expect(direct(air, 0, 0.3, 0)).toEqual([1, 1, 1])
    expect(direct(air, 0, -1)).toEqual([0, 0, 0])
    expect(direct(air, 1, -1, 0.5)[1]).toBeGreaterThan(0.9)
    expect(direct(air, 1, -1, 2)).toEqual([0, 0, 0])
    expect(direct(air, 110, 1)).toEqual([1, 1, 1])
    expect(direct(air, 110, -1, 20)[1]).toBeGreaterThan(0.99)
    expect(direct(air, 0, 0)[0]).toBeGreaterThan(0)
    expect(direct(air, 0, 0)[2]).toBeLessThan(direct(air, 0, 0.1)[2])
    expect(direct(air, 1.6, -0.034)).toEqual([0, 0, 0])
    expect(direct(air, 8, -0.034)[0]).toBeGreaterThan(0)
    expect(() => pathColumns(6371, 1, 1.1)).toThrow()
  })
  it('checks direct quadrature against a finer path even near the horizon', () => {
    for (const mu of [0, 0.01, 0.1, 0.8, 1]) {
      const coarse = pathColumns(6371, 0, mu, Infinity, 64)
      const fine = pathColumns(6371, 0, mu, Infinity, 2048)
      for (let i = 0; i < 3; i++) expect(Math.abs(coarse[i]! / fine[i]! - 1)).toBeLessThan(0.01)
    }
  })
  it('adds foreground light only once and composes transmission to a finite source', () => {
    const a = direct(air, 0, 1, 2),
      b = direct(air, 2, 1, 8)
    const both = compose(
      { transmission: a, added: [1, 2, 3] },
      { transmission: b, added: [5, 4, 3] },
    )
    const whole = direct(air, 0, 1, 10)
    for (let i = 0; i < 3; i++) expect(both.transmission[i]).toBeCloseTo(whole[i]!, 4)
    expect(both.added[0]).toBe(1 + a[0] * 5)
    expect(compose({ transmission: [0, 0, 0], added: a }, both)).toEqual({
      transmission: [0, 0, 0],
      added: a,
    })
  })
  it('separates incident, diffuse and transmitted light in the reference probe', () => {
    const day = groundLight(air, 0.7, 4)
    expect(day.direct[0]).toBeGreaterThan(day.direct[2])
    expect(day.diffuse[2]).toBeGreaterThan(day.diffuse[0])
    expect(probe(air, 0.1, 0.6, 0, 1).added[0]).toBeLessThan(probe(air, 0.1, 0.6, 0).added[0])
    expect(probe(airProfile(0, 0), 0.1, 0.6, 0)).toEqual({
      added: [0, 0, 0],
      transmission: [1, 1, 1],
    })
    expect(groundLight(air, -0.1, 4).direct).toEqual([0, 0, 0])
  })
})
