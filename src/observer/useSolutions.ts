import { computed, onBeforeUnmount, ref, shallowRef, toRaw, watch, type Ref } from 'vue'
import { profileKey, resolveMaterial, type MaterialProfileId } from '../simulation/materials'
import { gmnPhotometry } from '../simulation/photometry'
import { supportsExperiment } from '../simulation/solutions/experiment'
import type { FragmentSettings } from '../simulation/fragmentation/types'
import { STRUCTURE_VERSION } from '../simulation/fragmentation/settings'
import type { SkyModel } from './skyReport'
import { useCalculationTiming } from './calculationTiming'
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
  numericalSolution,
  traceBytes,
  type Experiment,
  type Model,
  type Trace,
  type FlightSolution,
} from '../simulation/solutions'

export type Numerical = Exclude<Model, 'empirical'>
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
export interface Calculation {
  serial: number
  showerKey: string
  entry: Entry
  model: Numerical
  profile: MaterialProfileId
  experiment?: Experiment
  breakup?: FragmentSettings
  camo: boolean
  shell: boolean
}
export type CalculationResult = { serial: number } & ({ trace: Trace } | { error: string })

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
  const revision = computed(() => showerKey(shower.value))
  const current = ref<Model>(shower.value.defaults.model)
  const empiricalDark = ref(false)
  const outsideTrialRange = ref(false)
  const solutions = shallowRef<readonly FlightSolution[]>([])
  const activationRevision = ref(0)
  const active = computed(() => solutions.value.find((s) => s.model === current.value) ?? null)
  const pending = shallowRef<Numerical[]>([])
  const errors = shallowRef<Partial<Record<Numerical, string | undefined>>>({})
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
      job.entry.id,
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
      if ('error' in reply && typeof reply.error === 'string' && reply.error.trim()) {
        errors.value = { ...errors.value, [job.model]: reply.error }
      } else {
        try {
          if (!('trace' in reply)) throw new Error('Invalid calculation response')
          const trace = reply.trace
          if (
            trace.entry.id !== job.entry.id ||
            trace.entry.showerId !== job.entry.showerId ||
            trace.entry.showerVersion !== job.entry.showerVersion ||
            trace.entry.populationId !== job.entry.populationId ||
            trace.model !== job.model ||
            !(trace.knots instanceof Float64Array) ||
            !trace.knots.length ||
            !Number.isInteger(trace.stride) ||
            trace.stride <= 0 ||
            trace.knots.length % trace.stride
          )
            throw new Error('Unexpected trajectory')
          if (trace.termination === 'time-limit' || trace.termination === 'step-limit') {
            const limit = trace.termination === 'time-limit' ? 'time' : 'step'
            errors.value = {
              ...errors.value,
              [job.model]: 'Incomplete flight. The solver reached its ' + limit + ' limit.',
            }
            return pump()
          }
          const solution = numericalSolution(reply.trace)
          if (job.experiment) {
            lastSuccessful.value = { experiment: job.experiment, breakup: job.breakup ?? null }
          } else {
            const size = traceBytes(reply.trace)
            cache.set(key(job), { solution, bytes: size })
            bytes += size
            while (cache.size > 16 || bytes > 16 * 1024 * 1024) {
              const first = cache.keys().next().value!
              bytes -= cache.get(first)!.bytes
              cache.delete(first)
            }
          }
          install(solution, job)
        } catch {
          retire()
          errors.value = { ...errors.value, [job.model]: 'Could not read the calculated flight.' }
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
  function failWorker(error: string) {
    retire()
    if (running) finish({ serial: running.serial, error })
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
    if (latest) queue.set(latest.model, { ...latest, serial: ++serial })
    retire()
    running = null
    pump()
  }
  function cancelCalculation() {
    if (!running) return
    const model = running.model
    abandon(model)
    errors.value = { ...errors.value, [model]: 'Calculation canceled.' }
    pump()
  }
  function revertThermal() {
    const last = lastThermal.value
    if (!last || !canRevertThermal.value) return
    abandon('thermal')
    camo.value = last.camo
    shell.value = last.shell
    if (!appliedThermal.value) return request('thermal')
    errors.value = { ...errors.value, thermal: undefined }
    pump()
  }
  function pump() {
    pending.value = [...queue.keys()]
    if (running) return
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
          if (!data || !Number.isSafeInteger(data.serial))
            failWorker('Could not read the calculated flight.')
          else finish(data)
        }
        const failed = (event: Event) => {
          event?.preventDefault()
          if (worker === owner) failWorker('Could not run the physics worker.')
        }
        worker.onerror = worker.onmessageerror = failed
      }
      worker.postMessage(next)
    } catch {
      // Worker creation and structured cloning can fail synchronously.
      failWorker('Could not run the physics worker.')
    }
  }
  function request(model: Numerical, intent: 'edit' | 'restore' = 'edit') {
    if (!entry || !supported(model)) return
    // The worker solves a single trajectory. Only resolved physical inputs
    // and their revision cross the boundary, never the full shower catalog.
    const job: Calculation = {
      entry,
      showerKey: revision.value,
      model,
      serial: ++serial,
      profile,
      camo: model === 'thermal' && camo.value,
      shell: model === 'thermal' && shell.value,
    }
    if (model === 'experiment') {
      if (!trial.value) return
      job.experiment = trial.value
      if (trialBreakup.value) job.breakup = trialBreakup.value
      selectTrial = intent === 'edit'
      if (solutions.value.some((s) => s.model === 'experiment'))
        solutions.value = solutions.value.filter((s) => s.model !== 'experiment')
    }
    if (model === 'thermal' && skyBreakup.value) job.breakup = skyBreakup.value
    const cached = model === 'experiment' ? undefined : cache.get(key(job))
    errors.value = { ...errors.value, [model]: undefined }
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
    errors.value = {}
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
  ) {
    assertEntryShower(shower.value, selected)
    const reason = modelReason(shower.value, skyModel, selected.populationId)
    if (reason) throw new RangeError(reason)
    clear()
    profile = materialProfile ?? resolveDefaults(shower.value, selected.populationId).profile
    skyBreakup.value = breakup ? Object.freeze({ ...breakup }) : null
    entry = toRaw(selected)
    if (supported('thermal')) {
      originalTrial.value = Object.freeze(initialExperiment(entry, profile))
      outsideTrialRange.value = !supportsExperiment(originalTrial.value)
    }
    if (supported('empirical')) {
      const base = empiricalSolution(entry, shower.value)
      if (base) install(base)
      else empiricalDark.value = true
    }
    // A grazing entry can miss the luminous shell of a supported empirical
    // calibration. Keep the existing comparison behavior for such entries.
    current.value = restore?.model ?? skyModel
    if (current.value === 'empirical' && empiricalDark.value) {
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
      if (trial.value) request('experiment', 'restore')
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
    errors.value = { ...errors.value, experiment: undefined }
    pump()
  }
  function resetTrial() {
    discardTrial()
    onResetTrial?.()
  }
  onBeforeUnmount(() => {
    clear()
    retire()
  })
  return {
    current,
    empiricalDark,
    outsideTrialRange,
    activationRevision,
    activate,
    solutions,
    active,
    pending,
    errors,
    appliedThermal,
    successfulInputs,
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
}
