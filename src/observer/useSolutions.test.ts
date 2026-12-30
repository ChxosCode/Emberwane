import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { shallowRef } from 'vue'
import { guideScenario } from '../../e2e/fixtures/guideScenario'
import { sampleFlight } from '../persistence/flightFixture'
import { flightCompatibility, type FlightState } from '../persistence/flight'
import { WGS84 } from '../astronomy/earth'
import { createArrivals, entryRegion, ENTRY_KM } from '../simulation/arrivals'
import { compositionProfiles } from '../simulation/composition'
import { geminidShower, prepareShower, showerKey } from '../simulation/showers'
import { numericalOnlyShower, testEpoch, testShower, testSite } from '../simulation/showers/fixture'
import { LIGHT_HISTORY_MS } from '../simulation/flights/exposure'
import { emissionProfiles } from '../simulation/emission'
import { breakupDefaults } from '../simulation/fragmentation/settings'
import { resolveMaterial } from '../simulation/materials'
import { solveTrace } from '../simulation/solutions'
import {
  initialExperiment,
  useSolutions,
  type Calculation,
  type CalculationResult,
} from './useSolutions'
import { defaultTrain, windProfiles } from '../simulation/trains'
import { useExperimentHistory } from './experimentHistory'
import { initialView } from './view'
import { useFlightInspection } from './useFlightInspection'
import { prepareFlight } from './prepareFlight'

// Keep actual Vue reactivity. Only capture the lifecycle callback since
// this Node test has no component instance or rendering environment.
const unmount = vi.hoisted(() => vi.fn<(cleanup: () => void) => void>())
vi.mock('vue', async (importOriginal) => ({
  ...(await importOriginal<typeof import('vue')>()),
  onBeforeUnmount: unmount,
}))

const workers: TestWorker[] = []
class TestWorker {
  jobs: Calculation[] = []
  onmessage?: (event: { data: CalculationResult }) => void
  onerror?: () => void
  onmessageerror?: () => void
  terminated = false
  constructor() {
    workers.push(this)
  }
  postMessage(job: Calculation) {
    this.jobs.push(structuredClone(job))
  }
  terminate() {
    this.terminated = true
  }
  fail(job = this.jobs.at(-1)!) {
    this.onmessage?.({ data: { serial: job.serial, error: 'Solver failed' } })
  }

  // The test controls when replies arrive. Use the same solver and
  // serializable payload as the real physics worker.
  reply(job = this.jobs.at(-1)!) {
    const { entry, model, serial, experiment, camo, shell, profile } = job
    const trace = solveTrace(entry, model, experiment, {
      camo,
      profile,
      ...(job.breakup ? { breakup: job.breakup } : {}),
      surfaceMassFraction: shell ? 0.25 : 1,
    })
    this.onmessage?.({ data: { serial, profile, showerKey: job.showerKey, trace } })
  }
}

const epoch = Date.UTC(2026, 11, 14, 8, 1, 26, 533)
const site = { latitudeDeg: 41.8781, longitudeDeg: -87.6298, elevationM: 180 }
const entries = createArrivals(837294).between(epoch, epoch + 60000, entryRegion(site, 150))
const first = entries[0]!
const second = entries[1]!
beforeEach(() => {
  vi.useFakeTimers()
  vi.stubGlobal('window', { setTimeout })
  vi.stubGlobal('Worker', TestWorker)
})
afterEach(() => {
  for (const [cleanup] of unmount.mock.calls) cleanup()
  unmount.mockClear()
  vi.useRealTimers()
  vi.unstubAllGlobals()
  workers.length = 0
})

describe('Physical request and response contracts', () => {
  it('survives a synchronous construction failure and can retry each comparison', () => {
    vi.stubGlobal(
      'Worker',
      class {
        constructor() {
          throw new Error('Unavailable')
        }
      },
    )
    const ui = useSolutions()
    ui.load(first, 'thermal')
    expect(ui.errors.value.thermal).toContain('worker')
    expect(ui.pending.value).toEqual([])
    vi.stubGlobal('Worker', TestWorker)
    ui.request('thermal')
    workers[0]!.reply()
    expect(ui.active.value?.model).toBe('thermal')
  })
  it.each(['shell', 'breakup', 'profile', 'revision', 'velocity'] as const)(
    'checks the requested %s before mutating active results',
    (field) => {
      const ui = useSolutions()
      ui.load(first, 'thermal')
      const worker = workers[0]!
      const job = worker.jobs[0]!
      const trace = solveTrace(
        first,
        'thermal',
        undefined,
        field === 'shell'
          ? { surfaceMassFraction: 0.25 }
          : field === 'breakup'
            ? { breakup: breakupDefaults('dust') }
            : {},
      )
      worker.onmessage!({
        data: {
          serial: job.serial,
          profile: field === 'profile' ? 'mixture' : job.profile,
          showerKey: field === 'revision' ? 'GEM.1.2' : job.showerKey,
          trace:
            field === 'velocity' ? { ...trace, entry: { ...trace.entry, relativeKmS: 0 } } : trace,
        },
      })
      expect(ui.active.value).toBeNull()
      expect(ui.errors.value.thermal).toContain('read')
      expect(ui.appliedThermal.value).toBeNull()
      expect(ui.pending.value).toEqual(['classical'])
    },
  )
  it('distinguishes an actionable step limit from a recoverable interruption', () => {
    const ui = useSolutions()
    ui.load(first)
    const worker = workers[0]!
    worker.reply()
    worker.reply()
    ui.experiment(initialExperiment(first), breakupDefaults('erosion'))
    vi.advanceTimersByTime(65)
    worker.onmessage!({
      data: { serial: worker.jobs.at(-1)!.serial, error: 'Limit', issue: 'step-limit' },
    })
    expect(ui.atSolverLimit('experiment')).toBe(true)
    expect(ui.errors.value.experiment).toMatch(/fewer mass bins/)
    ui.editBreakup(null)
    vi.advanceTimersByTime(65)
    worker.fail()
    expect(ui.atSolverLimit('experiment')).toBe(false)
    expect(ui.trialStatus.value).toBe('failed')
  })
  it('rejects a complete trajectory for another experiment even with the live serial', () => {
    const ui = useSolutions()
    ui.load(first)
    const worker = workers[0]!
    worker.reply()
    worker.reply()
    const previous = { ...initialExperiment(first), massMg: 222 }
    ui.experiment(previous)
    vi.advanceTimersByTime(65)
    worker.reply()
    ui.experiment({ ...previous, massMg: 333 })
    vi.advanceTimersByTime(65)
    const job = worker.jobs.at(-1)!
    worker.onmessage!({ data: { ...job, trace: solveTrace(first, 'experiment', previous) } })
    expect(ui.trialStatus.value).toBe('failed')
    expect(ui.active.value).toBeNull()
    expect(ui.lastSuccessfulTrial.value).toEqual(previous)
    expect(ui.trial.value?.massMg).toBe(333)
  })

  it('does not label a GMN trace as CAMO or retain it under the CAMO cache key', () => {
    const ui = useSolutions()
    ui.load(first, 'thermal')
    const worker = workers[0]!
    worker.reply()
    worker.reply()
    const old = ui.active.value
    ui.camo.value = true
    ui.request('thermal')
    const job = worker.jobs.at(-1)!
    worker.onmessage!({ data: { ...job, trace: solveTrace(first, 'thermal') } })
    expect(ui.active.value).toBe(old)
    expect(ui.appliedThermal.value?.camo).toBe(false)
    expect(ui.activeBlocked.value).toBe(true)
    ui.request('thermal')
    expect(ui.pending.value).toEqual(['thermal'])
  })

  it('does not install a nonfinite trajectory or leave a pending calculation', () => {
    const ui = useSolutions()
    ui.load(first, 'thermal')
    const worker = workers[0]!
    const trace = solveTrace(first, 'thermal')
    trace.knots[0] = NaN
    worker.onmessage!({ data: { ...worker.jobs[0]!, trace } })
    expect(ui.active.value).toBeNull()
    expect(ui.pending.value).toEqual(['classical'])
    expect(ui.errors.value.thermal).toContain('read')
    ui.load(first, 'thermal')
    expect(ui.pending.value).toContain('thermal')
  })

  it('retires superseded trials only when the new edit is eligible and honors a later model selection', () => {
    const ui = useSolutions()
    ui.load(first)
    const old = workers[0]!
    old.reply()
    old.reply()
    ui.experiment({ ...initialExperiment(first), massMg: 123 })
    vi.advanceTimersByTime(65)
    ui.experiment({ ...initialExperiment(first), massMg: 456 })
    ui.activate('classical')
    vi.advanceTimersByTime(64)
    expect(old.terminated).toBe(false)
    vi.advanceTimersByTime(1)
    expect(old.terminated).toBe(true)
    const next = workers[1]!
    expect(next.jobs[0]?.experiment?.massMg).toBe(456)
    old.reply()
    expect(ui.trialStatus.value).toBe('calculating')
    next.reply()
    expect(ui.trialStatus.value).toBe('ready')
    expect(ui.current.value).toBe('classical')
  })
})

describe('Preparing a private Flight before workspace activation', () => {
  const scenario = guideScenario()
  const saved = sampleFlight(scenario, true)
  const previous = { experiment: { ...initialExperiment(first), massMg: 316 }, breakup: null }
  const edit = {
    model: 'experiment',
    trial: { ...previous.experiment, massMg: 322 },
    previous: { trial: previous, thermal: saved.settings },
  } as const
  function prepare(changes: Partial<FlightState> = {}, controller = new AbortController()) {
    const state = { ...saved, ...changes }
    const flight = { ...state, compatibility: flightCompatibility(scenario, state) }
    return prepareFlight(
      scenario,
      { flight, train: null, recovery: null, drafts: [] },
      controller.signal,
    )
  }

  it('installs solved results once and rejects a different physical request before clearing', async () => {
    const prepared = prepare(edit)
    const worker = workers[0]!
    worker.reply()
    worker.reply()
    worker.reply()
    const result = await prepared
    expect(worker.terminated).toBe(true)
    expect(result.active?.experiment).toEqual(edit.trial)
    const ui = useSolutions()
    ui.load(result.entry, scenario.sky.model, result.profile, undefined, result.request, result)
    expect(ui.active.value).toBe(result.active)
    expect(ui.lastSuccessfulTrial.value).toEqual(edit.trial)
    expect(ui.pending.value).toEqual([])
    expect(workers).toHaveLength(1)
    const changed = { ...result.request, trial: previous.experiment }
    expect(() =>
      ui.load(result.entry, scenario.sky.model, result.profile, undefined, changed, result),
    ).toThrow(/no longer matches/)
    expect(ui.active.value).toBe(result.active)
    worker.fail()
    expect(ui.trialStatus.value).toBe('ready')
  })

  it('reopens a failed trial, permits a manual retry and restores the prior mass', async () => {
    const prepared = prepare(edit)
    const worker = workers[0]!
    worker.fail()
    worker.reply()
    worker.reply()
    const result = await prepared
    expect(worker.jobs.filter((job) => job.model === 'experiment')).toHaveLength(1)
    expect(result.active).toBeNull()
    const ui = useSolutions()
    ui.load(result.entry, scenario.sky.model, result.profile, undefined, result.request, result)
    expect(ui.activeBlocked.value).toBe(true)
    expect(ui.errors.value.experiment).toBe('Solver failed')
    expect(ui.trial.value?.massMg).toBe(322)
    expect(ui.lastSuccessfulTrial.value?.massMg).toBe(316)
    ui.retryTrial()
    const next = workers[1]!
    expect(next.jobs.at(-1)?.experiment?.massMg).toBe(322)
    next.fail()
    ui.restorePreviousTrial()
    vi.advanceTimersByTime(65)
    expect(next.jobs.at(-1)?.experiment?.massMg).toBe(316)
    next.reply()
    expect(ui.active.value?.experiment?.massMg).toBe(316)
    expect(ui.activeBlocked.value).toBe(false)
  })

  it('rebuilds a stale Thermal preview without relabeling it as the failed edit', async () => {
    const prepared = prepare({
      settings: { camo: true, shell: false },
      previous: { trial: null, thermal: saved.settings },
    })
    const worker = workers[0]!
    worker.fail()
    worker.reply()
    await vi.advanceTimersByTimeAsync(0)
    expect(worker.jobs.map((job) => [job.model, job.camo])).toEqual([
      ['thermal', true],
      ['classical', false],
      ['thermal', false],
    ])
    worker.reply()
    const result = await prepared
    const ui = useSolutions()
    ui.load(result.entry, scenario.sky.model, result.profile, undefined, result.request, result)
    expect(ui.errors.value.thermal).toBe('Solver failed')
    expect(ui.active.value?.model).toBe('thermal')
    expect(ui.appliedThermal.value).toEqual(saved.settings)
    expect(ui.camo.value).toBe(true)
    expect(ui.activeBlocked.value).toBe(true)
    ui.revertThermal()
    expect(ui.activeBlocked.value).toBe(false)
    expect(ui.errors.value.thermal).toBeUndefined()
    expect(workers).toHaveLength(1)
  })

  it('allows an unrelated model failure but refuses missing required comparisons and components', async () => {
    for (const comparison of [false, true]) {
      const prepared = prepare({ compare: comparison })
      const worker = workers.at(-1)!
      worker.reply()
      worker.fail()
      if (comparison) await expect(prepared).rejects.toThrow('Solver failed')
      else expect((await prepared).active?.model).toBe('thermal')
      expect(worker.terminated).toBe(true)
    }
    const missing = prepare({ componentId: saved.entry.id + '/dust/1/1' })
    workers.at(-1)!.reply()
    workers.at(-1)!.reply()
    await expect(missing).rejects.toThrow(/component/)
  })

  it('protects a previously successful trial when its required result cannot be rebuilt', async () => {
    const prepared = prepare({ ...edit, trial: previous.experiment })
    workers[0]!.fail()
    workers[0]!.reply()
    workers[0]!.reply()
    await expect(prepared).rejects.toThrow('Solver failed')
  })

  it('keeps a valid trial independent of a failed, unselected Thermal preview', async () => {
    const prepared = prepare(edit)
    workers[0]!.reply()
    workers[0]!.fail()
    workers[0]!.reply()
    const result = await prepared
    expect(result.active?.experiment).toEqual(edit.trial)
    expect(result.failures.thermal?.message).toBe('Solver failed')
    expect(result.appliedThermal).toBeNull()
  })

  it.each(['abort', 'stall'])(
    'retires the detached worker on %s and ignores late replies',
    async (mode) => {
      const controller = new AbortController()
      const prepared = prepare(edit, controller)
      const worker = workers[0]!
      if (mode === 'abort') {
        controller.abort()
        await expect(prepared).rejects.toMatchObject({ name: 'AbortError' })
      } else {
        vi.advanceTimersByTime(30000)
        await expect(prepared).rejects.toThrow(/stopped responding/)
      }
      expect(worker.terminated).toBe(true)
      worker.reply()
      expect(worker.jobs).toHaveLength(1)
      expect(vi.getTimerCount()).toBe(0)
    },
  )
})

describe('Restoring the last edited meteor', () => {
  it('recognizes undo to the selected particle and to a prepared example after restore', () => {
    const ui = useFlightInspection()
    const history = useExperimentHistory(ui)
    ui.structure = 'erosion'
    ui.select(first, true)
    history.begin()
    const physical = initialExperiment(first)
    ui.experiment({ ...physical, massMg: 316 }, null)
    expect(history.changed()).toBe(true)
    ui.experiment(physical)
    expect(history.changed()).toBe(true)
    ui.resetBreakup()
    expect(history.changed()).toBe(false)
    ui.select(second, true)
    history.begin()
    expect(ui.trial).toBeNull()
    ui.experiment(initialExperiment(second))
    expect(history.changed()).toBe(false)

    // A generated trial is the starting point of its guided example.
    const guided = { ...initialExperiment(second), massMg: 1e6 }
    ui.experiment(guided)
    history.begin()
    ui.experiment({ ...guided, massMg: 800 })
    history.remember(second.utcMs, initialView, null, 0)
    ui.dismiss()
    history.apply(history.last.value!)
    expect(history.changed()).toBe(true)
    ui.experiment(guided)
    expect(history.changed()).toBe(false)
  })

  it('swaps two edited meteors, preserving each original comparison independently', () => {
    const ui = useFlightInspection()
    const history = useExperimentHistory(ui)
    ui.select(first, true)
    history.begin()
    ui.editExposure({ shutterMs: 16 })
    history.remember(first.utcMs, initialView, null, 0)
    const saved = history.last.value!
    ui.select(second, true)
    history.begin()
    ui.editExposure({ shutterMs: 35 })
    history.remember(second.utcMs, initialView, null, 0)
    history.apply(saved)
    expect(history.last.value?.entry.id).toBe(second.id)
    expect(history.changed()).toBe(true)
    const other = history.last.value!
    history.remember(first.utcMs, initialView, null, 0)
    history.apply(other)
    expect(history.last.value?.entry.id).toBe(first.id)
    expect(ui.appearance.exposure.shutterMs).toBe(35)
    expect(history.changed()).toBe(true)
    ui.editExposure({ shutterMs: 16 })
    expect(history.changed()).toBe(false)
  })

  it.each([false, true])(
    'keeps the original exposure baseline even after another entry (dismissed %s)',
    (dismissed) => {
      const ui = useFlightInspection()
      const history = useExperimentHistory(ui)
      ui.select(first, true)
      history.begin()
      ui.editExposure({ shutterMs: 16 })
      history.remember(first.utcMs, initialView, null, 0)
      const saved = history.last.value!
      ui.select(second, true)
      history.begin()
      expect(ui.appearance.exposure.shutterMs).toBe(16)
      expect(history.changed()).toBe(false)
      if (dismissed) ui.dismiss()
      history.apply(saved)
      expect(ui.selected?.id).toBe(first.id)
      expect(ui.appearance.exposure.shutterMs).toBe(16)
      expect(history.changed()).toBe(true)
      history.remember(first.utcMs, initialView, null, 0)
      expect(history.last.value?.entry.id).toBe(first.id)
      history.apply(history.last.value!)
      ui.resetAppearance()
      expect(history.changed()).toBe(false)
      history.remember(first.utcMs, initialView, null, 0)
      expect(history.last.value).toBeNull()
    },
  )

  it.each([false, true])(
    'restores a requested Thermal option once (failed %s) and keeps the previous configuration',
    (failed) => {
      const ui = useFlightInspection()
      const history = useExperimentHistory(ui)
      ui.skyModel = 'thermal'
      ui.select(first, true)
      history.begin()
      const worker = workers[0]!
      worker.reply()
      worker.reply()
      const skyPeak = ui.selectedFlight!.peakMs
      ui.camo = true
      ui.request('thermal')
      worker.reply()
      ui.shell = true
      ui.request('thermal')
      if (failed) worker.fail()
      history.remember(first.utcMs, initialView, null, 0)
      const saved = history.last.value!
      expect(saved.settings).toMatchObject({ camo: true, shell: true })
      ui.dismiss()
      // A fresh inspector simulates a cold or evicted trajectory cache.
      const fresh = useFlightInspection()
      fresh.skyModel = 'thermal'
      const cold = useExperimentHistory(fresh)
      cold.apply(saved)
      const owner = workers.at(-1)!
      expect(owner.jobs).toHaveLength(1)
      expect(owner.jobs[0]).toMatchObject({ model: 'thermal', camo: true, shell: true })
      expect(fresh.selectedFlight?.peakMs).toBe(skyPeak)
      expect(fresh.appliedThermal).toBeNull()
      expect(cold.restorationPending(saved)).toBe(true)
      owner.fail()
      expect(cold.restorationPending(saved)).toBe(false)
      expect(cold.restorationFailure(saved)).toBe('thermal')
      expect(fresh.canRevertThermal).toBe(true)
      expect(fresh.canStudy).toBe(false)
      owner.reply()
      fresh.revertThermal()
      expect(owner.jobs.at(-1)).toMatchObject({ model: 'thermal', camo: true, shell: false })
      owner.reply()
      expect(fresh.appliedThermal).toEqual({ camo: true, shell: false })
      expect(fresh.selectedFlight?.peakMs).toBe(skyPeak)
      expect(fresh.canStudy).toBe(true)
      // A warm restore can use the matching last result while the request runs.
      history.apply(saved)
      expect(ui.appliedThermal).toEqual({ camo: true, shell: false })
      expect(ui.thermalUnapplied).toBe(true)
      expect(ui.canStudy).toBe(false)
      const warm = worker.terminated ? workers.at(-1)! : worker
      warm.reply()
      expect(history.restorationFailure(saved)).toBeNull()
      expect(ui.appliedThermal).toEqual({ camo: true, shell: true })
      expect(ui.selectedFlight?.peakMs).toBe(skyPeak)
    },
  )

  it('retains independent physical and breakup inputs across repeated failures, without taking a manual selection', () => {
    const ui = useFlightInspection()
    const history = useExperimentHistory(ui)
    ui.select(first, true)
    history.begin()
    const worker = workers[0]!
    worker.reply()
    worker.reply()
    const good = { ...initialExperiment(first), massMg: 316 }
    const requested = { ...good, massMg: 322 }
    const breakup = breakupDefaults('erosion')
    ui.experiment(good, breakup)
    vi.runAllTimers()
    worker.reply()
    ui.experiment(requested, null)
    vi.runAllTimers()
    worker.fail()
    for (let i = 0; i < 2; i++) {
      history.remember(first.utcMs, initialView, null, 0)
      const saved = history.last.value!
      ui.dismiss()
      const count = worker.jobs.length
      history.apply(saved)
      vi.runAllTimers()
      expect(worker.jobs).toHaveLength(count + 1)
      expect(worker.jobs.at(-1)?.experiment).toEqual(requested)
      expect(worker.jobs.at(-1)?.breakup).toBeUndefined()
      expect(ui.trialStatus).toBe('calculating')
      expect(ui.active).toBeNull()
      worker.fail()
      expect(history.restorationFailure(saved)).toBe('experiment')
      expect(ui.lastSuccessfulTrial).toEqual(good)
      expect(ui.lastSuccessfulBreakup).toEqual(breakup)
    }
    ui.retryTrial()
    expect(worker.jobs.at(-1)?.experiment).toEqual(requested)
    worker.fail()
    ui.restorePreviousTrial()
    vi.runAllTimers()
    expect(worker.jobs.at(-1)).toMatchObject({ experiment: good, breakup })
    worker.reply()
    expect(ui.active?.experiment).toEqual(good)
    ui.activate('empirical')
    history.remember(first.utcMs, initialView, null, 0)
    history.apply(history.last.value!)
    expect(ui.current).toBe('empirical')
    ui.activate('classical')
    vi.runAllTimers()
    worker.reply()
    expect(ui.current).toBe('classical')
    expect(ui.trialStatus).toBe('ready')
  })

  it('requires an edited Thermal comparison while Empirical is selected, but ignores unrelated model failures', () => {
    const ui = useFlightInspection()
    const history = useExperimentHistory(ui)
    ui.select(first, true)
    history.begin()
    const worker = workers[0]!
    worker.reply()
    worker.fail()
    ui.camo = true
    ui.request('thermal')
    worker.fail()
    history.remember(first.utcMs, initialView, null, 0)
    const saved = history.last.value!
    history.apply(saved)
    expect(ui.current).toBe('empirical')
    expect(history.restorationPending(saved)).toBe(true)
    worker.fail()
    expect(history.restorationFailure(saved)).toBe('thermal')
    worker.fail()
    ui.request('thermal')
    worker.reply()
    expect(ui.errors.classical).toBeDefined()
    expect(history.restorationFailure(saved)).toBeNull()
  })

  it('preserves both lenses, breakup and wind as inputs across an unedited visit', () => {
    const ui = useFlightInspection()
    const history = useExperimentHistory(ui)
    ui.skyModel = 'thermal'
    ui.select(first, true)
    history.begin()
    const fragment = breakupDefaults('split')
    ui.experiment({ ...initialExperiment(first), massMg: 1200 }, fragment)
    ui.editFlash({ mode: 'physical' })
    ui.editSurface({ tiltDeg: 45 })
    ui.appearanceSlot = 'B'
    ui.editExposure({ shutterMs: 16 })
    ui.trainEnabled = true
    ui.editTrain({ wind: windProfiles.east })
    ui.trainTarget = 'brightest'
    ui.trainZoom = true
    const stamp = first.utcMs + 874
    history.remember(stamp, initialView, null, 2300)
    const saved = history.last.value!
    expect(saved.utcMs).toBe(stamp)
    expect(saved.settings).not.toHaveProperty('trainRecord')
    expect(saved.settings).not.toHaveProperty('solutions')
    ui.select(second, true)
    history.begin()
    history.remember(second.utcMs, initialView, null, 0)
    expect(history.last.value).toBe(saved)
    history.apply(saved)
    expect(history.last.value).toBeNull()
    expect(ui.trialStatus).toBe('calculating')
    expect(ui.trial?.massMg).toBe(1200)
    expect(ui.trialBreakup).toEqual(fragment)
    expect(ui.appearanceA.illumination.mode).toBe('physical')
    expect(ui.appearanceA.surface.tiltDeg).toBe(45)
    expect(ui.appearance.exposure.shutterMs).toBe(16)
    expect(ui.trainSettings.wind).toEqual(windProfiles.east)
    expect(ui.trainTarget).toBe('brightest')
    expect(ui.trainZoom).toBe(true)
  })
  it('keeps only the newest edit and forgets it on an explicit reset', () => {
    const ui = useFlightInspection(() => history.clear())
    const history = useExperimentHistory(ui)
    for (const entry of [first, second]) {
      ui.select(entry, true)
      history.begin()
      ui.editBreakup(breakupDefaults('erosion'))
      history.remember(entry.utcMs, initialView, null, 0)
      expect(history.last.value?.entry.id).toBe(entry.id)
    }
    ui.resetTrial()
    history.remember(second.utcMs, initialView, null, 0)
    expect(history.last.value).toBeNull()
  })
})

describe('Shower-aware flight inspection', () => {
  const sample = createArrivals(837294, testShower).between(
    testEpoch,
    testEpoch + 300000,
    entryRegion(testSite, 150),
  )
  const slow = sample.find((e) => e.populationId === 'slow')!
  const fast = sample.find((e) => e.populationId === 'fast')!

  it('uses the population breakup when comparing Thermal in an Empirical observation', () => {
    const shower = prepareShower({
      ...testShower,
      calibrationVersion: 9,
      populations: testShower.populations.map((p) =>
        p.id === 'fast' ? { ...p, defaults: { ...p.defaults, structure: 'split' as const } } : p,
      ),
    })
    const ui = useFlightInspection(undefined, shallowRef(shower))
    ui.select(fast, true)
    expect(ui.current).toBe('empirical')
    expect(workers[0]!.jobs[0]?.breakup?.mode).toBe('split')
    workers[0]!.reply()
    expect(workers[0]!.jobs[1]?.breakup).toBeUndefined()
    expect(ui.active?.system).toBeUndefined()
  })

  it('keeps original solutions available outside the physical trial editor limits', () => {
    const ui = useFlightInspection(undefined, shallowRef(testShower))
    ui.select({ ...slow, massMg: 0.009 }, true)
    expect(ui.active?.model).toBe('empirical')
    expect(ui.experimentReason).toMatch(/trial range/)
    ui.editBreakup(breakupDefaults('split'))
    expect(ui.trial).toBeNull()
    expect(ui.thermalReason).toBeNull()
  })

  it('distinguishes a dark atmospheric grazer from a missing calibration or solver failure', () => {
    const shower = prepareShower({
      ...testShower,
      calibrationVersion: 6,
      models: { ...testShower.models, classical: null, thermal: null },
    })
    const ui = useFlightInspection(undefined, shallowRef(shower))
    const grazer = {
      ...fast,
      positionEcefKm: { x: WGS84.equatorialRadiusKm + ENTRY_KM, y: 0, z: 0 },
      velocityEcefKmS: { x: 0, y: fast.relativeKmS, z: 0 },
      entryAngleDeg: 0,
    }
    ui.select(grazer, true)
    expect(ui.unsupportedReason('empirical')).toBeNull()
    expect(ui.current).toBe('empirical')
    expect(ui.empiricalDark).toBe(true)
    expect(ui.activeError).toBeUndefined()
    expect(ui.pending).toHaveLength(0)
    expect(workers).toHaveLength(0)
  })

  it('can inspect a calibrated population even when another lacks its empirical model', () => {
    const shower = prepareShower({
      ...testShower,
      calibrationVersion: 5,
      defaults: { ...testShower.defaults, model: 'thermal' },
      populations: testShower.populations.map((p) =>
        p.id === 'slow' ? { ...p, models: { empirical: null } } : p,
      ),
    })
    const ui = useFlightInspection(undefined, shallowRef(shower))
    expect(ui.unsupportedReason('empirical')).toMatch(/slow/)
    ui.select(fast, true)
    expect(ui.unsupportedReason('empirical')).toBeNull()
    expect(ui.solutions.map((s) => s.model)).toEqual(['empirical'])
    ui.activate('empirical')
    expect(ui.active?.entry.id).toBe(fast.id)
    ui.select(slow, true)
    expect(ui.unsupportedReason('empirical')).toMatch(/slow/)
    expect(ui.solutions).toHaveLength(0)
    expect(ui.current).toBe('thermal')
  })

  it('selects the declared numerical default without creating an empirical comparison', () => {
    const ui = useFlightInspection(undefined, shallowRef(numericalOnlyShower))
    expect(ui.skyModel).toBe('thermal')
    ui.select(fast, true)
    expect(ui.unsupportedReason('empirical')).toMatch(/No empirical calibration/)
    expect(ui.empiricalDark).toBe(false)
    expect(ui.pending).toEqual(['thermal', 'classical'])
    const w = workers[0]!
    w.reply()
    w.reply()
    expect(ui.solutions.map((s) => s.model)).toEqual(['classical', 'thermal'])
    ui.activate('empirical')
    expect(ui.current).toBe('thermal')
    expect(() => ui.select(first, true)).toThrow(/another shower/)
    expect(ui.selected).toBe(fast)
  })

  it('never queues disabled calculations, including Thermal experiments and breakup edits', () => {
    const classical = prepareShower({
      ...testShower,
      calibrationVersion: 3,
      defaults: { ...testShower.defaults, model: 'classical' },
      models: { ...testShower.models, empirical: null, thermal: null },
    })
    const ui = useFlightInspection(undefined, shallowRef(classical))
    ui.select(slow, true)
    expect(ui.thermalReason).toMatch(/thermal/i)
    expect(ui.canCompare).toBe(false)
    expect(ui.canStudy).toBe(false)
    const w = workers[0]!
    w.reply()
    ui.request('thermal')
    ui.activate('thermal')
    ui.experiment(initialExperiment(slow))
    ui.editBreakup(breakupDefaults('split'))
    vi.runAllTimers()
    expect(w.jobs.map((job) => job.model)).toEqual(['classical'])
    expect(ui.current).toBe('classical')
    expect(ui.trialStatus).toBe('idle')
    expect(ui.inventory).toBeNull()
  })

  it('resolves per-population material, breakup, spectrum and composition before user overrides', () => {
    const ui = useFlightInspection(undefined, shallowRef(numericalOnlyShower))
    ui.skySpectral = true
    ui.select(slow, true)
    expect(ui.resolvedProfile).toBe('mixture')
    expect(workers[0]!.jobs[0]!.profile).toBe('mixture')
    expect(ui.emissionSettings).toEqual(emissionProfiles.depleted)
    expect(ui.selectedEmission).toBe(ui.skyEmissionFor('slow'))
    expect(ui.skyEmission?.settings).toEqual(emissionProfiles.normal)
    ui.select(fast, true)
    expect(ui.resolvedStructure).toBe('mixed')
    expect(ui.emissionSettings).toEqual(emissionProfiles.normal)
    expect(ui.compositionSettings).toEqual(compositionProfiles.enriched)
    ui.compositionSettings = compositionProfiles.ci
    ui.emissionSettings = emissionProfiles.neutral
    ui.resetEmission()
    expect(ui.compositionSettings).toEqual(compositionProfiles.enriched)
    expect(ui.emissionSettings).toEqual(emissionProfiles.normal)
    ui.structure = 'intact'
    ui.profile = 'reference'
    ui.select(fast, true)
    expect(ui.resolvedStructure).toBe('intact')
    ui.select(slow, true)
    expect(ui.resolvedProfile).toBe('reference')
    expect(workers.at(-1)!.jobs[0]!.profile).toBe('reference')
  })

  it('invalidates completed and pending work when calibration changes with identical entry IDs', () => {
    const shower = shallowRef(numericalOnlyShower)
    const ui = useFlightInspection(undefined, shower)
    const history = useExperimentHistory(ui)
    ui.select(slow, true)
    const old = workers[0]!
    old.reply()
    expect(ui.active?.entry.id).toBe(slow.id)
    history.begin()
    ui.spectral = true
    history.remember(slow.utcMs, initialView, null, 0)
    const saved = history.last.value!
    expect(saved.showerKey).toBe(showerKey(numericalOnlyShower))
    expect(history.compatible(saved)).toBe(true)
    shower.value = prepareShower({ ...numericalOnlyShower, calibrationVersion: 4 })
    expect(old.terminated).toBe(true)
    expect(ui.selected).toBeNull()
    ui.select(slow, true)
    expect(history.compatible(saved)).toBe(false)
    history.apply(saved)
    expect(ui.spectral).toBe(false)
    expect(ui.active).toBeNull()
    expect(workers[1]!.jobs[0]!.showerKey).toBe(showerKey(shower.value))
    old.reply()
    expect(ui.solutions).toHaveLength(0)
    workers[1]!.reply()
    expect(ui.active?.entry.id).toBe(slow.id)
    shower.value = geminidShower
    expect(ui.skyModel).toBe('empirical')
    expect(ui.profile).toBe('reference')
    expect(ui.selected).toBeNull()
    expect(history.compatible(saved)).toBe(false)
  })
})

describe('Selected-flight worker queue', () => {
  it('keeps a single opt-in atmospheric history through camera, component and wind changes', () => {
    const session = useFlightInspection()
    session.skyModel = 'thermal'
    session.structure = 'erosion'
    session.select(first, true)
    const worker = workers[0]!
    worker.reply()
    worker.reply()
    const jobs = worker.jobs.length
    const stop = session.stop
    expect(session.trainRecord).toBeNull()
    session.trainEnabled = session.trainMode = true
    const record = session.trainRecord!
    expect(record.branchIds.length).toBeGreaterThan(1)
    expect(session.stop).toBe(record.endMs + 900000)
    expect(session.cursor(session.stop)).toEqual({ utcMs: session.stop, finished: true })
    session.loop = true
    expect(session.cursor(session.stop + 200)).toEqual({
      utcMs: session.start + 200,
      finished: false,
    })
    session.componentId = record.branchIds[1]!
    session.editTrain({ wind: windProfiles.east, ozone: 2 })
    session.trainTarget = 'brightest'
    session.editExposure({ shutterMs: 0 })
    session.enhanced = true
    expect(session.trainRecord).toBe(record)
    session.trainMode = false
    expect(session.stop).toBe(stop)
    session.compositionSettings = {
      ...session.compositionSettings,
      preferences: { ...session.compositionSettings.preferences, sodium: 4 },
    }
    expect(session.trainRecord).not.toBe(record)
    expect(session.trainRecord!.branchIds).toEqual(record.branchIds)
    session.activate('classical')
    expect(session.trainRecord).toBeNull()
    session.activate('thermal')
    expect(session.trainSettings.wind).toBe(windProfiles.east)
    expect(session.trainRecord!.entryId).toBe(first.id)
    expect(worker.jobs).toHaveLength(jobs)
    session.select(second, true)
    expect(session.trainRecord).toBeNull()
    expect(session.trainEnabled).toBe(false)
    expect(session.trainSettings).toBe(defaultTrain)
  })

  it('resolves inventories only for the selected thermal history without requesting new trajectories', () => {
    const session = useFlightInspection()
    session.skyModel = 'thermal'
    session.structure = 'split'
    session.select(first, true)
    const worker = workers[0]!
    worker.reply()
    worker.reply()
    const jobs = worker.jobs.length
    const original = session.active!
    const prior = session.inventory!
    for (const tab of ['composition', 'evolution', 'spectrum'] as const) {
      session.setEmissionTab(tab)
      expect(session.useMaterial).toBe(false)
      expect(session.spectral).toBe(false)
      expect(session.elementMetric).toBeNull()
    }
    session.chooseElements('fraction')
    expect(session.selectedEmission).toBeNull()
    session.setSource(true)
    expect(session.useMaterial).toBe(true)
    session.compositionSettings = {
      ...session.compositionSettings,
      preferences: { sodium: 4, magnesium: 1, iron: 1, other: 1 },
    }
    expect(session.active).toBe(original)
    expect(session.inventory).not.toBe(prior)
    const inventory = session.inventory!
    const light = session.materialEmission!
    const branch = original.system!.branches[1]!
    session.componentId = branch.id
    session.utcMs = branch.peakMs
    expect(session.inventory).toBe(inventory)
    expect(session.selectedEmission).toBe(light)
    expect(session.elementGraph?.branchId).toBe(branch.id)
    session.activate('classical')
    expect(session.inventory).toBeNull()
    expect(session.elementGraph).toBeNull()
    expect(session.selectedEmission).toBe(session.emission)
    session.activate('thermal')
    expect(session.inventory?.settings.preferences.sodium).toEqual(4)
    expect(session.componentId).toBe('')
    vi.runAllTimers()
    expect(worker.jobs).toHaveLength(jobs)
    session.experiment({ ...initialExperiment(first), massMg: 200 })
    vi.runAllTimers()
    worker.reply()
    expect(session.inventory?.initialMg.sodium).toBeCloseTo(1.0096, 10)
    expect(session.inventory?.solution).toBe(session.active)
    session.resetTrial()
    expect(session.inventory?.solution).toBe(original)
    session.select(second, true)
    expect(session.elementMetric).toBeNull()
    expect(session.useMaterial).toBe(false)
    expect(session.compositionSettings.preferences.sodium).toBe(1)
  })

  it('keeps color edits local and reuses trajectories across display changes', () => {
    const session = useFlightInspection()
    expect(session.skyEmission).toBeUndefined()
    session.skySpectral = true
    session.skyModel = 'thermal'
    session.select(first, true)
    const worker = workers[0]!
    worker.reply()
    worker.reply()
    const physical = session.active!
    const jobs = worker.jobs.length
    expect(session.selectedEmission).toBe(session.skyEmission)
    session.spectral = false
    expect(session.selectedEmission).toBeNull()
    session.emissionSettings = { ...emissionProfiles.normal, evolution: true }
    session.spectral = true
    expect(session.selectedEmission?.settings).toEqual(session.emissionSettings)
    expect(session.skyEmission?.settings).toEqual(emissionProfiles.geminid)
    session.activate('classical')
    expect(session.selectedEmission?.settings.evolution).toBe(true)
    session.activate('thermal')
    expect(session.active).toBe(physical)
    vi.runAllTimers()
    expect(worker.jobs).toHaveLength(jobs)
    session.select(second, true)
    expect(session.selectedEmission).toBe(session.skyEmission)
    session.emissionSettings = emissionProfiles.depleted
    session.resetEmission()
    expect(session.selectedEmission).toBe(session.skyEmission)
    session.spectral = false
    session.dismiss()
    expect(session.skyEmission?.settings).toEqual(emissionProfiles.geminid)
  })

  it('keys thermal solutions by structural settings and keeps the original through component trials', () => {
    const session = useFlightInspection()
    session.skyModel = 'thermal'
    session.structure = 'split'
    session.select(first, true)
    const w = workers[0]!
    w.reply()
    w.reply()
    const root = session.active!
    const child = root.system!.branches[1]!
    session.componentId = child.id
    expect(session.subject?.onsetMs).toBe(child.startMs)
    expect(session.active).toBe(root)
    expect(session.subject?.system).toBeUndefined()
    session.experiment(initialExperiment(first))
    vi.runAllTimers()
    expect(w.jobs.at(-1)?.breakup?.mode).toBe('split')
    w.reply()
    expect(session.active?.system?.branches.map((b) => b.id)).toEqual(
      root.system?.branches.map((b) => b.id),
    )
    expect(session.componentId).toBe('')
    session.editBreakup(null)
    vi.runAllTimers()
    w.reply()
    expect(session.active?.system).toBeUndefined()
    session.resetTrial()
    expect(session.active).toBe(root)
    session.dismiss()
    session.structure = 'intact'
    session.select(first, true)
    expect(session.active).toBeNull()
    w.reply()
    expect(session.active!.system).toBeUndefined()
    session.dismiss()
    session.structure = 'split'
    session.select(first, true)
    expect(session.active).toBe(root)
  })
  it('isolates identical entry IDs by material revision and inherits the resolved trial inputs', () => {
    const session = useFlightInspection()
    session.skyModel = 'thermal'
    const times: number[] = []
    for (const profile of ['reference', 'variable', 'mixture'] as const) {
      session.profile = profile
      session.select(first, true)
      const w = workers[0]!
      expect(w.jobs.at(-1)?.profile).toBe(profile)
      w.reply()
      w.reply()
      const density = resolveMaterial(first, profile).thermal.bulkDensityKgM3
      expect(session.material?.thermal.bulkDensityKgM3).toBe(density)
      for (const s of session.solutions.filter((s) => s.model !== 'empirical'))
        expect(s.densityKgM3).toBe(density)
      times.push(session.active!.peakMs)
      const original = session.active
      const defaults = initialExperiment(first, profile)
      expect(defaults.densityKgM3).toBe(density)
      session.experiment({ ...defaults, efficiencyPercent: 1.4 })
      vi.runAllTimers()
      w.reply()
      expect(session.active?.densityKgM3).toBe(density)
      expect(session.active?.peakIntensity).toBeCloseTo(2 * original!.peakIntensity, 8)
      session.resetTrial()
      expect(session.active).toBe(original)
      session.dismiss()
    }
    expect(new Set(times).size).toBe(3)
    const count = workers[0]!.jobs.length
    session.profile = 'reference'
    session.select(first, true)
    expect(session.active!.peakMs).toEqual(times[0])
    expect(workers[0]!.jobs).toHaveLength(count)
  })

  it.each(['classical', 'thermal'] as const)(
    'starts with %s when the sky is numerical and preserves the original timeline peak',
    (model) => {
      const session = useFlightInspection()
      session.skyModel = model
      session.select(first, true)
      expect(session.active).toBeNull()
      const worker = workers[0]!
      expect(worker.jobs[0]?.model).toBe(model)
      worker.reply()
      const initial = session.active!
      expect(initial.model).toBe(model)
      worker.reply()
      session.activate('empirical')
      expect(session.selectedFlight?.peakMs).toBe(initial.peakMs)
      session.camo = true
      session.request('thermal')
      worker.reply()
      expect(session.selectedFlight?.peakMs).toBe(initial.peakMs)
      session.dismiss()
      expect(session.selectedFlight).toBeNull()
      expect(session.skyModel).toBe(model)
    },
  )

  it('preserves a manual model choice made while an experimental solve is running', () => {
    const api = useSolutions()
    api.load(first)
    const worker = workers[0]!
    worker.reply()
    worker.reply()
    api.experiment({ ...initialExperiment(first), densityKgM3: 5000 })
    vi.runAllTimers()
    api.activate('classical')
    worker.reply()
    expect(api.current.value).toBe('classical')
    expect(api.solutions.value.at(-1)?.experiment?.densityKgM3).toBe(5000)
  })
  it('discards both late messages and late worker failures after selecting a different event', () => {
    const api = useSolutions()
    api.load(first)
    expect(api.active.value!.model).toBe('empirical')
    const abandoned = workers[0]!
    api.load(second)
    const owner = workers[1]!
    expect(abandoned.terminated).toBe(true)
    abandoned.reply()
    abandoned.onerror?.()
    expect(owner.terminated).toBe(false)
    expect(api.pending.value).toContain('thermal')
    expect(api.errors.value.thermal).toBeUndefined()
    expect(api.solutions.value).toHaveLength(1)
    owner.reply()
    owner.reply()
    expect(api.pending.value).toHaveLength(0)
    expect(api.solutions.value.map((s) => s.model)).toEqual(['empirical', 'classical', 'thermal'])
    expect(api.solutions.value.every((s) => s.entry.id === second.id)).toBe(true)
  })
  it('keys cached results by event, thermal convention and shell, including a cache hit superseding a pending job', () => {
    const api = useSolutions()
    api.load(first)
    const worker = workers[0]!
    worker.reply()
    worker.reply()
    api.current.value = 'thermal'
    const base = api.active.value
    expect(base?.photometry.id).toBe('gmn')
    api.camo.value = true
    api.request('thermal')
    expect(api.active.value).toBe(base)
    expect(worker.jobs.at(-1)!.camo).toBe(true)
    worker.reply()
    const camo = api.active.value!
    expect(camo.photometry.id).toBe('camo')
    api.shell.value = true
    api.request('thermal')
    expect(worker.jobs.at(-1)!.shell).toBe(true)
    const requests = worker.jobs.length
    api.shell.value = false
    api.request('thermal')
    expect(api.active.value).toBe(camo)
    worker.reply()
    expect(api.active.value).toBe(camo)
    api.load(first)
    api.current.value = 'thermal'
    expect(api.active.value).toBe(base)
    expect(worker.jobs).toHaveLength(requests)
    expect(api.pending.value).toHaveLength(0)
  })
  it('rejects an interrupted thermal trace before caching it and runs the next model', () => {
    const ui = useSolutions()
    ui.load(first, 'thermal')
    const worker = workers[0]!
    const { serial } = worker.jobs[0]!
    worker.onmessage!({
      data: {
        ...worker.jobs[0]!,
        serial,
        trace: { ...solveTrace(first, 'thermal'), termination: 'step-limit' },
      },
    })
    expect(ui.active.value).toBeNull()
    expect(ui.appliedThermal.value).toBeNull()
    expect(ui.errors.value.thermal).toContain('step limit')
    expect(ui.pending.value).toEqual(['classical'])
    worker.reply()
    ui.request('thermal')
    expect(worker.jobs.at(-1)!.model).toBe('thermal')
    expect(ui.active.value).toBeNull()
    worker.reply()
    expect(ui.active.value?.model).toBe('thermal')
  })
  it('retains only the applied Thermal calibration and blocks dependent studies until retry or revert', () => {
    const ui = useFlightInspection()
    ui.skyModel = 'thermal'
    ui.select(first, true)
    const worker = workers[0]!
    worker.reply()
    worker.reply()
    const original = ui.active
    expect(ui.canStudy).toBe(true)
    ui.camo = true
    ui.request('thermal')
    expect(ui.active).toBe(original)
    expect(ui.thermalPreview).toContain('GMN · uniform')
    expect(ui.activeBlocked).toBe(true)
    expect(ui.canStudy).toBe(false)
    worker.fail()
    expect(ui.activeError).toBe('Solver failed')
    expect(ui.canStudy).toBe(false)
    ui.activate('classical')
    expect(ui.activationRevision).toBe(1)
    expect(ui.activeBlocked).toBe(false)
    ui.activate('thermal')
    expect(ui.current).toBe('classical')
    expect(ui.activationRevision).toBe(1)
    ui.request('thermal')
    worker.reply()
    expect(ui.current).toBe('classical')
    expect(ui.thermalUnapplied).toBe(false)
    expect(ui.appliedThermal).toEqual({ camo: true, shell: false })
    ui.activate('thermal')
    const successful = ui.active
    expect(successful?.photometry.id).toBe('camo')
    ui.shell = true
    ui.request('thermal')
    expect(ui.canStudy).toBe(false)
    ui.revertThermal()
    expect(ui.shell).toBe(false)
    expect(ui.camo).toBe(true)
    expect(ui.canStudy).toBe(true)
    expect(worker.terminated).toBe(true)
    worker.reply()
    expect(ui.active).toBe(successful)
    ui.resetOriginalModels()
    expect(ui.active).toBe(original)
    expect(ui.current).toBe('thermal')
    expect(ui.appliedThermal).toEqual({ camo: false, shell: false })
  })
  it('can revert behind another queued model without terminating unrelated work', () => {
    const ui = useFlightInspection()
    ui.skyModel = 'thermal'
    ui.select(first, true)
    const owner = workers[0]!
    owner.reply()
    ui.shell = true
    ui.request('thermal')
    expect(ui.pending).toEqual(['classical', 'thermal'])
    ui.revertThermal()
    expect(owner.terminated).toBe(false)
    expect(ui.pending).toEqual(['classical'])
    expect(ui.canStudy).toBe(true)
    owner.reply()
    expect(ui.pending).toEqual([])
  })
  it('survives decoding errors and malformed trajectories, ignoring late replies after retirement', () => {
    const ui = useFlightInspection()
    ui.skyModel = 'thermal'
    ui.select(first, true)
    const failed = workers[0]!
    failed.onmessageerror!()
    expect(failed.terminated).toBe(true)
    expect(ui.activeError).toContain('worker')
    const next = workers[1]!
    failed.reply()
    expect(next.terminated).toBe(false)
    next.reply()
    ui.request('thermal')
    const serial = next.jobs.at(-1)!.serial
    next.onmessage!({
      data: { ...next.jobs.at(-1)!, serial, trace: solveTrace(second, 'thermal') },
    })
    expect(next.terminated).toBe(true)
    expect(ui.pending).toEqual([])
    expect(ui.activeError).toContain('read')
    ui.request('thermal')
    workers[2]!.reply()
    expect(ui.active?.entry.id).toBe(first.id)
    expect(ui.activeError).toBeUndefined()
  })
  it('offers a fresh worker for a stalled calculation and continues queued work on cancellation', () => {
    const api = useSolutions()
    api.load(first)
    const original = workers[0]!
    vi.advanceTimersByTime(249)
    expect(api.calculationPhase.value).toBe('pending')
    vi.advanceTimersByTime(1)
    expect(api.calculationPhase.value).toBe('working')
    vi.advanceTimersByTime(7750)
    expect(api.calculationPhase.value).toBe('slow')
    vi.advanceTimersByTime(22000)
    expect(api.calculationPhase.value).toBe('stalled')
    expect(original.terminated).toBe(false)
    api.restartCalculation()
    const fresh = workers[1]!
    expect(original.terminated).toBe(true)
    expect(api.calculationPhase.value).toBe('pending')
    expect(fresh.jobs[0]?.serial).not.toBe(original.jobs[0]?.serial)
    original.reply()
    expect(api.calculationModel.value).toBe('thermal')
    api.cancelCalculation()
    expect(fresh.terminated).toBe(true)
    expect(api.errors.value.thermal).toMatch(/canceled/)
    expect(api.calculationModel.value).toBe('classical')
    workers[2]!.reply()
    expect(api.pending.value).toEqual([])
    expect(api.calculationPhase.value).toBe('idle')
    expect(api.solutions.value.map((s) => s.model)).toEqual(['empirical', 'classical'])
  })
  it('coalesces edits and never revives a superseded or reset experiment', () => {
    const api = useSolutions()
    api.load(first)
    const worker = workers[0]!
    worker.reply()
    worker.reply()
    const defaults = initialExperiment(first)
    api.experiment({ ...defaults, massMg: 2 })
    api.experiment({ ...defaults, massMg: 3 })
    expect(worker.jobs).toHaveLength(2)
    vi.runAllTimers()
    expect(worker.jobs).toHaveLength(3)
    expect(worker.jobs.at(-1)!.experiment?.massMg).toBe(3)
    api.experiment({ ...defaults, massMg: 4 })
    worker.reply()
    expect(api.solutions.value.some((s) => s.model === 'experiment')).toBe(false)
    vi.runAllTimers()
    worker.reply()
    expect(api.active.value?.experiment?.massMg).toBe(4)
    api.experiment({ ...defaults, massMg: 5 })
    vi.runAllTimers()
    expect(api.active.value).toBeNull()
    expect(api.lastSuccessfulTrial.value?.massMg).toBe(4)
    expect(api.trialStatus.value).toBe('calculating')
    api.resetTrial()
    worker.reply()
    expect(api.active.value?.model).toBe('thermal')
    expect(api.trial.value).toBeNull()
    expect(api.lastSuccessfulTrial.value).toBeNull()
    expect(api.trialStatus.value).toBe('idle')
    expect(api.pending.value).toHaveLength(0)
    expect(api.solutions.value.some((s) => s.model === 'experiment')).toBe(false)
  })
  it('withdraws a superseded experiment from every derived history and retries exactly its replacement', () => {
    const session = useFlightInspection()
    session.select(first, true)
    const worker = workers[0]!
    worker.reply()
    worker.reply()
    const original = initialExperiment(first)
    session.experiment(original)
    vi.runAllTimers()
    worker.reply()
    session.trainEnabled = true
    expect(session.trainRecord).not.toBeNull()
    const replacement = { ...original, massMg: 50 }
    const breakup = breakupDefaults('split')
    session.experiment(replacement, breakup)
    expect(session.trialStatus).toBe('calculating')
    expect(session.active).toBeNull()
    expect(session.trainRecord).toBeNull()
    expect(session.inventory).toBeNull()
    expect(session.thermal).toBeNull()
    expect(session.graphSolutions.some((s) => s.model === 'experiment')).toBe(false)
    vi.runAllTimers()
    const failed = worker.jobs.at(-1)!
    worker.fail()
    expect(session.trialStatus).toBe('failed')
    expect(session.errors.experiment).toBe('Solver failed')
    expect(session.active).toBeNull()
    expect(session.lastSuccessfulTrial).toEqual(original)
    session.retryTrial()
    expect(session.trialStatus).toBe('calculating')
    expect(worker.jobs.at(-1)).toEqual({ ...failed, serial: failed.serial + 1 })
    worker.reply(failed)
    expect(session.active).toBeNull()
    worker.reply()
    expect(session.trialStatus).toBe('ready')
    expect(session.active?.experiment).toEqual(replacement)
    expect(session.active?.system?.settings).toEqual(breakup)
    expect(session.lastSuccessfulBreakup).toEqual(breakup)
    expect(session.errors.experiment).toBeUndefined()
    expect(session.trainRecord).not.toBeNull()
  })
  it('keeps exact small trial parameters available after a solver limit', () => {
    const ui = useSolutions()
    ui.load(first)
    const worker = workers[0]!
    worker.reply()
    worker.reply()
    const saved = { ...initialExperiment(first), massMg: 0.0223456789, densityKgM3: 100 }
    ui.experiment(saved)
    vi.runAllTimers()
    worker.reply()
    expect(ui.trialStatus.value).toBe('ready')
    const change = { ...saved, massMg: 0.01 }
    ui.experiment(change)
    vi.runAllTimers()
    const { serial } = worker.jobs.at(-1)!
    const trace = solveTrace(first, 'experiment', change)
    worker.onmessage!({
      data: { ...worker.jobs.at(-1)!, serial, trace: { ...trace, termination: 'time-limit' } },
    })
    expect(ui.errors.value.experiment).toContain('time limit')
    expect(ui.trialStatus.value).toBe('failed')
    expect(ui.lastSuccessfulTrial.value).toEqual(saved)
    expect(ui.active.value).toBeNull()
    ui.restorePreviousTrial()
    vi.runAllTimers()
    worker.reply()
    expect(ui.active.value?.experiment).toEqual(saved)
    expect(ui.trialStatus.value).toBe('ready')
  })
  it('restores matching physical and fragmentation inputs together after failure, scoped to one entry', () => {
    const onReset = vi.fn()
    const api = useSolutions(onReset)
    api.load(first)
    const worker = workers[0]!
    worker.reply()
    worker.reply()
    const saved = { ...initialExperiment(first), speedKmS: 40 }
    const breakup = breakupDefaults('split')
    api.experiment(saved, breakup)
    vi.runAllTimers()
    worker.reply()
    api.experiment({ ...saved, speedKmS: 39 }, null)
    vi.runAllTimers()
    worker.fail()
    api.restorePreviousTrial()
    expect(api.trialStatus.value).toBe('calculating')
    expect(api.trial.value).toEqual(saved)
    expect(api.trialBreakup.value).toEqual(breakup)
    vi.runAllTimers()
    worker.reply()
    expect(api.active.value?.system?.settings).toEqual(breakup)
    expect(api.active.value?.experiment).toEqual(saved)
    api.load(second)
    worker.reply()
    worker.reply()
    api.experiment(initialExperiment(second))
    vi.runAllTimers()
    worker.fail()
    api.restorePreviousTrial()
    expect(api.trialStatus.value).toBe('idle')
    expect(api.trial.value).toBeNull()
    expect(api.trialBreakup.value).toBeNull()
    expect(api.active.value?.model).toBe('thermal')
    expect(api.active.value?.entry.id).toBe(second.id)
    expect(onReset).not.toHaveBeenCalled()
  })
  it('resets only breakup to the inherited sky configuration, including over pending edits', () => {
    const onReset = vi.fn()
    const api = useSolutions(onReset)
    const skyBreakup = breakupDefaults('split')
    api.load(first, 'thermal', 'reference', skyBreakup)
    const worker = workers[0]!
    worker.reply()
    worker.reply()
    const sky = api.active.value
    const physical = { ...initialExperiment(first), speedKmS: 22, massMg: 12 }
    api.experiment(physical, null)
    vi.runAllTimers()
    api.resetBreakup()
    worker.fail()
    expect(api.trialStatus.value).toBe('calculating')
    vi.runAllTimers()
    worker.reply()
    expect(api.active.value?.system?.settings).toEqual(skyBreakup)
    expect(api.active.value?.experiment).toEqual(physical)
    expect(onReset).not.toHaveBeenCalled()
    api.resetTrial()
    expect(api.active.value).toBe(sky)
    expect(api.lastSuccessfulBreakup.value).toBeNull()
    expect(onReset).toHaveBeenCalledOnce()
  })
  it('allows retry after synchronous worker dispatch failures', () => {
    const api = useSolutions()
    api.load(first)
    const worker = workers[0]!
    worker.reply()
    worker.reply()
    vi.spyOn(worker, 'postMessage').mockImplementationOnce(() => {
      throw new Error('Dispatch rejected')
    })
    api.experiment(initialExperiment(first))
    vi.runAllTimers()
    expect(api.trialStatus.value).toBe('failed')
    expect(worker.terminated).toBe(true)
    api.retryTrial()
    workers[1]!.reply()
    expect(api.trialStatus.value).toBe('ready')
  })
  it('continues the queue after a numerical failure and clears a queued debounce on unmount', () => {
    const api = useSolutions()
    api.load(first)
    const worker = workers[0]!
    worker.onmessage?.({ data: { serial: worker.jobs[0]!.serial, error: 'Invalid solution' } })
    expect(api.errors.value.thermal).toBe('Invalid solution')
    expect(worker.jobs.at(-1)!.model).toBe('classical')
    worker.reply()
    api.experiment(initialExperiment(first))
    const count = worker.jobs.length
    unmount.mock.calls[0]![0]()
    vi.runAllTimers()
    expect(worker.terminated).toBe(true)
    expect(worker.jobs).toHaveLength(count)
    expect(api.pending.value).toHaveLength(0)
  })
})

describe('Shared inspection clock', () => {
  it('covers all heads and wakes, holds UTC on switch and loops over the union even after many cycles', () => {
    const session = useFlightInspection()
    session.select(first, true)
    const shortStop = session.stop
    const worker = workers[0]!
    worker.reply()
    worker.reply()
    const classical = session.solutions.find((s) => s.model === 'classical')!
    const thermal = session.solutions.find((s) => s.model === 'thermal')!
    expect(session.start).toBe(epoch)
    expect(shortStop).toBeLessThan(classical.peakMs)
    const stop = classical.endMs + LIGHT_HISTORY_MS
    expect(session.stop).toBe(stop)
    session.utcMs = thermal.peakMs
    session.current = 'thermal'
    expect(session.active!.sample(session.utcMs)!.opticalW).toBeCloseTo(1480.34, 2)
    session.current = 'empirical'
    expect(session.active!.sample(session.utcMs)).toBeNull()
    expect(session.utcMs).toBe(thermal.peakMs)
    expect(session.stop).toBe(stop)
    expect(session.cursor(epoch - 50)).toEqual({ utcMs: epoch, finished: false })
    expect(session.cursor(stop + 100)).toEqual({ utcMs: stop, finished: true })
    session.loop = true
    expect(session.cursor(stop + 1024 * (stop - epoch) + 10)).toEqual({
      utcMs: epoch + 10,
      finished: false,
    })
    session.dismiss()
    expect(session.selected).toBeNull()
    expect(session.active).toBeNull()
    expect(session.loop).toBe(false)
    expect(session.inspecting).toBe(false)
  })
})

it('keeps Guided playback on the witnessed solution and skips unrelated model comparisons', () => {
  const ui = useFlightInspection()
  ui.replayOnly = true
  ui.select(first, true)
  expect(ui.current).toBe('empirical')
  expect(ui.active?.entry.id).toBe(first.id)
  expect(ui.pending).toEqual([])
  expect(workers).toHaveLength(0)
  ui.dismiss()
  ui.skyModel = 'classical'
  ui.select(first, true)
  expect(ui.pending).toEqual(['classical'])
  workers[0]!.reply()
  expect(ui.active?.model).toBe('classical')
  expect(ui.pending).toEqual([])
  expect(ui.stop).toBe(ui.active!.endMs + LIGHT_HISTORY_MS)
})
