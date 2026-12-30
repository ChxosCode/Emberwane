import { expect, it } from 'vitest'
import { ObservationTime, skyStart } from './observationTime'
import { Playback } from './playback'

const epochUtcMs = Date.UTC(2026, 11, 14)
const observation = { epochUtcMs, site: { latitudeDeg: 41, longitudeDeg: -87, elevationM: 180 } }

it('revisits earlier instants without changing the observation anchor or losing fractional milliseconds', () => {
  const clock = new Playback(0)
  const sky = new ObservationTime(clock, skyStart(observation), 0)
  const initial = epochUtcMs - 10_932.125
  sky.seek(initial, 0)
  sky.skip(-60, 100)
  expect(sky.utc(clock.seconds(100))).toBe(initial - 59900)
  sky.seek(initial, 100)
  clock.present(clock.seconds(1000))
  const saved = sky.bookmark()
  expect(saved.observation.epochUtcMs).toBe(epochUtcMs)
  expect(saved.utcMs).toBe(initial + 900)
  const restored = new ObservationTime(clock, saved, 3000)
  expect(restored.bookmark()).toEqual(saved)
  restored.skip(20, 3000)
  restored.skip(-20, 3000)
  expect(restored.bookmark().utcMs).toBe(saved.utcMs)
  for (const year of [1900, 1997, 2099, 2026]) {
    const t = Date.UTC(year, 0, 2) + 27.4375
    restored.seek(t, 3000)
    expect(restored.bookmark().utcMs).toBe(t)
  }
  restored.seek(Date.UTC(1900, 0, 1), 3000)
  restored.skip(-10, 3000)
  expect(restored.bookmark().utcMs).toBe(Date.UTC(1900, 0, 1))
  restored.seek(Date.UTC(2101, 0, 1) - 10, 3000)
  restored.skip(10, 3000)
  expect(restored.bookmark().utcMs).toBe(Date.UTC(2101, 0, 1) - 1)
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
  expect(sky.bookmark().utcMs).toBe(requested + 3600 - 10000)
})
