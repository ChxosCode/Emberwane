import { describe, expect, it } from 'vitest'
import { ecefToGeodetic, WGS84 } from '../../astronomy/earth'
import { DEG } from '../../astronomy/frames'
import { createArrivals, entryRegion, ENTRY_KM } from '../arrivals'
import { prepareShower, showerRegistry, type EmpiricalCalibration } from '../showers'
import { perseidDefinition as per } from '../showers/perseidDefinition'
import { perseids } from '../showers/perseids'
import { empiricalSolution } from '../solutions'
import { lightProfile, magnitudeProxy } from './calibration'
import { createFlight, intensityAt, positionAt } from './model'
import { createNumericalSky } from './numericalSky'
import { perseidCalibration as fit } from './perseidCalibration'

const seed = 837294
const start = Date.UTC(2026, 7, 13, 8)
const site = { latitudeDeg: 41.8781, longitudeDeg: -87.6298, elevationM: 180 }
const local = entryRegion(site, 150)
const arrivals = createArrivals(seed, perseids)
const opening = arrivals.between(start, start + 60_000, local)
const first = opening[0]!

describe('PER v1 empirical model', () => {
  it('adds an internal calibration without changing the original entries or enabling numerical skies', () => {
    expect(showerRegistry.get('PER', 1).calibrationVersion).toBe(2)
    expect(per.calibrationVersion).toBe(1)
    const clone = prepareShower(structuredClone(per))
    expect(clone.defaults).toMatchObject({
      model: 'empirical',
      minimumMg: 0.022,
      emission: 'neutral',
    })
    expect(clone.models).toEqual({ empirical: fit, classical: null, thermal: null })
    expect(createArrivals(seed, clone).between(start, start + 60_000, local)).toEqual(opening)
    expect(createFlight(first, clone)).toEqual(createFlight(first, per))
    expect(() => createFlight(first)).toThrow(/another shower/)
    for (const model of ['classical', 'thermal'] as const)
      expect(() =>
        createNumericalSky(site, seed, model, undefined, 'population', 0, 'population', clone),
      ).toThrow(/unsupported for Perseids/)
  })

  it('preserves the PER power-law counts in the interior after adding peak scatter', () => {
    expect(magnitudeProxy(0.022, 60, fit)).toBeCloseTo(6.51073, 5)
    expect(magnitudeProxy(1000, 60, fit)).toBeCloseTo(-3.96882, 5)
    const base = { ...first, massMg: 10 }
    const reference = magnitudeProxy(base.massMg, first.relativeKmS, fit)
    const slope = (0.8 * Math.LN10) / 2.25
    const n = 20_000
    let sum = 0,
      squares = 0,
      scale = 0
    for (let i = 0; i < n; i++) {
      const entry = { ...base, id: 'PER-scatter-' + i }
      const residual = lightProfile(entry, fit, 1.8).magnitude - reference
      sum += residual
      squares += residual ** 2
      scale += Math.exp(-slope * residual)
    }
    expect(Math.abs(scale / n - 1)).toBeLessThan(0.01)
    expect(Math.abs(Math.sqrt(squares / n - (sum / n) ** 2) - fit.magnitudeSigma)).toBeLessThan(
      0.01,
    )
  })

  it('limits only the slant correction below 15° and approaches the onset ceiling smoothly', () => {
    const profile = (begin: number, angle = 50) => {
      const controlled: EmpiricalCalibration = {
        ...fit,
        anchors: [
          [-6, begin, 90, 0.6, 0],
          [6.5, begin, 90, 0.6, 0],
        ],
        anchorScatter: [
          [0, 0, 0],
          [0, 0, 0],
        ],
        beginSigmaKm: 0,
        peakSigma: 0,
      }
      return lightProfile({ ...first, entryAngleDeg: angle }, controlled, 1.8)
    }
    expect(profile(109, 1)).toEqual(profile(109, 15))
    const slant = Math.log(Math.sin(50 * DEG) / Math.sin(15 * DEG))
    expect(profile(109, 15).begin).toBeCloseTo(109 + fit.beginSlopeKm * slant, 10)
    expect(profile(109, 15).end).toBeCloseTo(90 + fit.endSlopeKm * slant, 10)
    const join = 118.99
    expect(profile(join).begin).toBeCloseTo(join, 10)
    expect(profile(join + 1).begin).toBeCloseTo(119.99 - Math.exp(-1), 10)
    expect(profile(join, 15).begin).toBeLessThan(profile(join + 1, 15).begin)
    expect(profile(join + 1, 15).begin).toBeLessThan(119.99)
  })

  it('keeps grazing and steep pulses inside the geometry and energy bounds', () => {
    const origin = { x: WGS84.equatorialRadiusKm + ENTRY_KM, y: 0, z: 0 }
    let limited = 0
    for (const massMg of [0.022, 1, 100, 1000, 1e6]) {
      for (const speed of [56, 63.5]) {
        for (const angle of [0.1, 1, 2, 3, 4, 5, 6, 7, 8, 10, 15, 30, 60, 90]) {
          const ray = {
            ...first,
            id: ['PER', massMg, speed, angle].join('/'),
            massMg,
            positionEcefKm: origin,
            velocityEcefKmS: {
              x: -speed * Math.sin(angle * DEG),
              y: speed * Math.cos(angle * DEG),
              z: 0,
            },
            entryAngleDeg: angle,
            relativeKmS: speed,
          }
          const f = createFlight(ray, per)
          if (!f) {
            expect(angle).toBeLessThan(6)
            continue
          }
          expect(f.onsetMs).toBeGreaterThan(ray.utcMs)
          expect(f.peakMs).toBeGreaterThan(f.onsetMs)
          expect(f.endMs).toBeGreaterThan(f.peakMs)
          expect(f.beginHeightKm).toBeLessThanOrEqual(119.99)
          expect(f.peakHeightKm).toBeLessThan(f.beginHeightKm)
          expect(f.endHeightKm).toBeGreaterThanOrEqual(60)
          expect(((f.endMs - ray.utcMs) * speed) / 1000).toBeLessThan(1800)
          const upperJ = (1210 * f.peakIntensity * (f.endMs - f.onsetMs)) / 2000
          const fraction = upperJ / (0.5 * massMg * speed ** 2)
          expect(fraction).toBeGreaterThan(0)
          expect(fraction).toBeLessThanOrEqual(0.05 + 1e-12)
          if (Math.abs(fraction - 0.05) < 1e-12) limited++
        }
      }
    }
    expect(limited).toBeGreaterThan(0)
  })
})

describe('PER v1 seeded flight replay', () => {
  function crossing(ms: number, suffix: string) {
    const entry = arrivals
      .between(start + ms, start + ms + 1)
      .find((e) => e.id === 'PER.1.v1.837294.stream.' + suffix)
    expect(entry).toBeDefined()
    return entry!
  }

  it('keeps an inbound crossing that never reaches onset dark', () => {
    const entry = crossing(-4855, '2ydbjz.51.40.0')
    expect(createFlight(entry, per)).toBeNull()
    expect(empiricalSolution(entry, per)).toBeNull()
  })

  // UTC crossing offset, ID suffix, onset/peak/end ms since crossing, peak mag.
  it.each([
    ['faint', 2184, '2ydbk0.-41.0.0', 288.588, 327.061, 464.139, 5.500649],
    ['ordinary', -8, '2ydbjz.-37.15.0', 169.308, 347.259, 469.958, -0.51209],
    ['bright', -1074, '2ydbjz.-41.-34.4', 0.599, 1029.588, 1232.889, -6.266592],
    ['grazing', -6062, '2ydbjz.63.-15.0', 2670.31, 5247.244, 7824.177, 7.02261],
  ] as const)(
    'replays the %s pulse through the empirical solution',
    (label, ms, suffix, onset, peak, end, mag) => {
      const entry = crossing(ms, suffix)
      const f = createFlight(entry, per)!
      const solution = empiricalSolution(entry, per)!
      expect(f.grazing).toBe(label === 'grazing')
      if (f.grazing) {
        expect(f.endHeightKm).toBe(f.beginHeightKm)
        expect(f.peakHeightKm).toBeGreaterThan(lightProfile(entry, fit, 1.8).peak)
      }
      expect(f.onsetMs - entry.utcMs).toBeCloseTo(onset, 2)
      expect(f.peakMs - entry.utcMs).toBeCloseTo(peak, 2)
      expect(f.endMs - entry.utcMs).toBeCloseTo(end, 2)
      expect(f.peakMagnitude).toBeCloseTo(mag, 5)
      expect(solution.light.peak?.absoluteMag).toBe(f.peakMagnitude)
      expect(solution.light.intervals).toHaveLength(mag > 6.5 ? 0 : 1)
      expect(solution.light.opticalJ).toBeGreaterThan(0)
      expect(solution.light.opticalJ).toBeLessThanOrEqual(
        0.05 * 0.5 * entry.massMg * entry.relativeKmS ** 2,
      )
      const height = (t: number) => ecefToGeodetic(positionAt(f, t)).elevationM / 1000
      expect(height(f.onsetMs)).toBeCloseTo(f.beginHeightKm, 3)
      expect(height(f.peakMs)).toBeCloseTo(f.peakHeightKm, 3)
      expect(height(f.endMs)).toBeCloseTo(f.endHeightKm, 3)
      expect(intensityAt(f, entry.utcMs)).toBe(0)
      expect(intensityAt(f, f.onsetMs)).toBe(0)
      expect(intensityAt(f, f.peakMs)).toBe(f.peakIntensity)
      expect(intensityAt(f, f.endMs)).toBe(0)
      expect(intensityAt(f, f.endMs + 1)).toBe(0)
      for (const edge of [f.onsetMs, f.endMs]) {
        const nearPeak = f.peakMs + (edge - f.peakMs) * 0.0001
        expect(intensityAt(f, nearPeak) / f.peakIntensity).toBeCloseTo(1, 6)
        expect(intensityAt(f, (edge + f.peakMs) / 2)).toBeLessThan(f.peakIntensity)
      }
      for (const t of [
        f.endMs,
        f.peakMs,
        (f.peakMs + f.onsetMs) / 2,
        entry.utcMs,
        (f.endMs + f.peakMs) / 2,
      ]) {
        const sample = solution.sample(t)!
        expect(sample.position).toEqual(positionAt(f, t))
        expect(sample.intensity).toBe(intensityAt(f, t))
      }
    },
  )
})
