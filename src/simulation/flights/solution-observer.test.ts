import { describe, expect, it } from 'vitest'
import { WGS84 } from '../../astronomy/earth'
import { DEG } from '../../astronomy/frames'
import { magnitude, subtract } from '../../astronomy/vector'
import { createArrivals, entryRegion } from '../arrivals'
import { empiricalSolution, numericalSolution, solveTrace, type FlightSolution } from '../solutions'
import { extinctionMag, transmission } from '../visibility/atmosphere'
import { defaultConditions } from '../visibility/environment'
import { assessFlight, assessSolution, environmentAtPeak } from '../visibility/sightings'
import { integrateFrame, LIGHT_HISTORY_MS, SHUTTER_MS } from './exposure'
import { createFlight, type Flight } from './model'
import { flightObserver } from './observer'

const site = { latitudeDeg: 41.8781, longitudeDeg: -87.6298, elevationM: 180 }
const start = Date.UTC(2026, 11, 14, 8, 1, 26, 533)
const entry = createArrivals(837294).between(start, start + 1, entryRegion(site, 150))[0]!
const original = createFlight(entry)!
const empirical = empiricalSolution(entry)!
const classical = numericalSolution(solveTrace(entry, 'classical'))
const thermal = numericalSolution(solveTrace(entry, 'thermal'))
const observer = flightObserver(site)

function exposure(utcMs: number, selected: FlightSolution | null, flights: Flight[] = []) {
  const samples: number[][] = []
  integrateFrame(
    { utcMs, selected, flights, observer },
    ({ x, y, z }, head, wake, source) => {
      samples.push([x, y, z, head, wake, source])
    },
    0.2,
  )
  return samples
}

describe('Selected-flight exposure', () => {
  it('replaces exactly one ID across its head and wake and preserves unrelated light', () => {
    const other = { ...original, entry: { ...entry, id: 'another' } }
    const dark = numericalSolution(
      solveTrace(entry, 'experiment', {
        massMg: 100,
        speedKmS: 35.6,
        densityKgM3: 2000,
        heatMJkg: 6,
        efficiencyPercent: 0,
      }),
    )
    const env = environmentAtPeak(dark, site, defaultConditions)
    expect(assessSolution(dark, observer, env)).toMatchObject({
      receivedMag: Infinity,
      probability: 0,
      seen: false,
    })
    for (const at of [original.peakMs, original.endMs + SHUTTER_MS + 10]) {
      const baseline = exposure(at, null, [original])
      expect(baseline.length).toBeGreaterThan(0)
      expect(exposure(at, empirical, [original])).toEqual(baseline)
      expect(exposure(at, dark, [original])).toEqual([])
      expect(exposure(at, dark, [other, original])).toEqual(baseline)
      const alternate = exposure(at, thermal)
      expect(alternate).not.toEqual(baseline)
      expect(exposure(at, thermal, [original, original, other])).toEqual([
        ...alternate,
        ...baseline,
      ])
    }
  })
  it('persists outside the empirical query and samples the history at each position', () => {
    const at = classical.peakMs
    expect(at).toBeGreaterThan(original.endMs + LIGHT_HISTORY_MS)
    expect(exposure(at, null, [original])).toEqual([])
    const light = exposure(at, classical)
    expect(light).toHaveLength(LIGHT_HISTORY_MS)
    for (const i of [0, 53, 179]) {
      const t = at - i - 0.5
      const measurement = observer.measureSolution(classical, t)!
      const { enu } = observer.direction(measurement.position)
      expect(light[i]!.slice(0, 3)).toEqual([enu.x, enu.y, enu.z])
      expect(light[i]![5]).toBeCloseTo(
        measurement.received * transmission(extinctionMag(measurement.altitudeDeg, 0.2)),
        12,
      )
    }
    exposure(thermal.endMs + 50, thermal, [original])
    expect(exposure(at, classical)).toEqual(light)
  })
  it('ends the physical head while preserving a bounded decaying wake', () => {
    const t = thermal.endMs + SHUTTER_MS + 5
    expect(observer.measureSolution(thermal, t)).toBeNull()
    const tail = exposure(t, thermal)
    expect(tail.length).toBeGreaterThan(0)
    expect(tail.every((row) => row[3] === 0 && row[4]! > 0)).toBe(true)
    expect(exposure(thermal.endMs + LIGHT_HISTORY_MS, thermal)).toEqual([])
    expect(exposure(entry.utcMs, thermal)).toEqual([])
  })
})

describe('Projection and observer assessment', () => {
  it('preserves the empirical timeline and returns no phantom position', () => {
    const at = original.peakMs
    expect(observer.measureSolution(empirical, at)).toEqual(observer.measure(original, at))
    expect(observer.measureSolution(thermal, entry.utcMs - 1)).toBeNull()
    const env = environmentAtPeak(empirical, site, defaultConditions)
    const headline = assessFlight(original, observer, env)
    const selected = assessSolution(empirical, observer, env)
    expect(selected.receivedMs).toBe(headline.receivedMs)
    expect(selected.seen).toBe(headline.seen)
    expect(selected.probability).toBeCloseTo(headline.probability, 10)
  })
  it('uses instantaneous velocity for angular motion after strong deceleration', () => {
    const at = classical.endMs - 50
    const sample = classical.sample(at)!
    expect(sample.speedKmS).toBeLessThan(0.2 * entry.relativeKmS)
    const current = observer.measureSample(sample, at)
    const unit = (t: number) => {
      const { enu } = observer.direction(classical.sampleMotion(t)!.position)
      const range = magnitude(enu)
      return { x: enu.x / range, y: enu.y / range, z: enu.z / range }
    }
    const finiteDifference = magnitude(subtract(unit(at + 1), unit(at - 1))) / 0.002 / DEG
    expect(Math.abs(current.angularDegS / finiteDifference - 1)).toBeLessThan(0.0001)
  })
  it('accounts for transmission and the actual decelerating path under a terrain mask', () => {
    const env = environmentAtPeak(thermal, site, defaultConditions)
    const edge = thermal.peakMs - 30
    const terrain = observer.measureSolution(thermal, edge)!.altitudeDeg
    const clipped = assessSolution(thermal, observer, env, (d) => d.altitudeDeg < terrain)
    expect(clipped.receivedMs).toBeLessThanOrEqual(edge)
    expect(clipped.receivedMs).toBeGreaterThan(edge - 0.5)
    const instant = observer.measureSolution(thermal, clipped.receivedMs)!
    expect(clipped.receivedMag).toBeCloseTo(
      instant.apparentMag + extinctionMag(instant.altitudeDeg, defaultConditions.extinction),
      10,
    )
    const opposite = flightObserver({ latitudeDeg: -42, longitudeDeg: 91, elevationM: 0 })
    expect(observer.measureSolution(thermal, thermal.peakMs)!.received).toBeGreaterThan(0)
    expect(opposite.measureSolution(thermal, thermal.peakMs)!.occluded).toBe(true)
    const hidden = assessSolution(thermal, opposite, env)
    expect(hidden).toMatchObject({ probability: 0, receivedMag: Infinity, inField: false })
    let count = 0
    integrateFrame(
      { observer: opposite, flights: [], selected: thermal, utcMs: thermal.peakMs },
      () => count++,
    )
    expect(count).toBe(0)
  })
  it('finds a horizon crossing in distance even when elapsed time is nonlinear', () => {
    const site = { latitudeDeg: 0, longitudeDeg: 0, elevationM: 0 }
    const origin = flightObserver(site)
    const duration = 120000
    let calls = 0
    // Slowing vertical segment above the local east horizon. Its up
    // component vanishes at 1−√0.5 of the duration, well before half time.
    const slow: FlightSolution = {
      ...classical,
      peakMs: start + duration,
      endMs: start + duration,
      light: { ...classical.light, halfMaximum: null },
      sampleMotion(t) {
        calls++
        const f = (t - start) / duration
        if (f < 0 || f > 1) return null
        return {
          position: { x: WGS84.equatorialRadiusKm + 100 * (1 - f) ** 2 - 50, y: 100, z: 0 },
          velocity: { x: (-200 * (1 - f)) / (duration / 1000), y: 0, z: 0 },
          intensity: f,
        }
      },
    }
    const env = environmentAtPeak(slow, site, { ...defaultConditions, extinction: 0 })
    const best = assessSolution(slow, origin, env)
    const when = start + (1 - Math.sqrt(0.5)) * duration
    expect(best.receivedMs).toBeLessThanOrEqual(when)
    expect(best.receivedMs).toBeGreaterThan(when - 0.1)
    expect(calls).toBeLessThan(1200)
  })
})
