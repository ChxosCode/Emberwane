import { describe, expect, it } from 'vitest'
import { constellationAt } from '../../astronomy/constellations'
import { ephemerisAt } from '../../astronomy/ephemeris'
import { DEG, eciToEquatorial } from '../../astronomy/frames'
import { dot } from '../../astronomy/vector'
import { BLOCK_MS, createArrivals } from '../arrivals'
import { streamPlane } from '../arrivals/geometry'
import { meanStream, sampleStream, SPEED_SIGMA_LIMIT } from '../arrivals/kinematics'
import { randomStream, sampleMass } from '../arrivals/sampling'
import { perseids, perseidKinematics as motion } from './perseids'
import kinematics from '../../../docs/perseids/kinematics.json'
import report from '../../../docs/perseids/summary.json'

const arrivals = createArrivals(837294, perseids)
const longitudeAt = (utc: number) => ephemerisAt(utc).solarLongitudeJ2000Deg

describe('PER v1 seasonal motion and activity', () => {
  // Moorhead et al. Table 1, independently rotated with Astronomy Engine's
  // Rotation_ECL_EQJ. The flux maximum and the drift origin differ by 0.1°.
  it.each([
    [114.0946254239334, 14.1866598, 50.1063518, 58.9660591],
    [124, 26.1993327, 53.5398901, 58.8571],
    [140, 48.6373153, 58.0655944, 58.6811],
    [140.1, 48.7902766, 58.0880656, 58.68],
    [146, 58.0804986, 59.2492745, 58.6151],
    [151.46510985569813, 67.1005762, 60.0044434, 58.5549838],
  ])('matches J2000 direction and geocentric speed at %f°', (lon, ra, dec, speed) => {
    const stream = meanStream(motion, lon)
    const eq = eciToEquatorial(stream.radiant)
    expect(eq.raDeg).toBeCloseTo(ra, 6)
    expect(eq.decDeg).toBeCloseTo(dec, 6)
    expect(stream.geocentricKmS).toBeCloseTo(speed, 6)
  })

  it('follows the physical radiant across the Cassiopeia–Camelopardalis boundary', () => {
    const regionAt = (hour: number) =>
      constellationAt(meanStream(motion, longitudeAt(Date.UTC(2026, 7, 13, hour))).radiant).code
    expect(regionAt(2)).toBe('Cas')
    expect(regionAt(8)).toBe('Cam')
  })

  it('uses the calibrated mass thresholds, including sub-0.2 mg arrivals', () => {
    for (const row of report.mass)
      expect(arrivals.flux(140, row.thresholdMg)).toBeCloseTo(row.primary, 12)
    expect(arrivals.flux(140, 1e6)).toBe(0)
    expect(arrivals.flux(140)).toBe(0.0305)
  })

  it('reproduces the offline sensitivity bounds over the full season', () => {
    expect(motion.referenceLongitudeDeg).toBe(kinematics.referenceLongitudeDeg)
    expect(motion.speedSigmaKmS).toBe(kinematics.adoptedSigmaKmS)
    expect(SPEED_SIGMA_LIMIT).toBe(kinematics.sigmaLimit)
    const speeds = perseids.populations[0].activity.profile.nodes.map(
      ([longitude]) => meanStream(motion, longitude).geocentricKmS,
    )
    for (const { sigmaKmS, seasonalMinKmS, seasonalMaxKmS } of kinematics.sensitivity) {
      const margin = SPEED_SIGMA_LIMIT * sigmaKmS
      expect(Math.min(...speeds) - margin).toBeCloseTo(seasonalMinKmS, 6)
      expect(Math.max(...speeds) + margin).toBeCloseTo(seasonalMaxKmS, 6)
    }
  })

  it('has no arrivals beyond the season and preserves both boundary blocks', () => {
    const start = Date.UTC(2026, 6, 17)
    const end = Date.UTC(2026, 7, 25)
    for (const t of [start - BLOCK_MS, end, Date.UTC(2026, 11, 14)]) {
      expect(arrivals.expectedCount(t, t + BLOCK_MS, 1000)).toBe(0)
      expect(arrivals.between(t, t + BLOCK_MS)).toEqual([])
    }
    // In 2025 both ends fall inside ten-second blocks. The first block
    // evaluates motion before the season, with only its ending flux positive.
    const first = Date.UTC(2025, 6, 16, 17, 52, 30)
    const last = Date.UTC(2025, 7, 24, 17, 50, 0)
    for (const t of [first, last]) {
      const from = longitudeAt(t)
      const to = longitudeAt(t + BLOCK_MS)
      expect(arrivals.flux(from) === 0).toBe(t === first)
      expect(arrivals.flux(to) === 0).toBe(t === last)
      const v = meanStream(motion, from).geocentricKmS
      expect(v - SPEED_SIGMA_LIMIT * motion.speedSigmaKmS).toBeGreaterThan(55.35)
      expect(v + SPEED_SIGMA_LIMIT * motion.speedSigmaKmS).toBeLessThan(62.17)
      const expected =
        ((arrivals.flux(from) + arrivals.flux(to)) / 2) * 1000 * (BLOCK_MS / 3_600_000)
      expect(arrivals.expectedCount(t, t + BLOCK_MS, 1000)).toBeCloseTo(expected, 16)
    }
  })
})

describe('PER v1 incoming population before geographic selection', () => {
  const mean = meanStream(motion, 140.1)

  it('samples the spherical mixture with uniform bearings and bounded speed scatter', () => {
    const n = 100_000
    const angles = randomStream('PER', 'radiant')
    const speeds = randomStream('PER', 'velocity')
    const { u, v } = streamPlane(mean.radiant, motion.maxOffsetDeg)
    const bearings = new Uint32Array(8)
    const offsets = new Float64Array(n)
    let sum = 0,
      squares = 0,
      largest = 0,
      central = 0
    for (let i = 0; i < n; i++) {
      const { radiant, geocentricKmS } = sampleStream(motion, mean, angles, speeds)
      offsets[i] = Math.acos(dot(mean.radiant, radiant)) / DEG
      const bearing = Math.atan2(dot(radiant, v), dot(radiant, u))
      const sector = Math.floor((bearing / (2 * Math.PI) + 1) * 8) % 8
      bearings[sector]!++
      const delta = geocentricKmS - mean.geocentricKmS
      sum += delta
      squares += delta ** 2
      largest = Math.max(largest, Math.abs(delta))
      if (Math.abs(delta) <= 0.8) central++
    }
    offsets.sort()
    // Quantiles of the independently integrated, 8°-bounded 61/39 mixture.
    // Widen tolerances in the sparsely sampled tail.
    expect(Math.abs(offsets[50_000]! - 1.139)).toBeLessThan(0.02)
    expect(Math.abs(offsets[75_000]! - 1.746)).toBeLessThan(0.03)
    expect(Math.abs(offsets[90_000]! - 2.548)).toBeLessThan(0.04)
    expect(Math.abs(offsets[95_000]! - 3.104)).toBeLessThan(0.05)
    expect(Math.abs(offsets[99_000]! - 4.141)).toBeLessThan(0.09)
    expect(offsets[n - 1]).toBeLessThanOrEqual(8)
    for (const count of bearings) expect(Math.abs(count / n - 1 / 8)).toBeLessThan(0.005)
    expect(Math.abs(sum / n)).toBeLessThan(0.013)
    expect(Math.abs(Math.sqrt(squares / n - (sum / n) ** 2) - 0.8)).toBeLessThan(0.01)
    expect(Math.abs(central / n - 0.6827)).toBeLessThan(0.008)
    expect(largest).toBeLessThanOrEqual(3.2)
  })

  it('preserves the mass law and keeps speed and direction draws independent', () => {
    const draw = (direction: number, speed: number) =>
      sampleStream(motion, mean, randomStream(direction), randomStream(speed))
    expect(draw(1, 2).radiant).toEqual(draw(1, 3).radiant)
    expect(draw(1, 2).geocentricKmS).toBe(draw(3, 2).geocentricKmS)

    const mass = randomStream('PER', 'mass')
    const samples = Float64Array.from({ length: 100_000 }, () =>
      sampleMass(perseids.populations[0].mass, mass),
    )
    expect(samples.every((mg) => mg >= 0.022 && mg <= 1e6)).toBe(true)
    for (const threshold of [0.05, 0.2, 1, 10]) {
      const p = arrivals.flux(140, threshold) / arrivals.flux(140)
      const above = samples.filter((mg) => mg >= threshold).length
      expect(Math.abs(above - p * samples.length)).toBeLessThan(
        5 * Math.sqrt(samples.length * p * (1 - p)),
      )
    }
  })
})
