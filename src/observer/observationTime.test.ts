import { expect, it } from 'vitest'
import { ObservationTime, skyStart } from './observationTime'
import { Playback } from './playback'

const epochUtcMs = Date.UTC(2026, 11, 14)
const observation = { epochUtcMs, site: { latitudeDeg: 41, longitudeDeg: -87, elevationM: 180 } }

it('allows an exact pre-midnight instant, then retires the extra range on playback', () => {
  const clock = new Playback(0)
  const sky = new ObservationTime(clock, skyStart(observation), 0)
  const initial = epochUtcMs - 10_932.125
  sky.seek(initial, 0)
  sky.skip(-60, 100)
  expect(sky.utc(clock.seconds(100))).toBe(initial)
  sky.seek(initial + 250, 100)
  sky.skip(-10, 100)
  expect(sky.bookmark().utcMs).toBe(initial)
  clock.present(clock.seconds(1000))
  const saved = sky.bookmark()
  expect(saved.observation.epochUtcMs).toBe(epochUtcMs)
  expect(saved.utcMs).toBe(initial + 900)
  expect(saved.earliestUtcMs).toBe(initial)
  const restored = new ObservationTime(clock, saved, 3000)
  expect(restored.bookmark()).toEqual(saved)
  restored.skip(-10, 3000)
  expect(restored.bookmark().utcMs).toBe(initial)
  clock.present(clock.seconds(14_000))
  expect(restored.bookmark().utcMs).toBe(epochUtcMs + 67.875)
  restored.skip(-60, 14_000)
  expect(restored.bookmark()).toEqual(skyStart(observation))
  restored.seek(epochUtcMs - 250, 15_000)
  restored.skip(-60, 15_000)
  expect(restored.bookmark().utcMs).toBe(epochUtcMs - 250)
})

it('parks the presented instant at 3600×, including a requested UTC during overlapping holds', () => {
  const clock = new Playback(0)
  const sky = new ObservationTime(clock, skyStart(observation), 0)
  clock.setTransport(true, 3600, 0)
  clock.present(clock.seconds(20))
  expect(sky.utc(clock.seconds(36))).toBe(epochUtcMs + 129600)
  expect(sky.bookmark().utcMs).toBe(epochUtcMs + 72000)
  clock.hold('numerical', 36)
  const requested = epochUtcMs - 455.75
  sky.seek(requested, 37)
  clock.hold('confirmation', 38)
  clock.hold('hidden', 40)
  clock.release('confirmation', 50)
  clock.release('numerical', 55)
  expect(sky.bookmark().utcMs).toBe(requested)
  expect(sky.utc(clock.seconds(200))).toBe(requested)
  clock.release('hidden', 210)
  expect(sky.utc(clock.seconds(211))).toBe(requested + 3600)
  sky.skip(-10, 211)
  expect(sky.bookmark()).toEqual(skyStart(observation))
})
