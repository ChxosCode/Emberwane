import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { effectScope, nextTick, reactive, shallowRef } from 'vue'
import { recovery, train } from '../persistence/studies'
import { read } from '../persistence/workspaceReader'
import { flights, site } from '../simulation/illumination/examples'
import { defaultConditions } from '../simulation/visibility/environment'
import { environmentAtPeak } from '../simulation/visibility/sightings'
import { captureStudies, captureTrain } from './studyCapture'
import { useFlightInspection } from './useFlightInspection'
import { useRecovery } from './useRecovery'
import { initialView } from './view'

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

function setup() {
  const ui = scope.run(() => useFlightInspection())!
  ui.selected = trial.entry
  ui.solutions = [trial]
  ui.current = 'experiment'
  ui.utcMs = trial.endMs + 5000.125
  const view = reactive({ ...initialView })
  const hold = vi.fn()
  const env = shallowRef(environmentAtPeak(trial, site, defaultConditions))
  let interrupted = false
  const eye = scope.run(() =>
    useRecovery(
      ui,
      view,
      shallowRef(defaultConditions),
      env,
      () => {
        if (interrupted) throw Error('Interrupted calculation')
        return false
      },
      hold,
    ),
  )!
  return {
    ui,
    eye,
    view,
    hold,
    fail: () => {
      interrupted = true
    },
  }
}

it('keeps a parked Train independent of the active Recovery and both flight return controls', async () => {
  const { ui, view, eye } = setup()
  const wind = { eastMS: -12, northMS: 5 }
  ui.trainMode = ui.trainEnabled = true
  ui.trainPanelOpen = true
  ui.trainTab = 'evolution'
  ui.trainTarget = 'brightest'
  ui.trainZoom = true
  ui.panel = 'conditions'
  ui.follow = ui.paths = ui.loop = true
  view.fov = 1
  ui.editTrain({ wind: [wind, wind, wind] })
  const saved = captureTrain(ui, view, 120, 60000)!
  expect(read(train(trial.entry), saved)).toEqual({ ok: true, value: saved })
  expect(saved.endOffsetMs).toBe(5000.125)
  expect(saved.conditionsOpen && saved.panelOpen).toBe(true)
  expect(saved.settings.wind[0]).not.toBe(wind)
  ui.utcMs = trial.endMs + 45_000
  expect(captureTrain(ui, view, 30, 60000)).toMatchObject({ endOffsetMs: 45_000, zoom: false })
  expect(ui.trainZoom).toBe(true)
  ui.parkedTrain = saved
  ui.trainMode = false
  ui.recoveryMode = true
  ui.panel = null
  ui.paths = ui.follow = false
  eye.initialize()
  eye.slot = 'B'
  eye.tab = 'response'
  eye.edit({ initialMag: 2 })
  eye.target = { hip: null, magnitude: 6.5 }
  eye.panelOpen = false
  ui.recoveryWindow = 2
  ui.utcMs = trial.endMs - 333.75
  await nextTick()
  await vi.runAllTimersAsync()
  const history = eye.history
  const studies = captureStudies(ui, eye, view, 30, null, saved.endOffsetMs)
  expect(studies.train).toEqual(saved)
  expect(studies.recovery).toMatchObject({
    slot: 'B',
    tab: 'response',
    conditionsOpen: false,
    panelOpen: false,
    rate: 30,
    endOffsetMs: -333.75,
    windowS: 2,
    b: { initialMag: 2 },
    target: { hip: null, magnitude: 6.5 },
    previousObserver: null,
  })
  expect(read(recovery(trial.entry), studies.recovery).ok).toBe(true)
  expect(eye.history).toBe(history)
  const parked = eye.save(30)
  ui.recoveryMode = false
  view.fov = 34
  ui.utcMs = trial.entry.utcMs
  eye.initialize()
  expect(captureStudies(ui, eye, view, 0.1, parked, saved.endOffsetMs)).toEqual(studies)
  wind.eastMS = 85
  expect(studies.train?.settings.wind[1].eastMS).toBe(-12)
  ui.clearTrain()
  expect(ui.parkedTrain).toBeNull()
  expect(ui.trainPanelOpen).toBeNull()
  ui.selected = flights.bright.entry
  expect(captureStudies(ui, eye, view, 1, parked, 60000)).toEqual({ train: null, recovery: null })
})

it('captures queued, pending and failed observer requests without flushing or inheriting another slot', async () => {
  let now = 0
  vi.spyOn(performance, 'now').mockImplementation(() => ++now)
  const { ui, eye, view, hold, fail } = setup()
  ui.recoveryMode = true
  eye.initialize()
  await nextTick()
  await vi.runAllTimersAsync()
  const readStudy = () => captureStudies(ui, eye, view, 1, null, 0).recovery!
  const before = eye.history
  const settings = eye.settings
  const gaze = { azimuthDeg: 212.625, altitudeDeg: 26 }
  eye.adjust({ gaze, strength: 2 })
  const queued = readStudy()
  expect(queued.previousObserver).toEqual(settings)
  expect(queued.a.gaze).toEqual(gaze)
  expect(queued.a.gaze).not.toBe(gaze)
  await nextTick()
  const timers = vi.getTimerCount()
  const calls = hold.mock.calls.length
  expect(eye.updating).toBe(true)
  expect(readStudy()).toEqual(queued)
  expect(vi.getTimerCount()).toBe(timers)
  expect(hold).toHaveBeenCalledTimes(calls)
  expect(eye.history).toBe(before)
  fail()
  await vi.runAllTimersAsync()
  expect(eye.failed).toBe(true)
  expect(readStudy()).toEqual(queued)
  expect(eye.history).toBe(before)
  eye.slot = 'B'
  expect(readStudy().previousObserver).toBeNull()
  await nextTick()
  expect(eye.failed).toBe(true)
  expect(readStudy().previousObserver).toBeNull()
})
