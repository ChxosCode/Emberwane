import { describe, expect, it } from 'vitest'
import { ecefToGeodetic, WGS84 } from '../../astronomy/earth'
import { DEG } from '../../astronomy/frames'
import { magnitude, subtract } from '../../astronomy/vector'
import { createArrivals, entryRegion, ENTRY_KM, type Entry } from '../arrivals'
import { geminidLightProfile, magnitudeProxy } from './calibration'
import {
  createFlight,
  intensityAt,
  positionAt,
  intensityFromMagnitude,
  magnitudeFromIntensity,
  MAX_FLIGHT_KM,
  MAX_HEIGHT_KM,
  MIN_HEIGHT_KM,
  type Flight,
} from './model'

const start = Date.UTC(2026, 11, 14, 8)
const site = { latitudeDeg: 41.8781, longitudeDeg: -87.6298, elevationM: 180 }
const arrivals = createArrivals(837294)
const entry = arrivals.between(start, start + 10_000, entryRegion(site, 150))[0]!

function synthetic(angle: number, speed = 35.6): Entry {
  return {
    ...entry,
    positionEcefKm: { x: WGS84.equatorialRadiusKm + ENTRY_KM, y: 0, z: 0 },
    velocityEcefKmS: { x: -speed * Math.sin(angle * DEG), y: speed * Math.cos(angle * DEG), z: 0 },
    entryAngleDeg: angle,
    relativeKmS: speed,
  }
}

describe('Geminid luminous geometry', () => {
  it('retains the original Chicago entry and its invisible approach', () => {
    const f = createFlight(entry)!
    expect(f.entry).toBe(entry)
    expect(entry.utcMs).toBe(start + 1812)
    expect(positionAt(f, entry.utcMs)).toEqual(entry.positionEcefKm)
    expect(f.onsetMs - entry.utcMs).toBeGreaterThan(500)
    expect(f.onsetMs - entry.utcMs).toBeLessThan(800)
    expect(f.grazing).toBe(false)
    const times = [f.onsetMs, f.peakMs, f.endMs]
    const heights = times.map((t) => ecefToGeodetic(positionAt(f, t)).elevationM / 1000)
    expect(heights[0]).toBeCloseTo(f.beginHeightKm, 3)
    expect(heights[1]).toBeCloseTo(f.peakHeightKm, 3)
    expect(heights[2]).toBeCloseTo(f.endHeightKm, 3)
    const length = magnitude(subtract(positionAt(f, f.endMs), positionAt(f, f.onsetMs)))
    expect(length).toBeCloseTo(((f.endMs - f.onsetMs) * entry.relativeKmS) / 1000, 9)
    expect(positionAt(f, f.endMs + 100000)).toEqual(positionAt(f, f.endMs))
  })

  it('preserves the pulse after seeks and across sampling rates', () => {
    const f = createFlight(entry)!
    const t = f.peakMs + 12.345
    const direct = [positionAt(f, t), intensityAt(f, t)]
    for (const fps of [24, 60, 120]) {
      for (let i = 0; i < fps; i++) intensityAt(f, entry.utcMs + (1000 * i) / fps)
      expect(createFlight(entry)).toEqual(f)
      expect([positionAt(f, t), intensityAt(f, t)]).toEqual(direct)
    }
  })

  it('allows dark skips and partial luminous grazers without forcing a peak below the path', () => {
    expect(createFlight(synthetic(1))).toBeNull()
    const base = synthetic(4)
    const target = geminidLightProfile(base)
    const tangentHeight = (target.begin + target.peak) / 2
    const angle =
      Math.acos((WGS84.equatorialRadiusKm + tangentHeight) / base.positionEcefKm.x) / DEG
    const f = createFlight(synthetic(angle))!
    expect(f.grazing).toBe(true)
    expect(f.peakHeightKm).toBeCloseTo(tangentHeight, 6)
    expect(f.peakMagnitude).toBeGreaterThan(target.magnitude)
    expect(f.endHeightKm).toBeCloseTo(f.beginHeightKm)
    expect(ecefToGeodetic(positionAt(f, f.endMs)).elevationM / 1000).toBeCloseTo(f.beginHeightKm, 3)
    expect(intensityAt(f, f.endMs)).toBe(0)
  })

  it('stays within the modeled shell and the retrieval bound across masses and incidence', () => {
    for (const massMg of [0.2, 1, 1000, 1_000_000]) {
      for (let i = 0; i < 190; i++) {
        const angle = i < 100 ? i * 0.1 : 1 + i - 100
        const f = createFlight({ ...synthetic(angle), massMg, id: 'edge-' + i })
        if (!f) continue
        expect(f.entry.utcMs).toBeLessThan(f.onsetMs)
        expect(f.onsetMs).toBeLessThan(f.peakMs)
        expect(f.peakMs).toBeLessThan(f.endMs)
        expect(f.beginHeightKm).toBeLessThanOrEqual(MAX_HEIGHT_KM)
        expect(f.endHeightKm).toBeGreaterThanOrEqual(MIN_HEIGHT_KM)
        expect(((f.endMs - f.entry.utcMs) * f.entry.relativeKmS) / 1000).toBeLessThan(MAX_FLIGHT_KM)
        // The energy guard includes even unusually long shallow flights.
        const upperBoundJ = (1210 * f.peakIntensity * (f.endMs - f.onsetMs)) / 2000
        const kineticJ = 0.5 * massMg * f.entry.relativeKmS ** 2
        expect(upperBoundJ / kineticJ).toBeLessThanOrEqual(0.05 + 1e-12)
      }
    }
  })
})

describe('photometry', () => {
  it('uses grams and km/s and retains the empirical mass and velocity scaling', () => {
    expect(magnitudeProxy(1.213, 35.6)).toBeCloseTo(4.576, 3)
    expect(magnitudeProxy(0.2, 35.6)).toBeCloseTo(6.34, 2)
    expect(magnitudeProxy(10, 35.6) - magnitudeProxy(1, 35.6)).toBeCloseTo(-2.25)
    expect(magnitudeProxy(1, 40)).toBeLessThan(magnitudeProxy(1, 30))
    expect(() => createFlight({ ...entry, massMg: 0 })).toThrow(RangeError)
  })

  it('reverses astronomical magnitudes and makes five magnitudes a factor of 100', () => {
    for (const mag of [-10, -5, 0, 1.55, 6, 15])
      expect(magnitudeFromIntensity(intensityFromMagnitude(mag))).toBeCloseTo(mag, 10)
    expect(intensityFromMagnitude(-5)).toBe(100)
    expect(magnitudeFromIntensity(0)).toBe(Infinity)
    expect(() => magnitudeFromIntensity(-1)).toThrow(RangeError)
  })

  it('is dark outside its single smooth asymmetric pulse', () => {
    const f = createFlight(entry)!
    expect(intensityAt(f, entry.utcMs)).toBe(0)
    expect(intensityAt(f, f.onsetMs)).toBe(0)
    expect(intensityAt(f, f.endMs)).toBe(0)
    expect(intensityAt(f, f.endMs + 300)).toBe(0)
    expect(intensityAt(f, f.peakMs)).toBeCloseTo(intensityFromMagnitude(f.peakMagnitude), 10)
    let lastRise = 0,
      lastFall = 0
    for (let i = 1; i <= 100; i++) {
      const rising = intensityAt(f, f.onsetMs + ((f.peakMs - f.onsetMs) * i) / 100)
      const declining = intensityAt(f, f.endMs - ((f.endMs - f.peakMs) * i) / 100)
      expect(rising).toBeGreaterThan(lastRise)
      expect(declining).toBeGreaterThan(lastFall)
      lastRise = rising
      lastFall = declining
    }
  })

  it('keeps the interior power-law brightness counts calibrated after adding scatter', () => {
    const n = 10000
    const slope = (0.7 * Math.LN10) / 2.25
    let sum = 0,
      sum2 = 0,
      factor = 0
    for (let i = 0; i < n; i++) {
      const delta =
        geminidLightProfile({ ...entry, id: 'scatter-' + i }).magnitude -
        magnitudeProxy(entry.massMg, entry.relativeKmS)
      sum += delta
      sum2 += delta ** 2
      factor += Math.exp(-slope * delta)
    }
    expect(Math.abs(factor / n - 1)).toBeLessThan(0.01)
    expect(Math.abs(Math.sqrt(sum2 / n - (sum / n) ** 2) - 0.35)).toBeLessThan(0.01)
  })
})

// Independent December 2022 archive summaries, see docs/flight-model.md.
// Condition on each group's median peak and angle to avoid assigning camera
// selection effects to the synthetic mass spectrum. No 2022 data in the model.
describe('comparison with held-out GMN trajectories', () => {
  it.each([
    [-2.48, 59.59, 97.284, 81.764, 74.011, 0.659, 850],
    [-0.77, 60.14, 95.905, 86.512, 81.67, 0.641, 520],
    [0.53, 58.61, 95.518, 89.489, 85.348, 0.587, 370],
    [2.2, 62.11, 95.716, 91.816, 87.964, 0.479, 280],
  ])(
    'recovers plausible median heights and duration for the %s magnitude group',
    (mag, angle, begin, peak, end, fraction, durationMs) => {
      const prototype = synthetic(angle)
      const massMg = 1000 * 10 ** ((11.59 - 8.75 * Math.log10(prototype.relativeKmS) - mag) / 2.25)
      const flights = Array.from({ length: 2000 }, (_, i) =>
        createFlight({ ...prototype, massMg, id: 'holdout-' + i })!,
      )
      const median = (fn: (f: Flight) => number) => flights.map(fn).sort((a, b) => a - b)[1000]!
      expect(Math.abs(median((f) => f.beginHeightKm) - begin)).toBeLessThan(2)
      expect(Math.abs(median((f) => f.peakHeightKm) - peak)).toBeLessThan(2)
      expect(Math.abs(median((f) => f.endHeightKm) - end)).toBeLessThan(2)
      expect(
        Math.abs(
          median((f) => (f.beginHeightKm - f.peakHeightKm) / (f.beginHeightKm - f.endHeightKm)) -
            fraction,
        ),
      ).toBeLessThan(0.05)
      expect(Math.abs(median((f) => f.endMs - f.onsetMs) - durationMs) / durationMs).toBeLessThan(
        0.2,
      )
    },
  )
})
