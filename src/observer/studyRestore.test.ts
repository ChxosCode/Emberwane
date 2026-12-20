import { afterEach, assert, beforeEach, expect, it, vi } from 'vitest'
import { effectScope, nextTick, reactive, shallowRef } from 'vue'
import { guideScenario } from '../../e2e/fixtures/guideScenario'
import { sampleWorkspace } from '../persistence/workspaceFixture'
import { sampleTrain } from '../persistence/studiesFixture'
import { flights } from '../simulation/illumination/examples'
import * as perception from '../simulation/perception/history'
import { environmentAtPeak } from '../simulation/visibility/sightings'
import { captureStudies, captureTrain } from './studyCapture'
import { prepareStudy, parkTrain, restoreStudy } from './studyRestore'
import { clearHorizon, obstructionFor } from './terrain'
import { useFlightInspection } from './useFlightInspection'
import { useRecovery } from './useRecovery'
import { restoreTrain } from './useTrain'
import { initialView } from './view'

vi.mock('vue', async (original) => ({
  ...(await original<typeof import('vue')>()),
  onBeforeUnmount: vi.fn(),
}))

const sky = guideScenario()
const flight = flights.reference
const star = { hip: 104756, raDeg: 120, decDeg: 28, magnitude: 5 }
const catalog = new Map([[star.hip, star]])
const { signal } = new AbortController()
let scope = effectScope()
beforeEach(() => {
  scope = effectScope()
})
afterEach(() => {
  scope.stop()
  vi.restoreAllMocks()
})

function inspector() {
  const ui = scope.run(() => useFlightInspection())!
  ui.selected = flight.entry
  ui.solutions = [flight]
  ui.current = flight.model
  const view = reactive({ ...initialView })
  const env = environmentAtPeak(flight, sky.sky.site, sky.sky.conditions)
  const hold = vi.fn()
  const eye = scope.run(() =>
    useRecovery(
      ui,
      view,
      shallowRef(sky.sky.conditions),
      shallowRef(env),
      obstructionFor(clearHorizon),
      hold,
    ),
  )!
  eye.catalog = [star]
  return { ui, eye, view, hold }
}

it('prepares Train once, restores the saved view and rebuilds its deposits on physical change', async () => {
  const snapshot = sampleWorkspace(sky, 'train')
  assert(snapshot.kind === 'train')
  const { train } = snapshot.investigation
  const prepared = await prepareStudy(snapshot, flight, clearHorizon, catalog, signal)
  assert(prepared?.kind === 'train')
  const { ui, view, eye } = inspector()
  parkTrain(ui, train, prepared)
  expect(ui.trainMode).toBe(false)
  const { utcMs, rate } = restoreStudy(ui, eye, view, snapshot, prepared)
  ui.utcMs = utcMs
  expect(utcMs).toBe(flight.endMs + train.endOffsetMs)
  expect(ui.trainRecord).toBe(prepared.record)
  expect(view).toEqual(train.view)
  expect(captureTrain(ui, view, rate, 0)).toEqual(train)
  ui.trainMode = false
  ui.solutions = [flights.trial]
  ui.current = 'experiment'
  expect(ui.trainRecord).not.toBe(prepared.record)
  expect(restoreTrain(ui, view, train).utcMs).toBe(flights.trial.endMs + train.endOffsetMs)
  ui.clearTrain()
  expect(ui.trainReopen).toBe(false)
})

it('adopts the prepared Recovery history and graph atomically, preserving a parked train', async () => {
  const snapshot = sampleWorkspace(sky, 'recovery')
  assert(snapshot.kind === 'recovery')
  const { recovery } = snapshot.investigation
  const train = sampleTrain(flight.entry)
  const solve = vi.spyOn(perception, 'perceptionSteps')
  const prepared = await prepareStudy(snapshot, flight, clearHorizon, catalog, signal)
  assert(prepared?.kind === 'recovery')
  const { ui, eye, view } = inspector()
  parkTrain(ui, train)
  const { utcMs, rate } = restoreStudy(ui, eye, view, snapshot, prepared)
  ui.utcMs = utcMs
  await nextTick()
  expect(utcMs).toBe(flight.endMs + recovery.endOffsetMs)
  expect(view).toEqual(recovery.view)
  expect(solve).toHaveBeenCalledTimes(1)
  expect(eye.history).toBe(prepared.readings.history)
  expect(eye.state).toEqual(eye.history?.sample(utcMs))
  expect(eye.margin).toBe(prepared.readings.margin)
  expect(eye.margin?.paths.length).toBeGreaterThan(0)
  expect(captureStudies(ui, eye, view, rate, null, train.endOffsetMs)).toEqual({
    train,
    recovery: { ...recovery, previousObserver: null },
  })
})

it.each(['retry', 'revert'] as const)(
  'keeps a failed request separate from recomputed prior readings until %s',
  async (action) => {
    const snapshot = sampleWorkspace(sky, 'recovery')
    assert(snapshot.kind === 'recovery')
    const { recovery } = snapshot.investigation
    const solve = vi.spyOn(perception, 'perceptionSteps').mockImplementationOnce(() => {
      throw new Error('Interrupted observer')
    })
    const prepared = await prepareStudy(snapshot, flight, clearHorizon, catalog, signal)
    assert(prepared?.kind === 'recovery')
    const { ui, eye, view, hold } = inspector()
    const { utcMs, rate } = restoreStudy(ui, eye, view, snapshot, prepared)
    ui.utcMs = utcMs
    await nextTick()
    expect(solve).toHaveBeenCalledTimes(2)
    expect(eye.requested).toEqual(recovery.b)
    expect(eye.settings).toEqual(recovery.previousObserver)
    expect(eye.failed && eye.canRevert).toBe(true)
    expect(eye.notice).toContain('Previous readings')
    expect(eye.history).toBe(prepared.readings.history)
    expect(hold).toHaveBeenLastCalledWith(true)
    expect(captureStudies(ui, eye, view, rate, null, 0).recovery).toEqual(recovery)
    eye[action]()
    await nextTick()
    await vi.waitFor(() => expect(eye.updating).toBe(false))
    expect(solve).toHaveBeenCalledTimes(action === 'retry' ? 3 : 2)
    expect(eye.settings).toEqual(action === 'retry' ? recovery.b : recovery.previousObserver)
    expect(eye.settings).toEqual(eye.requested)
    expect(eye.canRevert || eye.failed).toBe(false)
    expect(hold).toHaveBeenLastCalledWith(false)
  },
)

it('bounds study offsets to the actual flight and one second of Recovery preparation', async () => {
  const snapshot = sampleWorkspace(sky, 'recovery')
  assert(snapshot.kind === 'recovery')
  const recovery = { ...snapshot.investigation.recovery, endOffsetMs: -18000 }
  const early = { ...snapshot, investigation: { ...snapshot.investigation, recovery } }
  const prepared = await prepareStudy(early, flight, clearHorizon, catalog, signal)
  assert(prepared?.kind === 'recovery')
  expect(prepared.utcMs).toBe(flight.entry.utcMs - 1000)
  const { ui, eye, view } = inspector()
  expect(restoreStudy(ui, eye, view, early, prepared).utcMs).toBe(prepared.utcMs)
})

it('rejects missing stars, mismatched solutions and unavailable histories before handoff', async () => {
  const snapshot = sampleWorkspace(sky, 'recovery')
  assert(snapshot.kind === 'recovery')
  const { investigation } = snapshot
  const parked = { ...sampleWorkspace(sky, 'flight'), previous: investigation }
  await expect(prepareStudy(parked, null, clearHorizon, new Map(), signal)).rejects.toThrow(
    'HIP 104756',
  )
  const target = { hip: 999999, magnitude: 4 }
  const recovery = { ...investigation.recovery, target }
  const unknown = { ...snapshot, investigation: { ...investigation, recovery } }
  await expect(prepareStudy(unknown, flight, clearHorizon, catalog, signal)).rejects.toThrow(
    'HIP 999999',
  )
  await expect(
    prepareStudy(snapshot, flights.bright, clearHorizon, catalog, signal),
  ).rejects.toThrow('original physical flight')
  vi.spyOn(perception, 'perceptionSteps').mockImplementation(() => {
    throw new Error('No history')
  })
  await expect(prepareStudy(snapshot, flight, clearHorizon, catalog, signal)).rejects.toThrow(
    'No history',
  )
})

it('stops a long study between slices without calculating the previous observer on cancellation', async () => {
  const request = new AbortController()
  const solve = vi.spyOn(perception, 'perceptionSteps')
  let elapsed = 0
  vi.spyOn(performance, 'now').mockImplementation(() => (elapsed += 9))
  const result = prepareStudy(
    sampleWorkspace(sky, 'recovery'),
    flight,
    clearHorizon,
    catalog,
    request.signal,
  )
  request.abort()
  await expect(result).rejects.toMatchObject({ name: 'AbortError' })
  expect(solve).toHaveBeenCalledTimes(1)
})

it('recomputes prior readings only for the matching parked study when an edit fails again', async () => {
  const snapshot = sampleWorkspace(sky, 'recovery')
  assert(snapshot.kind === 'recovery')
  const { recovery } = snapshot.investigation
  const { ui, eye, hold } = inspector()
  const solve = vi.spyOn(perception, 'perceptionSteps').mockImplementationOnce(() => {
    throw new Error('Interrupted observer')
  })
  ui.recoveryMode = true
  ui.utcMs = eye.restore(recovery)
  expect(eye.save(30).previousObserver).toEqual(recovery.previousObserver)
  await nextTick()
  await vi.waitFor(() => expect(eye.updating).toBe(false))
  expect(solve).toHaveBeenCalledTimes(2)
  expect(eye.state).toBeTruthy()
  expect(eye.margin?.paths.length).toBeGreaterThan(0)
  expect(eye.failed && eye.canRevert).toBe(true)
  expect(eye.requested).toEqual(recovery.b)
  expect(eye.settings).toEqual(recovery.previousObserver)
  expect(hold).toHaveBeenLastCalledWith(true)
  eye.slot = 'A'
  expect(eye.save(30).previousObserver).toBeNull()
  await nextTick()
  await vi.waitFor(() => expect(eye.updating).toBe(false))
  expect(eye.settings).toEqual(recovery.a)
  expect(eye.canRevert || eye.failed).toBe(false)
  expect(hold).toHaveBeenLastCalledWith(false)
})
