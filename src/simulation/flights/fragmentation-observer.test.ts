import { describe, expect, it } from 'vitest'
import { enuToEcef } from '../../astronomy/earth'
import { horizontalToEnu } from '../../astronomy/frames'
import { createArrivals, entryRegion } from '../arrivals'
import { breakupDefaults } from '../fragmentation/settings'
import type { FlightBranch, FlightSystem } from '../fragmentation/types'
import { scale } from '../physics/path'
import {
  motionSolution,
  numericalSolution,
  previousUtc,
  solveMotion,
  solveTrace,
  type MotionSolution,
} from '../solutions'
import { extinctionMag, transmission } from '../visibility/atmosphere'
import { defaultConditions } from '../visibility/environment'
import { perceptionProbability } from '../visibility/perception'
import { assessSolution, environmentAtPeak } from '../visibility/sightings'
import { exposureCapacity, integrateFrame, type FlightExposure } from './exposure'
import { magnitudeFromIntensity } from './model'
import { flightObserver, geometricIntensity, receivedMagnitude, sampleMagnitude } from './observer'

const site = { latitudeDeg: 41.8781, longitudeDeg: -87.6298, elevationM: 180 }
const epoch = Date.UTC(2026, 11, 14, 8, 1, 26, 533)
const entry = createArrivals(837294).between(epoch, epoch + 1, entryRegion(site, 150))[0]!
const observer = flightObserver(site)
const reference = motionSolution(solveMotion(entry, 'thermal'))
const manual = { ...defaultConditions, extinction: 0, limit: 3 }
const sky = environmentAtPeak(reference, site, manual)
const peak = epoch + 100
const budget = {
  initialKg: 1,
  residualKg: 0,
  vaporizedKg: 1,
  initialJ: 100,
  residualJ: 0,
  opticalJ: 0.7,
  thermalResidualJ: 0,
}

// Synthetic sources isolate angular resolution, occultation and photometry.
// Motion on the sky is fixed. Intensities already represent whole groups.
function source(
  id: string,
  intensity: number,
  altitudeDeg = 50,
  range = 100,
  azimuthDeg = 0,
): FlightBranch {
  const position = enuToEcef(scale(horizontalToEnu({ altitudeDeg, azimuthDeg }), range), site)
  return {
    id,
    kind: 'grain',
    parentId: 'root',
    multiplicity: 300,
    densityKgM3: 3000,
    startMs: epoch,
    endMs: epoch + 200,
    peakMs: peak,
    termination: 'mass-limit',
    sampleMotion(t) {
      if (t < this.startMs || t > this.endMs || (t === this.endMs && this.termination === 'split'))
        return null
      return { position, velocity: entry.velocityEcefKmS, intensity }
    },
  }
}
function system(...branches: FlightBranch[]): MotionSolution {
  const system: FlightSystem = { settings: breakupDefaults('dust'), branches, budget, events: [] }
  const anchor = source('hidden', 0, -30)
  return {
    ...reference,
    system,
    onsetMs: epoch,
    endMs: epoch + 200,
    peakMs: peak,
    light: { ...reference.light, halfMaximum: null },
    sampleMotion: (t) => anchor.sampleMotion(t),
  }
}
function render(input: FlightExposure) {
  let light = 0,
    n = 0
  integrateFrame(input, (_, h, w) => {
    light += h + w
    n++
  })
  expect(n).toBeLessThanOrEqual(exposureCapacity(input))
  return { light, n }
}

describe('Branch-local light, root-level visibility', () => {
  it('applies each range, Earth, transmission and terrain mask before summing', () => {
    const flight = system(source('a', 1), source('b', 4, 20, 200), source('under', 8, -20))
    expect(geometricIntensity(observer, flight, peak)).toBeCloseTo(2, 12)
    const combined = transmission(extinctionMag(50, 0.2)) + transmission(extinctionMag(20, 0.2))
    expect(receivedMagnitude(observer, flight, peak, 0.2)).toBeCloseTo(
      magnitudeFromIntensity(combined),
      12,
    )
    expect(receivedMagnitude(observer, flight, peak, 0.2, (d) => d.altitudeDeg < 30)).toBeCloseTo(
      extinctionMag(50, 0.2),
      12,
    )
    expect(receivedMagnitude(observer, flight, peak, 0.2, () => true)).toBe(Infinity)
    expect(assessSolution(flight, observer, sky, () => true)).toMatchObject({
      receivedMag: Infinity,
      seen: false,
      probability: 0,
    })
    expect(
      assessSolution(flight, observer, sky, (d) => d.altitudeDeg < 30).receivedMag,
    ).toBeCloseTo(0, 12)
  })
  it('resolves separated components for detection and preserves one draw for coincident groups', () => {
    const merged = assessSolution(system(source('pair', 2)), observer, sky)
    const explicit = assessSolution(system(source('one', 1), source('two', 1)), observer, sky)
    expect(merged).toEqual(explicit)
    const near = assessSolution(system(source('one', 1), source('two', 1, 50.08)), observer, sky)
    const apart = assessSolution(system(source('one', 1), source('two', 1, 50.2)), observer, sky)
    expect(near.probability).toBeCloseTo(merged.probability, 12)
    expect(apart.receivedMag).toBeCloseTo(merged.receivedMag, 12)
    expect(apart.probability).toBeCloseTo(perceptionProbability(3), 12)
    expect(merged.probability).toBeGreaterThan(apart.probability)
  })
  it('excludes a bright sibling just outside the reference field even inside the same aperture', () => {
    const flight = system(source('in', 1, 77.52, 100, 180), source('out', 8, 77.48, 100, 180))
    const report = assessSolution(flight, observer, sky)
    expect(report.inField).toBe(true)
    expect(report.probability).toBeCloseTo(perceptionProbability(3 - magnitudeFromIntensity(9)), 12)
    expect(report.referenceProbability).toBeCloseTo(perceptionProbability(3), 12)
  })
  it('captures a daughter’s sub-millisecond luminous interval between regular samples', () => {
    const when = epoch + 157.024
    const flash = { ...source('short', 4), startMs: when, peakMs: when, endMs: when + 0.16 }
    const flight = system(source('faint', 0.1), flash)
    const report = assessSolution(flight, observer, sky)
    expect(report.receivedMs).toBe(when)
    expect(report.receivedMag).toBeCloseTo(magnitudeFromIntensity(4.1), 12)
  })
  it('preserves the pre-break history and splits a fractional shutter slice exactly once', () => {
    const t = epoch + 107.25
    const parent = { ...source('head', 1), endMs: t, termination: 'split' as const }
    const fragments = [0.2, 0.3, 0.5].map((p, i) => ({ ...source('f' + i, p), startMs: t }))
    const event = system(parent, ...fragments)
    const intact = system(source('head', 1))
    for (const utcMs of [t - 1, t, t + 0.5, previousUtc(t + 1), t + 23.3, t + 70, t + 195]) {
      const one = render({ utcMs, observer, flights: [intact] })
      const split = render({ utcMs, observer, flights: [event] })
      expect(split.light).toBeCloseTo(one.light, 12)
      if (utcMs === t + 70) expect(split.n).toBeGreaterThan(181)
    }
  })
  it('preserves the intact exposure and report for an unreachable trigger', () => {
    const settings = { ...breakupDefaults('split'), trigger: 'time' as const, threshold: 200 }
    const noop = motionSolution(solveMotion(entry, 'thermal', 'reference', 0, settings))
    const env = environmentAtPeak(reference, site, defaultConditions)
    expect(assessSolution(noop, observer, env)).toEqual(assessSolution(reference, observer, env))
    const at = (flight: MotionSolution) =>
      render({ utcMs: reference.peakMs, observer, flights: [flight] })
    expect(at(noop)).toEqual(at(reference))
  })
  it('matches full and compact trajectories throughout erosion without duplicating a selected ID', () => {
    const breakup = breakupDefaults('combined')
    const full = numericalSolution(solveTrace(entry, 'thermal', undefined, { breakup }))
    const compact = motionSolution(solveMotion(entry, 'thermal', 'reference', 0, breakup))
    expect(full.system!.branches.length).toBeGreaterThan(1)
    expect(assessSolution(full, observer, sky)).toEqual(assessSolution(compact, observer, sky))
    for (const utcMs of [
      full.peakMs,
      ...full.system!.events.map((x) => epoch + x.elapsedS * 1000 + 20),
    ]) {
      const input = { utcMs, observer, flights: [compact] }
      const rendered = render(input)
      expect(rendered.light).toBeGreaterThan(0)
      expect(render({ ...input, flights: [compact, compact], selected: full })).toEqual(rendered)
      const sample = full.sample(utcMs)
      if (!sample) continue
      expect(sampleMagnitude(observer, sample, 0.2)).toBeCloseTo(
        receivedMagnitude(observer, compact, utcMs, 0.2),
        12,
      )
      expect(observer.measureSample(sample).received).toBeCloseTo(
        geometricIntensity(observer, compact, utcMs),
        12,
      )
    }
  })
})
