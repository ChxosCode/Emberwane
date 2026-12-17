import { describe, expect, it } from 'vitest'
import { horizontalToEnu } from '../../astronomy/frames'
import { observeAt } from '../../astronomy/observation'
import { airMass, extinctionMag, transmission } from './atmosphere'
import { defaultConditions, environment, moonlight } from './environment'

const site = { latitudeDeg: 41.8781, longitudeDeg: -87.6298, elevationM: 180 }
const chicago = (year: number) => observeAt({ epochUtcMs: Date.UTC(year, 11, 14, 8), site }, 0)
const night = chicago(2026)
const pristine = { ...defaultConditions, skyMag: 22 }
const horizon = { azimuthDeg: 0, altitudeDeg: 0 }

describe('Atmospheric loss', () => {
  it('uses geometric elevations and normalizes the zenith', () => {
    expect(airMass(90)).toBe(1)
    expect(airMass(30)).toBeCloseTo(1.992, 3)
    expect(airMass(10)).toBeCloseTo(5.541, 3)
    expect(airMass(0)).toBeCloseTo(31.735, 3)
    expect(airMass(-1)).toBe(airMass(0))
    expect(transmission(extinctionMag(90, 0.2))).toBeCloseTo(0.83176, 5)
    expect(transmission(extinctionMag(0, 0))).toBe(1)
  })

  it('transmits progressively less light at lower angles', () => {
    let previous = 1
    for (let altitude = 90; altitude >= 0; altitude -= 0.5) {
      const value = transmission(extinctionMag(altitude, 0.8))
      expect(value).toBeGreaterThan(0)
      expect(value).toBeLessThan(previous)
      previous = value
    }
  })

  it('rejects nonphysical inputs', () => {
    expect(() => extinctionMag(30, -1)).toThrow(RangeError)
    expect(() => airMass(NaN)).toThrow(RangeError)
    expect(() => transmission(-1)).toThrow(RangeError)
    expect(() => environment(night, { ...pristine, skyMag: Infinity })).toThrow(RangeError)
  })
})

describe('Sky background', () => {
  it('preserves the moonless zenith, with a brighter artificial horizon', () => {
    const clear = environment(night, pristine)
    const city = environment(night, { ...pristine, skyMag: 17 })
    expect(clear.zenith.skyMag).toBeCloseTo(22)
    expect(city.zenith.skyMag).toBeCloseTo(17)
    expect(clear.zenith.moonFraction).toBe(0)
    expect(clear.zenith.artificialFraction).toBe(0)
    expect(city.zenith.artificialFraction).toBeCloseTo(0.99, 6)
    expect(city.sample(horizon).skyMag).toBeLessThan(city.zenith.skyMag)
    expect(city.sample(horizon).limit).toBeLessThan(city.zenith.limit)
    expect(city.sample({ ...horizon, azimuthDeg: 180 })).toEqual(city.sample(horizon))
  })

  it('reproduces Krisciunas & Schaefer table 2 in nanolamberts', () => {
    const glow = moonlight({ azimuthDeg: 0, altitudeDeg: 30, phaseDeg: 60 }, 0.172)
    for (const [separation, expected] of [
      [5, 3364],
      [30, 541],
      [60, 247],
      [90, 204],
      [120, 381],
    ] as const) {
      const ray = horizontalToEnu({
        azimuthDeg: separation > 60 ? 180 : 0,
        altitudeDeg: 90 - Math.abs(60 - separation),
      })
      expect(Math.round(glow(ray) * Math.PI * 1e5)).toBe(expected)
    }
    const ray = horizontalToEnu({ azimuthDeg: 0, altitudeDeg: 90 })
    const crescent = moonlight({ azimuthDeg: 0, altitudeDeg: 30, phaseDeg: 120 }, 0.172)
    expect(Math.round(crescent(ray) * Math.PI * 1e5)).toBe(29)
  })

  it('adds lunar glare by direction while preserving disk geometry under overrides', () => {
    const sky = chicago(2024)
    const lit = environment(sky)
    const unlit = environment(sky, { ...defaultConditions, moonlight: false })
    const near = lit.sample(lit.moon)
    const away = lit.sample({ ...lit.moon, azimuthDeg: lit.moon.azimuthDeg + 90 })
    expect(lit.moon).toEqual(unlit.moon)
    expect(lit.moon.fraction).toBeGreaterThan(0.98)
    expect(lit.zenith.skyMag).toBeLessThan(unlit.zenith.skyMag)
    expect(Number.isFinite(near.limit)).toBe(true)
    expect(near.skyMag).toBeLessThan(away.skyMag)
    expect(unlit.zenith).toEqual(environment(night).zenith)
    expect(environment(sky, { ...pristine, extinction: 0 }).zenith.moonFraction).toBe(0)
  })

  it('recovers the Patat V fit and joins smoothly through daylight', () => {
    const at = (altitudeDeg: number) =>
      environment({ ...night, sun: { azimuthDeg: 0, altitudeDeg } }, pristine)
    expect(at(-5).zenith.skyMag).toBeCloseTo(11.84, 6)
    expect(at(-10).zenith.skyMag).toBeCloseTo(18.005, 6)
    expect(at(-15).zenith.skyMag).toBeCloseTo(21.32, 6)
    expect(at(-18).zenith.sunFraction).toBe(0)
    for (const h of [-18, -15, -5, 0]) {
      expect(at(h - 1e-6).zenith.skyMag).toBeCloseTo(at(h + 1e-6).zenith.skyMag, 4)
    }
    const dawn = at(-7)
    expect(dawn.sample(horizon).skyMag).toBeLessThan(
      dawn.sample({ ...horizon, azimuthDeg: 180 }).skyMag,
    )
    const noon = at(60)
    expect(noon.zenith.limit).toBeLessThan(0)
    const forced = environment(noon.sky, { ...pristine, sunlight: false })
    expect(forced.sky.sun).toEqual(noon.sky.sun)
    expect(forced.zenith).toEqual(at(-18).zenith)
  })
})

describe('Stellar limiting magnitude', () => {
  it('matches Crumey’s clear dark reference and changes with local extinction', () => {
    const clear = { ...pristine, skyMag: 21.83 }
    const base = environment(night, clear).zenith
    expect(base.limit).toBeCloseTo(6.93 - 2.5 * Math.log10(1.4), 2)
    expect(environment(night, { ...clear, extinction: 0.6 }).zenith.limit).toBeCloseTo(
      base.limit - 0.4,
    )
    expect(environment(night, { ...clear, sensitivity: 1 }).zenith.limit).toBeCloseTo(
      base.limit + 1,
    )
  })

  it('decreases monotonically through the mesopic transition', () => {
    let previous = Infinity
    for (let i = 0; i <= 200; i++) {
      const value = environment(night, { ...pristine, skyMag: 22 - i / 10 }).zenith.limit
      expect(value).toBeLessThan(previous)
      previous = value
    }
  })

  it('holds a manual stellar limit fixed across the sky and snapshots inputs', () => {
    const settings = { ...pristine, limit: 4.5, sensitivity: 2 }
    const e = environment(chicago(2024), settings)
    settings.limit = 0
    expect(e.conditions.limit).toBe(4.5)
    expect(e.zenith.limit).toBe(4.5)
    expect(e.sample(e.moon).limit).toBe(4.5)
    expect(e.sample(horizon).limit).toBe(4.5)
  })
})
