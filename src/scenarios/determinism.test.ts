import { expect, it } from 'vitest'
import { guidedObservations } from '../../docs/gold/pre-gold/manifest.json'
import { observeAt } from '../astronomy/observation'
import { maskFixture } from '../landscapes/maskFixture'
import { obstructionFor } from '../landscapes/obstruction'
import { createEntryView, REGION_KM } from '../observer/entries'
import { initialObservation } from '../observer/examples'
import { ObservationTime } from '../observer/observationTime'
import { Playback } from '../observer/playback'
import { captureObservation } from '../observer/scenarioCapture'
import { createArrivals, entryRegion } from '../simulation/arrivals'
import { flightObserver, receivedMagnitude } from '../simulation/flights/observer'
import { resolveDefaults, showerKey } from '../simulation/showers'
import {
  empiricalSolution,
  motionSolution,
  numericalSolution,
  solveMotion,
  solveTrace,
  type FlightSolution,
  type MotionSolution,
} from '../simulation/solutions'
import { assessSolution, environmentAtPeak } from '../simulation/visibility/sightings'
import { resolveScenario } from './index'

const matrix = (['watch', 'watchPerseids'] as const).flatMap((guide) =>
  (['empirical', 'classical', 'thermal'] as const).map((model) => ({
    guide,
    model,
    id: guide === 'watch' ? 'GEM' : 'PER',
  })),
)

it.each(matrix)('replays $id $model across cadence, seek and rewind', ({ guide, model, id }) => {
  const original = initialObservation(guide)
  if (!original.observation) throw Error('Expected a UTC guide')
  const { site, seed, events } = guidedObservations
  const reference = events.find((e) => e.shower === showerKey(original.shower))!
  const crossing = Date.parse(reference.crossingUtc)

  // Establish the reference independently of the replay timeline and compact motion
  // traces. The guided Perseid field faces south, unlike Gold's fixed northern field.
  const entry = createArrivals(seed, original.shower)
    .between(crossing, crossing + 1, entryRegion(site, REGION_KM))
    .find((e) => e.id === reference.id)
  if (!entry) throw Error('Missing reference crossing ' + reference.id)
  expect(entry.utcMs).toBe(crossing)
  const expected =
    model === 'empirical'
      ? empiricalSolution(entry, original.shower)!
      : numericalSolution(solveTrace(entry, model))
  expect(new Date(expected.peakMs).toISOString()).toBe(reference.peakUtc[model])
  expect(original.conditions.azimuthDeg).toBe(id === 'PER' ? 180 : 0)
  const observer = flightObserver(site)
  const blocked = obstructionFor(maskFixture(original.landscapeId))
  const baseline = assessSolution(
    expected,
    observer,
    environmentAtPeak(expected, site, original.conditions, original.shower),
    blocked,
  )

  const capture = captureObservation(
    { ...original, observation: original.observation },
    { ...original, model },
    {
      appearance: 'natural',
      milkyWay: true,
      planets: true,
      twinkling: null,
      grassMotion: null,
      optics: original.optics,
      spectral: original.spectral,
    },
  )
  if (!capture.ok) throw Error(capture.message)
  const restored = resolveScenario(JSON.parse(JSON.stringify(capture.scenario)))
  if (!restored.ok) throw Error(JSON.stringify(restored.issues))
  const {
    scenario: { sky },
    resolved: { shower, openingUtcMs, landscape },
  } = restored
  expect(sky).toMatchObject({
    model,
    seed,
    site,
    conditions: original.conditions,
    minimumMg: reference.minimumMg,
  })
  expect(openingUtcMs).toBe(Date.parse(reference.watchStartUtc))
  const clock = new Playback(0)
  const time = new ObservationTime(
    clock,
    { observation: sky, utcMs: openingUtcMs, earliestUtcMs: sky.epochUtcMs },
    0,
  )
  const entries = createEntryView(
    sky.site,
    sky.epochUtcMs,
    sky.seed,
    sky.model === 'empirical',
    shower,
  )
  // The marker query uses longitude only for the activity summary.
  const longitude = observeAt(sky, 0, shower).solarLongitudeJ2000Deg
  const viewer = flightObserver(sky.site)
  const mask = obstructionFor(maskFixture(landscape.id))
  let active: FlightSolution | MotionSolution | undefined
  let wall = 0
  function frame() {
    clock.present(clock.seconds(wall))
    const { utcMs } = time.bookmark()
    const arrival = entries(Math.floor(utcMs), longitude, sky.minimumMg).recent.find(
      (e) => e.id === reference.id,
    )
    if (!arrival) {
      active = undefined
      return
    }
    if (!active || active.entry !== arrival) {
      expect(arrival).toEqual(entry)
      const defaults = resolveDefaults(shower, arrival.populationId, sky.profile, sky.structure)
      expect(defaults.structure).toBe('intact')
      active =
        sky.model === 'empirical'
          ? empiricalSolution(arrival, shower)!
          : motionSolution(solveMotion(arrival, sky.model, defaults.profile))
    }
    return active.sampleMotion(utcMs)
  }

  // Align the observation at three full-precision instants, irrespective of
  // whether any particular display cadence would land on the exact peak.
  const checkpoints = [
    (expected.onsetMs + expected.peakMs) / 2,
    expected.peakMs,
    (expected.peakMs + expected.endMs) / 2,
  ]
  function check(at: number) {
    const motion = frame()
    expect(time.bookmark().utcMs).toBe(at)
    if (!active || !motion) throw Error(`Missing ${reference.id} at ${at} ms`)
    const sample = expected.sample(at)!
    expect(motion.position).toEqual(sample.position)
    expect(motion.velocity).toEqual(sample.velocity)
    expect(sample.opticalW).toBeGreaterThan(0)
    const power = motion.intensity * active.photometry.zeroMagnitudeW
    expect(Math.abs(power - sample.opticalW)).toBeLessThanOrEqual(sample.opticalW * 1e-7)
    const mag = receivedMagnitude(viewer, active, at, sky.conditions.extinction, mask)
    const target = receivedMagnitude(
      observer,
      expected,
      at,
      original.conditions.extinction,
      blocked,
    )
    expect(Math.abs(mag - target)).toBeLessThanOrEqual(1e-8)
    if (at === expected.peakMs) {
      expect(active.peakMs).toBe(at)
      const sighting = assessSolution(
        active,
        viewer,
        environmentAtPeak(active, sky.site, sky.conditions, shower),
        mask,
      )
      expect(sighting).toEqual(baseline)
    }
  }
  function play(intervals: number[]) {
    let i = 0
    for (const at of checkpoints) {
      const end = wall + (at - time.bookmark().utcMs)
      while (wall < end) {
        wall = Math.min(end, wall + intervals[i++ % intervals.length]!)
        if (wall < end) frame()
      }
      check(at)
    }
  }
  play([1000 / 60])
  time.skip(-10, wall)
  expect(frame()).toBeUndefined()
  expect(time.bookmark().utcMs).toBe(checkpoints[2]! - 10000)
  play([8, 41, 17, 26])
  for (const at of [...checkpoints].reverse()) {
    // Displace the cached minute so every direct seek needs fresh discovery.
    time.seek(openingUtcMs + 60_000, wall)
    expect(frame()).toBeUndefined()
    time.seek(at, wall)
    check(at)
  }
})
