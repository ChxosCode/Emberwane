import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { effectScope, nextTick, reactive, shallowRef } from 'vue'
import { flights, observer, site } from '../simulation/illumination/examples'
import { compilePerception } from '../simulation/perception'
import { defaultConditions } from '../simulation/visibility/environment'
import { environmentAtPeak } from '../simulation/visibility/sightings'
import { useFlightInspection } from './useFlightInspection'
import { initialView } from './view'
import { useRecovery, oppositeDirection } from './useRecovery'
import { Playback } from './playback'
import { recoveryChart } from './recoveryPlot'
import { clearHorizon } from '../landscapes/obstruction'

vi.mock('vue', async (original) => ({
  ...(await original<typeof import('vue')>()),
  onBeforeUnmount: vi.fn(),
}))

const trial = flights.trial
let scope = effectScope()
beforeEach(() => {
  vi.useFakeTimers()
  scope = effectScope()
})
afterEach(() => {
  scope.stop()
  vi.restoreAllMocks()
  vi.useRealTimers()
})

function prepare() {
  const flight = scope.run(() => useFlightInspection())!
  flight.selected = trial.entry
  flight.solutions = [trial]
  flight.current = 'experiment'
  flight.utcMs = trial.endMs + 5000
  flight.recoveryMode = true
  const view = reactive({ ...initialView })
  const env = shallowRef(environmentAtPeak(trial, site, defaultConditions))
  const mask = shallowRef<() => boolean>(() => false)
  const clock = new Playback(0)
  clock.present(3.5)
  const hold = vi.fn((active: boolean) => {
    if (active) clock.hold('recovery', 4000)
    else clock.release('recovery', 8500)
  })
  const study = scope.run(() =>
    useRecovery(flight, view, shallowRef({ ...defaultConditions }), env, mask, hold),
  )!
  study.initialize()
  return { flight, study, mask, clock, hold, view }
}

// Simulate slow computation deterministically without depending on machine speed.
async function slowStudy() {
  let time = 0
  vi.spyOn(performance, 'now').mockImplementation(() => (time += 1))
  const fixture = prepare()
  await nextTick()
  await vi.runAllTimersAsync()
  fixture.hold.mockClear()
  return fixture
}

it('coalesces expensive observer edits, retaining applied results and playback intent until commit', async () => {
  const { study, flight, clock, hold } = await slowStudy()
  const original = study.history!
  const gaze = oppositeDirection(study.face)
  study.adjust({ gaze })
  await nextTick()
  expect(study.updating).toBe(true)
  expect(study.requested.gaze).toEqual(gaze)
  expect(study.settings.gaze).not.toEqual(gaze)
  expect(study.history).toBe(original)
  expect(clock.seconds(6000)).toBe(3.5)
  await vi.advanceTimersByTimeAsync(119)
  study.adjust({ strength: 2 })
  await nextTick()
  expect(study.save(1).a).toMatchObject({ gaze, strength: 2 })
  await vi.advanceTimersByTimeAsync(119)
  expect(study.history).toBe(original)
  expect(hold.mock.calls).toEqual([[true]])
  clock.hold('hidden', 6500)
  clock.hold('graphics', 6600)
  await vi.runAllTimersAsync()
  expect(study.updating).toBe(false)
  expect(hold.mock.calls).toEqual([[true], [false]])
  expect(study.settings).toEqual(study.requested)
  const direct = compilePerception(
    trial,
    observer,
    study.environment!,
    flight.appearance.illumination,
    study.configured,
  )
  expect(study.history?.times).toEqual(direct.times)
  expect(study.state).toEqual(direct.sample(flight.utcMs))
  clock.release('hidden', 9000)
  expect(clock.running).toBe(false)
  clock.release('graphics', 9500)
  expect(clock.seconds(9700)).toBe(3.7)
})

it('centers the requested gaze once while readings wait for the applied history', async () => {
  const { study, view, flight } = await slowStudy()
  const applied = study.settings
  const cursor = flight.utcMs
  const fov = view.fov
  for (const azimuthDeg of [43, 13, 17]) {
    study.adjust({ gaze: { azimuthDeg, altitudeDeg: 26 } })
  }
  await nextTick()
  expect(study.notice).toContain('Previous readings shown')
  study.centerGaze()
  expect(view).toEqual({ azimuth: 17, altitude: 26, fov })
  expect(study.settings).toEqual(applied)
  expect(flight.utcMs).toBe(cursor)

  view.azimuth = 25
  await vi.runAllTimersAsync()
  expect(study.settings.gaze.azimuthDeg).toBe(17)
  expect(view.azimuth).toBe(25)
  study.slot = 'B'
  study.centerGaze()
  expect(view.azimuth).toBe(study.requested.gaze.azimuthDeg)
  await vi.runAllTimersAsync()
  expect(view.azimuth).toBe(study.settings.gaze.azimuthDeg)
})

it('flushes the final value immediately and keeps canceled work out of other slots, restores, and resets', async () => {
  const { study, flight, clock } = await slowStudy()
  clock.setTransport(false, 1, 0)
  const original = study.settings
  study.adjust({ strength: 2 })
  await nextTick()
  study.flush()
  await vi.advanceTimersByTimeAsync(1)
  expect(study.updating).toBe(true)
  study.slot = 'B'
  await vi.runAllTimersAsync()
  expect(study.settings.mode).toBe('reference')
  expect(study.save(1).a.strength).toBe(2)
  study.slot = 'A'
  await vi.runAllTimersAsync()
  expect(study.settings.strength).toBe(2)
  study.adjust({ strength: 1.5 })
  await nextTick()
  const saved = study.save(5)
  flight.recoveryMode = false
  await nextTick()
  expect(study.history).toBeNull()
  expect(study.updating).toBe(false)
  expect(vi.getTimerCount()).toBe(0)
  flight.recoveryMode = true
  flight.utcMs = study.restore(saved)
  await vi.runAllTimersAsync()
  expect(study.settings.strength).toBe(1.5)
  expect(clock.running).toBe(false)
  study.adjust({ initialMag: 5 })
  await nextTick()
  study.reset()
  await vi.runAllTimersAsync()
  expect(study.settings).toEqual(original)
  expect(study.edited).toBe(false)
})

it('cancels work on terrain change and teardown without publishing a stale exposure', async () => {
  const { study, mask, hold } = await slowStudy()
  study.adjust({ strength: 1.1 })
  await nextTick()
  study.flush()
  mask.value = () => true
  await vi.runAllTimersAsync()
  expect(study.state!.accumulatedDirectLuxS).toBe(0)
  expect(study.settings.strength).toBe(1.1)
  study.adjust({ strength: 1.2 })
  await nextTick()
  scope.stop()
  expect(vi.getTimerCount()).toBe(0)
  expect(hold).toHaveBeenLastCalledWith(false)
})

it('keeps ordinary edits immediate and leaves the applied history alone when moving the camera or target', async () => {
  const { study, view, hold } = prepare()
  await nextTick()
  study.adjust({ initialMag: 2 })
  await nextTick()
  expect(study.settings.initialMag).toBe(2)
  const before = study.history
  view.azimuth++
  study.setTarget(null)
  study.metric = 'margin'
  await nextTick()
  expect(study.history).toBe(before)
  expect(hold).not.toHaveBeenCalled()
})

it('publishes the latest observer and margin graph together without restarting history for a chart edit', async () => {
  const { study, flight } = await slowStudy()
  const original = study.history
  study.metric = 'margin'
  await vi.runAllTimersAsync()
  expect(study.history).toBe(original)
  const graph = study.margin
  expect(graph).toBeTruthy()
  study.adjust({ strength: 2 })
  await nextTick()
  study.flush()
  await vi.advanceTimersByTimeAsync(1)
  expect(study.margin).toBe(graph)
  expect(study.history).toBe(original)
  study.target = { hip: null, magnitude: 4 }
  await nextTick()
  expect(study.margin).toBeNull()
  await vi.runAllTimersAsync()
  expect(study.updating).toBe(false)
  expect(study.settings.strength).toBe(2)
  expect(study.history).not.toBe(original)
  expect(study.margin?.paths).toEqual(recoveryChart(flight, study, clearHorizon, 'margin').paths)
  const updated = study.history
  flight.recoveryWindow = 600
  await vi.runAllTimersAsync()
  expect(study.history).toBe(updated)
  expect(study.margin?.paths).toEqual(recoveryChart(flight, study, clearHorizon, 'margin').paths)
})

it('holds an interrupted preparation, retries its latest inputs and drops the wait on exit', async () => {
  const { study, mask, clock, flight, view } = await slowStudy()
  let broken = true
  mask.value = () => {
    if (broken) throw new Error('Temporary failure')
    return false
  }
  await nextTick()
  expect(study.history).toBeNull()
  expect(study.failed).toBe(true)
  expect(study.updating).toBe(false)
  expect(clock.running).toBe(false)
  broken = false
  study.retry()
  await vi.runAllTimersAsync()
  expect(study.failed).toBe(false)
  expect(study.history).not.toBeNull()
  expect(clock.running).toBe(true)
  broken = true
  study.edit({ strength: 2, gaze: { azimuthDeg: 123, altitudeDeg: 45 } })
  await nextTick()
  expect(study.notice).toContain('Previous readings')
  expect(study.settings.strength).toBe(1)
  expect(study.requested.strength).toBe(2)
  study.centerGaze()
  expect(view.azimuth).toBe(123)
  expect(study.settings.gaze.azimuthDeg).not.toBe(123)
  view.azimuth = 90
  broken = false
  study.retry()
  await vi.runAllTimersAsync()
  expect(study.settings.gaze.azimuthDeg).toBe(123)
  expect(view.azimuth).toBe(90)
  broken = true
  study.edit({ strength: 3 })
  await nextTick()
  expect(study.failed).toBe(true)
  flight.recoveryMode = false
  await nextTick()
  expect(study.failed).toBe(false)
  expect(clock.running).toBe(true)
})
