import { expect, it } from 'vitest'
import { createArrivals, entryRegion } from '../simulation/arrivals'
import { createFlight } from '../simulation/flights/model'
import { numericalSolution, solveTrace } from '../simulation/solutions'
import { openingAt, resolveScenario, resolveTime } from '../scenarios'
import { clearHorizon } from './terrain'
import { winterSky } from './winterSky'
import { crossingOpening, localMoment, playbackLabel } from './savedOpening'

it('shows the saved rate before the visitor chooses to play, without inventing a missing rate', () => {
  expect(playbackLabel(false, 1)).toBe('Opens paused · 1× on play')
  expect(playbackLabel(false, 600)).toBe('Opens paused · 600× on play')
  expect(playbackLabel(true, 0.5)).toBe('Plays at 0.5×')
  expect(playbackLabel()).toBe('Opens paused')
})

const site = { latitudeDeg: 41.8781, longitudeDeg: -87.6298, elevationM: 180 }
const instant = Date.UTC(2026, 11, 14, 8, 1, 26, 533)
const entry = createArrivals(837294).between(instant, instant + 1, entryRegion(site, 150))[0]!
const actual = createFlight(entry)!
const base = winterSky()
const scene = {
  ...base,
  sky: { ...base.sky, site },
  opening: openingAt(actual.endMs + 40, { azimuth: 160, altitude: 34, fov: 72 }, 10),
}
const hit = { flight: actual, instant: actual.peakMs, mag: 0.82 }

it('frames the witnessed path three seconds before light without moving the saved sky or its relative events', () => {
  const lead = crossingOpening(scene, hit, clearHorizon, 390 / 844)!
  expect(lead.opening).toMatchObject({
    time: { kind: 'absolute', utcMs: actual.onsetMs - 3000 },
    rate: 1,
    autoplay: false,
  })
  expect(lead.opening.view).not.toEqual(scene.opening.view)
  expect(lead.curve.some((sample) => sample.y === 1)).toBe(true)
  expect(lead.peak).toBe(actual.peakMs)
  expect(resolveScenario({ ...scene, opening: lead.opening }).ok).toBe(true)
  expect(resolveTime(scene.sky.epochUtcMs, scene.opening.time)).toBe(actual.endMs + 40)
  expect(scene.opening.rate).toBe(10)
})
it('offers a recent witnessed event only during its eligible window and allows an explicit replay later', () => {
  const later = { ...scene, opening: openingAt(actual.endMs + 30001, scene.opening.view) }
  expect(crossingOpening(later, hit, clearHorizon, 1)).toBeNull()
  expect(
    crossingOpening(
      { ...scene, opening: openingAt(actual.onsetMs, scene.opening.view) },
      hit,
      clearHorizon,
      1,
    ),
  ).toBeNull()
  expect(crossingOpening(scene, null, clearHorizon, 1)).toBeNull()
  expect(crossingOpening(scene, hit, null, 1)).toBeNull()
  const thermal = numericalSolution(solveTrace(entry, 'thermal'))
  const choice = crossingOpening(later, null, clearHorizon, 1, thermal)!
  expect(resolveTime(later.sky.epochUtcMs, choice.opening.time)).toBeCloseTo(choice.first - 3000, 3)
  expect(choice.peak).toBe(thermal.peakMs)
})
it('keeps subsecond local clock readings and distinguishes repeated times', () => {
  const early = localMoment(Date.UTC(2026, 10, 1, 6, 30, 0, 17), 'America/Chicago')
  const late = localMoment(Date.UTC(2026, 10, 1, 7, 30, 0, 17), 'America/Chicago')
  expect(early.short).toBe(late.short)
  expect(early.time).toContain('01:30:00.017')
  expect(early.time).not.toBe(late.time)
})
