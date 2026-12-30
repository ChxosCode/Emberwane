import { computed, onBeforeUnmount, ref, shallowRef, toRaw, watch, type Ref } from 'vue'
import { profileKey, resolveMaterial, type MaterialProfileId } from '../simulation/materials'
import { gmnPhotometry } from '../simulation/photometry'
import { supportsExperiment } from '../simulation/solutions/experiment'
import type { FragmentSettings } from '../simulation/fragmentation/types'
import { STRUCTURE_VERSION } from '../simulation/fragmentation/settings'
import type { SkyModel } from './skyReport'
import { useCalculationTiming } from './calculationTiming'
import { sameSettings } from './workProtection'
import {
  decodeFlight,
  describeFailure,
  type Calculation,
  type CalculationResult,
  type Numerical,
} from './flightCalculation'
import {
  calculationFailure,
  isCalculationFailure,
  solverLimit,
  type CalculationFailure,
} from './calculationFailure'
import type { Entry } from '../simulation/arrivals'
import {
  assertEntryShower,
  geminidShower,
  modelReason,
  resolveDefaults,
  showerKey,
  type ShowerDefinition,
} from '../simulation/showers'
import {
  empiricalSolution,
  type Experiment,
  type Model,
  type FlightSolution,
} from '../simulation/solutions'

export type { Calculation, CalculationResult, Numerical } from './flightCalculation'
type ThermalOptions = Readonly<Pick<Calculation, 'camo' | 'shell'>>
export function thermalLabel(options: ThermalOptions) {
  return (options.camo ? 'CAMO' : 'GMN') + ' · ' + (options.shell ? 'two-zone' : 'uniform')
}
export type TrialStatus = 'idle' | 'calculating' | 'ready' | 'failed'
interface TrialInputs {
  readonly experiment: Experiment
  readonly breakup: FragmentSettings | null
}
/** Inputs only. The worker/cache owns every result, even on restoration. */
export interface SolutionRestore {
  readonly model: Model
  readonly settings: ThermalOptions
  readonly trial: Experiment | null
  readonly breakup: FragmentSettings | null
  readonly previous: {
    readonly thermal: ThermalOptions | null
    readonly trial: TrialInputs | null
  }
}
type Failure = { issue: CalculationFailure; message: string }
type Failures = Partial<Record<Numerical, Failure | undefined>>

/** A short-lived handoff between workspace preparation and the live inspector.
 * These results never belong to a checkpoint or an experiment history record. */
export interface PreparedFlight {
  readonly entry: Entry
  readonly profile: MaterialProfileId
  readonly skyBreakup: FragmentSettings | null
  readonly request: SolutionRestore
  readonly active: FlightSolution | null
  readonly solutions: readonly FlightSolution[]
  readonly failures: Failures
  readonly appliedThermal: ThermalOptions | null
}

function matchesRequest(a: SolutionRestore, b: SolutionRestore) {
  return (
    a.model === b.model &&
    a.settings.camo === b.settings.camo &&
    a.settings.shell === b.settings.shell &&
    sameSettings(a.trial, b.trial) &&
    sameSettings(a.breakup, b.breakup) &&
    sameSettings(a.previous, b.previous)
  )
}

export function initialExperiment(
  entry: Entry,
  profile: MaterialProfileId = 'reference',
): Experiment {
  const { thermal } = resolveMaterial(entry, profile)
  return {
    massMg: entry.massMg,
    speedKmS: entry.relativeKmS,
    densityKgM3: thermal.bulkDensityKgM3,
    heatMJkg: thermal.heatOfAblationJKg / 1e6,
    efficiencyPercent: Number((gmnPhotometry.efficiency * 100).toPrecision(12)),
  }
}

export function useSolutions(
  onResetTrial?: () => void,
  shower: Readonly<Ref<ShowerDefinition>> = shallowRef(geminidShower),
) {
  const queue = createSolutionQueue(shower, onResetTrial)
  onBeforeUnmount(queue.dispose)
  return queue.ui
}

/** Each queue owns its worker and cache. A detached workspace can prepare
 * the same validated results without clearing the current inspector. */
export function createSolutionQueue(
  shower: Readonly<Ref<ShowerDefinition>>,
  onResetTrial?: () => void,
) {
  const revision = computed(() => showerKey(shower.value))
  const current = ref<Model>(shower.value.defaults.model)
  const empiricalDark = ref(false)
  const outsideTrialRange = ref(false)
  const solutions = shallowRef<readonly FlightSolution[]>([])
  const activationRevision = ref(0)
  const active = computed(() => solutions.value.find((s) => s.model === current.value) ?? null)
  const pending = shallowRef<Numerical[]>([])
  const failures = shallowRef<Failures>({})
  function setFailure(model: Numerical, failure?: Failure) {
    failures.value = { ...failures.value, [model]: failure }
  }
  const errors = computed(() => ({
    thermal: failures.value.thermal?.message,
    classical: failures.value.classical?.message,
    experiment: failures.value.experiment?.message,
  }))
  function atSolverLimit(model: Numerical) {
    return solverLimit(failures.value[model]?.issue)
  }
  const skyBreakup = shallowRef<FragmentSettings | null>(null)
  const trialBreakup = shallowRef<FragmentSettings | null>(null)
  const originalTrial = shallowRef<Experiment | null>(null)
  const trial = shallowRef<Experiment | null>(null)
  const trialStatus = computed<TrialStatus>(() => {
    if (!trial.value) return 'idle'
    if (errors.value.experiment !== undefined) return 'failed'
    return solutions.value.some((s) => s.model === 'experiment') ? 'ready' : 'calculating'
  })
  // Only the immutable inputs survive a replacement. Never let an old
  // trajectory stand in for a pending or unsuccessful calculation.
  const lastSuccessful = shallowRef<TrialInputs | null>(null)
  const lastSuccessfulTrial = computed(() => lastSuccessful.value?.experiment ?? null)
  const lastSuccessfulBreakup = computed(() => lastSuccessful.value?.breakup ?? null)
  const camo = ref(false)
  const shell = ref(false)
  // Revert can outlive the corresponding trace after navigating to a
  // different meteor. A cold restore must never claim to display that result.
  const lastThermal = shallowRef<ThermalOptions | null>(null)
  function successfulInputs(): SolutionRestore['previous'] {
    return { thermal: lastThermal.value, trial: lastSuccessful.value }
  }
  function differsFromRequest(options: ThermalOptions | null) {
    return !!options && (options.camo !== camo.value || options.shell !== shell.value)
  }
  const canRevertThermal = computed(() => differsFromRequest(lastThermal.value))
  // These settings belong to the visible trace, including while its replacement
  // is queued, calculating or failed. A new entry starts without an applied trace.
  const appliedThermal = shallowRef<ThermalOptions | null>(null)
  const thermalUnapplied = computed(() => differsFromRequest(appliedThermal.value))
  const activeBlocked = computed(
    () => !active.value || (current.value === 'thermal' && thermalUnapplied.value),
  )
  const timing = useCalculationTiming()
  const calculationModel = ref<Numerical | null>(null)
  let worker: Worker | undefined,
    entry: Entry | null = null
  let profile: MaterialProfileId = 'reference'
  let serial = 0
  let debounce: number | undefined
  let running: Calculation | null = null
  let selectTrial = false
  function supported(model: Model) {
    return (
      entry &&
      !(model === 'experiment' && outsideTrialRange.value) &&
      !modelReason(shower.value, model === 'experiment' ? 'thermal' : model, entry.populationId)
    )
  }
  function activate(model: Model) {
    if (!supported(model)) return
    if (model === 'thermal' && thermalUnapplied.value) return
    if (!solutions.value.some((s) => s.model === model)) return
    // An explicit selection made after an edit takes precedence over the
    // trial finishing in the worker. Keep its result available for comparison.
    selectTrial = false
    current.value = model
    activationRevision.value++
  }
  const queue = new Map<Numerical, Calculation>()
  const cache = new Map<string, { solution: FlightSolution; bytes: number }>()
  let bytes = 0
  const key = (job: Calculation) =>
    [
      job.showerKey,
      JSON.stringify(job.entry),
      profileKey(job.profile),
      job.model,
      job.camo,
      job.shell,
      STRUCTURE_VERSION,
      JSON.stringify(job.breakup),
    ].join('|')
  function install(solution: FlightSolution, job?: Calculation) {
    if (job?.model === 'thermal') {
      appliedThermal.value = lastThermal.value = { camo: job.camo, shell: job.shell }
    }
    const order: Model[] = ['empirical', 'classical', 'thermal', 'experiment']
    solutions.value = [...solutions.value.filter((s) => s.model !== solution.model), solution].sort(
      (a, b) => order.indexOf(a.model) - order.indexOf(b.model),
    )
    if (solution.model === 'experiment' && selectTrial) current.value = solution.model
  }
  function finish(reply: CalculationResult) {
    const job = running
    if (!job || job.serial !== reply.serial) return
    running = null
    timing.end()
    calculationModel.value = null
    if (
      job.showerKey === revision.value &&
      job.entry.id === entry?.id &&
      queue.get(job.model) === job
    ) {
      queue.delete(job.model)
      if (
        'error' in reply &&
        !('trace' in reply) &&
        typeof reply.error === 'string' &&
        reply.error.trim() &&
        (reply.issue === undefined || isCalculationFailure(reply.issue))
      ) {
        const issue = reply.issue ?? 'interrupted'
        setFailure(job.model, { issue, message: describeFailure(job, issue, reply.error) })
      } else {
        try {
          const { solution, bytes: size } = decodeFlight(job, reply)
          if (job.experiment) {
            lastSuccessful.value = { experiment: job.experiment, breakup: job.breakup ?? null }
          } else {
            cache.set(key(job), { solution, bytes: size })
            bytes += size
            while (cache.size > 16 || bytes > 16 * 1024 * 1024) {
              const first = cache.keys().next().value!
              bytes -= cache.get(first)!.bytes
              cache.delete(first)
            }
          }
          install(solution, job)
        } catch (error) {
          const cause = calculationFailure(error)
          const issue = solverLimit(cause) || cause === 'resources' ? cause : 'invalid'
          if (issue === 'invalid') retire()
          setFailure(job.model, { issue, message: describeFailure(job, issue) })
        }
      }
    }
    pump()
  }
  function retire() {
    worker?.terminate()
    worker = undefined
    timing.end()
    calculationModel.value = null
  }
  function failWorker(issue: CalculationFailure) {
    retire()
    if (running) finish({ serial: running.serial, issue, error: describeFailure(running, issue) })
  }
  function abandon(model: Numerical) {
    queue.delete(model)
    if (running?.model === model) {
      retire()
      running = null
    }
  }
  function restartCalculation() {
    if (!running) return
    const latest = queue.get(running.model)
    if (latest) queue.set(latest.model, Object.freeze({ ...latest, serial: ++serial }))
    retire()
    running = null
    pump()
  }
  function cancelCalculation() {
    if (!running) return
    const model = running.model
    abandon(model)
    setFailure(model, { issue: 'canceled', message: 'Calculation canceled.' })
    pump()
  }
  function revertThermal() {
    const last = lastThermal.value
    if (!last || !canRevertThermal.value) return
    abandon('thermal')
    camo.value = last.camo
    shell.value = last.shell
    if (!appliedThermal.value) return request('thermal')
    setFailure('thermal')
    pump()
  }
  function pump() {
    pending.value = [...queue.keys()]
    if (running) {
      // Let a rapid edit burst coalesce before interrupting the original
      // solve. Preserve other queued comparisons and any manual selection.
      if (
        queue.get(running.model) === running ||
        (running.model === 'experiment' && debounce !== undefined)
      )
        return
      retire()
      running = null
    }
    const next = queue.values().next().value
    if (!next || (next.model === 'experiment' && debounce !== undefined)) return
    running = next
    calculationModel.value = next.model
    timing.begin()
    try {
      if (!worker) {
        worker = new Worker(new URL('./physics.worker.ts', import.meta.url), { type: 'module' })
        const owner = worker
        worker.onmessage = ({ data }: MessageEvent<CalculationResult>) => {
          if (worker !== owner) return
          if (!running) return
          if (
            !data ||
            !Number.isSafeInteger(data.serial) ||
            data.serial < 1 ||
            data.serial > running.serial
          )
            failWorker('invalid')
          else finish(data)
        }
        const failed = (event: Event) => {
          event?.preventDefault()
          if (worker === owner) failWorker('interrupted')
        }
        worker.onerror = worker.onmessageerror = failed
      }
      worker.postMessage(next)
    } catch (error) {
      // Worker creation and structured cloning can fail synchronously.
      failWorker(
        calculationFailure(error) === 'resources'
          ? 'resources'
          : worker
            ? 'interrupted'
            : 'unavailable',
      )
    }
  }
  function request(model: Numerical, intent: 'edit' | 'restore' = 'edit') {
    if (!entry || !supported(model)) return
    // The worker solves a single trajectory. Only resolved physical inputs
    // and their revision cross the boundary, never the full shower catalog.
    const experiment = model === 'experiment' ? trial.value : null
    if (model === 'experiment' && !experiment) return
    const breakup =
      model === 'experiment' ? trialBreakup.value : model === 'thermal' ? skyBreakup.value : null
    const job: Calculation = Object.freeze({
      entry,
      ...(experiment ? { experiment } : {}),
      ...(breakup ? { breakup } : {}),
      showerKey: revision.value,
      model,
      serial: ++serial,
      profile,
      camo: model === 'thermal' && camo.value,
      shell: model === 'thermal' && shell.value,
    })
    if (model === 'experiment') {
      selectTrial = intent === 'edit'
      if (solutions.value.some((s) => s.model === 'experiment'))
        solutions.value = solutions.value.filter((s) => s.model !== 'experiment')
    }
    const cached = model === 'experiment' ? undefined : cache.get(key(job))
    setFailure(model)
    if (cached) {
      abandon(model)
      install(cached.solution, job)
    } else {
      if (model === 'thermal' && !appliedThermal.value && canRevertThermal.value) {
        const previous = { ...job, ...lastThermal.value }
        const fallback = cache.get(key(previous))
        if (fallback) install(fallback.solution, previous)
      }
      queue.set(model, job)
    }
    pump()
  }
  function clear() {
    entry = null
    lastSuccessful.value = null
    originalTrial.value = null
    selectTrial = false
    clearTimeout(debounce)
    debounce = undefined
    queue.clear()
    pending.value = []
    // Cancel a long grazer rather than blocking the next selection behind it.
    if (running) {
      retire()
      running = null
    }
    trial.value = null
    skyBreakup.value = null
    trialBreakup.value = null
    failures.value = {}
    camo.value = shell.value = false
    appliedThermal.value = null
    lastThermal.value = null
    solutions.value = []
    empiricalDark.value = false
    outsideTrialRange.value = false
    current.value = shower.value.defaults.model
  }
  watch(revision, clear, { flush: 'sync' })
  function load(
    selected: Entry,
    skyModel: SkyModel = shower.value.defaults.model,
    materialProfile?: MaterialProfileId,
    breakup?: FragmentSettings,
    restore?: SolutionRestore,
    prepared?: PreparedFlight,
    applied?: FlightSolution,
    replayOnly = false,
  ) {
    assertEntryShower(shower.value, selected)
    const reason = modelReason(shower.value, skyModel, selected.populationId)
    if (reason) throw new RangeError(reason)
    const resolved = materialProfile ?? resolveDefaults(shower.value, selected.populationId).profile
    if (
      prepared &&
      (!restore ||
        !matchesRequest(restore, prepared.request) ||
        !sameSettings(selected, prepared.entry) ||
        prepared.profile !== resolved ||
        !sameSettings(breakup ?? null, prepared.skyBreakup))
    )
      throw new Error('The prepared flight no longer matches the selected meteor.')
    clear()
    profile = resolved
    skyBreakup.value = breakup ? Object.freeze({ ...breakup }) : null
    entry = structuredClone(toRaw(selected))
    if (supported('thermal')) {
      originalTrial.value = Object.freeze(initialExperiment(entry, profile))
      outsideTrialRange.value = !supportsExperiment(originalTrial.value)
    }
    if (supported('empirical')) {
      const base = prepared
        ? prepared.solutions.find((s) => s.model === 'empirical')
        : empiricalSolution(entry, shower.value)
      if (!base) empiricalDark.value = true
      else if (!prepared) install(base)
    }
    // A grazing entry can miss the luminous shell of a supported empirical
    // calibration. Keep the existing comparison behavior for such entries.
    current.value = restore?.model ?? skyModel
    if (!replayOnly && current.value === 'empirical' && empiricalDark.value) {
      if (supported('thermal')) current.value = 'thermal'
      else if (supported('classical')) current.value = 'classical'
    }
    // Seed history before dispatch, including synchronous cache hits. Request
    // the saved options directly so a default solve can't overwrite Revert.
    if (restore) {
      lastThermal.value = restore.previous.thermal
      lastSuccessful.value = restore.previous.trial
      camo.value = restore.settings.camo
      shell.value = restore.settings.shell
      trial.value = restore.trial
      trialBreakup.value = restore.breakup
      if (prepared) {
        if (prepared.appliedThermal)
          lastThermal.value = appliedThermal.value = prepared.appliedThermal
        if (restore.trial && prepared.solutions.some((s) => s.model === 'experiment'))
          lastSuccessful.value = { experiment: restore.trial, breakup: restore.breakup }
        failures.value = prepared.failures
        solutions.value = prepared.solutions
        return
      }
      if (trial.value) request('experiment', 'restore')
    }
    if (applied && !restore && applied.experiment) {
      trial.value = applied.experiment
      trialBreakup.value = applied.system?.settings ?? null
      lastSuccessful.value = { experiment: trial.value, breakup: trialBreakup.value }
      current.value = 'experiment'
      install(applied)
    }
    // Observing a streak should only solve its own model. Specialist
    // comparisons and historical investigations keep their original queue.
    if (replayOnly && !restore) {
      if (current.value === 'thermal' || current.value === 'classical') request(current.value)
      return
    }
    if (current.value === 'classical') request('classical')
    request('thermal')
    if (current.value !== 'classical') request('classical')
  }
  function experiment(
    settings: Experiment,
    structure: FragmentSettings | null = trial.value ? trialBreakup.value : skyBreakup.value,
  ) {
    if (!entry || !supported('experiment')) return
    trialBreakup.value = structure ? Object.freeze({ ...structure }) : null
    trial.value = Object.freeze({ ...settings })
    clearTimeout(debounce)
    debounce = window.setTimeout(() => {
      debounce = undefined
      pump()
    }, 65)
    // Replace queued work immediately so a stale result can never win.
    request('experiment')
  }
  function editBreakup(settings: FragmentSettings | null) {
    if (originalTrial.value) experiment(trial.value ?? originalTrial.value, settings)
  }
  function resetBreakup() {
    if (trial.value) experiment(trial.value, skyBreakup.value)
  }
  function retryTrial() {
    if (trialStatus.value === 'failed') request('experiment')
  }
  function restorePreviousTrial() {
    if (trialStatus.value !== 'failed') return
    if (lastSuccessful.value)
      experiment(lastSuccessful.value.experiment, lastSuccessful.value.breakup)
    else {
      discardTrial()
      current.value = 'thermal'
    }
  }
  function discardTrial() {
    lastSuccessful.value = null
    selectTrial = false
    clearTimeout(debounce)
    debounce = undefined
    abandon('experiment')
    trial.value = null
    trialBreakup.value = null
    if (current.value === 'experiment') current.value = 'thermal'
    solutions.value = solutions.value.filter((s) => s.model !== 'experiment')
    setFailure('experiment')
    pump()
  }
  function resetTrial() {
    discardTrial()
    onResetTrial?.()
  }
  function dispose() {
    clear()
    retire()
  }
  const ui = {
    current,
    empiricalDark,
    outsideTrialRange,
    activationRevision,
    activate,
    solutions,
    active,
    pending,
    errors,
    atSolverLimit,
    appliedThermal,
    successfulInputs,
    // Match the inputs owned by the queue, even if live controls have moved on.
    matchesSource: (selected: Entry, expectedProfile: MaterialProfileId) =>
      profile === expectedProfile && sameSettings(entry, selected),
    canRevertThermal,
    thermalUnapplied,
    activeBlocked,
    calculationPhase: timing.phase,
    calculationModel,
    cancelCalculation,
    restartCalculation,
    revertThermal,
    originalTrial,
    trial,
    trialStatus,
    lastSuccessfulTrial,
    lastSuccessfulBreakup,
    trialBreakup,
    skyBreakup,
    editBreakup,
    camo,
    shell,
    load,
    clear,
    request,
    experiment,
    retryTrial,
    restorePreviousTrial,
    resetBreakup,
    resetTrial,
  }
  return { ui, failures, dispose }
}
