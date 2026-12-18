import { shallowRef } from 'vue'
import { sameSettings } from './workProtection'
import type { Entry } from '../simulation/arrivals'
import { modelReason, showerKey } from '../simulation/showers'
import type { FlightInspection } from './useFlightInspection'
import type { Numerical, SolutionRestore } from './useSolutions'
import type { RecoverySession } from './useRecovery'
import type { View } from './view'
import { setupDate } from './setupDraft'

// Identify an experiment by the physical crossing, independent of the cursor
// and of any later model, trial or breakup edits.
export function describeExperiment(shower: { singular: string }, entry: Pick<Entry, 'utcMs'>) {
  const time = new Date(entry.utcMs).toISOString().slice(11, 23)
  return `${shower.singular} experiment (entry ${setupDate(entry.utcMs)} · ${time} UTC)`
}

// All of these settings are immutable values replaced on edit. Keep a single
// record of inputs, never a worker, trace, compiled inventory or light history.
function edits(ui: FlightInspection) {
  return {
    camo: ui.camo,
    shell: ui.shell,
    spectral: ui.spectral,
    useMaterial: ui.useMaterial,
    compositionSettings: ui.compositionSettings,
    emissionSettings: ui.emissionSettings,
    appearanceA: ui.appearanceA,
    appearanceB: ui.appearanceB,
    pinnedProbe: ui.pinnedProbe,
    trainSettings: ui.trainSettings,
  }
}
// Navigation preferences travel with a saved edit but never trigger a save.
function settings(ui: FlightInspection) {
  return {
    ...edits(ui),
    graphProbe: ui.graphProbe,
    appearanceSlot: ui.appearanceSlot,
    trainEnabled: ui.trainEnabled,
    trainTarget: ui.trainTarget,
    trainTab: ui.trainTab,
    trainZoom: ui.trainZoom,
  }
}
function inputs(ui: FlightInspection) {
  // Undoing all physical changes can leave an explicit but equivalent trial.
  return {
    ...edits(ui),
    trial: ui.trial ?? ui.originalTrial,
    breakup: ui.trial ? ui.trialBreakup : ui.skyBreakup,
  }
}
export interface SavedExperiment extends SolutionRestore {
  readonly showerKey: string
  readonly entry: Entry
  readonly skyPeakMs: number | null
  readonly settings: ReturnType<typeof settings>
  readonly baseline: ReturnType<typeof inputs>
  readonly utcMs: number
  readonly view: View
  readonly recovery: RecoverySession | null
  readonly trainOffsetMs: number
}

export function useExperimentHistory(ui: FlightInspection) {
  const last = shallowRef<SavedExperiment | null>(null)
  // Keep navigation and automatically prepared examples out of loss prompts.
  // An input snapshot also recognizes edits the user subsequently undid.
  let baseline = inputs(ui)
  function begin() {
    baseline = inputs(ui)
  }
  function changed() {
    return ui.inspecting && !sameSettings(inputs(ui), baseline)
  }
  function forgetCurrent() {
    if (last.value?.entry.id === ui.selected?.id) last.value = null
    begin()
  }
  function clear() {
    last.value = null
    begin()
  }
  function remember(
    utcMs: number,
    view: View,
    recovery: RecoverySession | null,
    trainOffsetMs: number,
  ) {
    if (ui.inspecting && ui.selected && (changed() || recovery?.edited)) {
      last.value = {
        showerKey: showerKey(ui.shower),
        entry: ui.selected,
        skyPeakMs: ui.selectedFlight?.peakMs ?? null,
        baseline,
        settings: settings(ui),
        previous: ui.successfulInputs(),
        trial: ui.trial,
        breakup: ui.trialBreakup,
        model: ui.current,
        utcMs,
        view: { ...view },
        recovery,
        trainOffsetMs,
      }
    }
    begin()
  }
  function compatible(saved: SavedExperiment) {
    const { entry, model } = saved
    const shower = ui.shower
    if (
      saved.showerKey !== showerKey(shower) ||
      entry.showerId !== shower.id ||
      entry.showerVersion !== shower.version ||
      !shower.populations.some((p) => p.id === entry.populationId)
    )
      return false
    if (model !== 'experiment' && modelReason(shower, model, entry.populationId)) return false
    if (model === 'experiment' && !saved.trial) return false
    if (
      saved.recovery &&
      (saved.recovery.showerKey !== saved.showerKey || saved.recovery.entryId !== entry.id)
    )
      return false
    const needsThermal =
      saved.trial ||
      saved.recovery ||
      saved.settings.camo ||
      saved.settings.shell ||
      saved.settings.trainEnabled
    return !needsThermal || !modelReason(shower, 'thermal', entry.populationId)
  }
  function apply(saved: SavedExperiment) {
    if (!compatible(saved)) return
    ui.panel = null
    ui.select(saved.entry, true, saved)
    // During a swap remember() already placed the other edited entry here.
    if (last.value === saved) last.value = null
    // Inherited optics on a later visit are not this meteor's original settings.
    baseline = saved.baseline
    Object.assign(ui, saved.settings)
  }

  // Only the selected model and the user's saved scientific work determine
  // success. An unrelated background comparison can fail independently.
  function required(saved: SavedExperiment, model: Numerical) {
    if (saved.model === model) return true
    if (model === 'experiment') return !!saved.trial
    if (model !== 'thermal') return false
    return !!(
      saved.settings.camo ||
      saved.settings.shell ||
      saved.previous.thermal?.camo ||
      saved.previous.thermal?.shell ||
      (!saved.trial && (saved.recovery || saved.settings.trainEnabled))
    )
  }
  function restorationPending(saved: SavedExperiment) {
    return ui.pending.some((model) => required(saved, model))
  }
  function restorationFailure(saved: SavedExperiment) {
    for (const model of ['experiment', 'thermal', 'classical'] as const) {
      if (!required(saved, model)) continue
      if (ui.errors[model] || !ui.solutions.some((s) => s.model === model)) return model
      if (model === 'thermal' && ui.thermalUnapplied) return model
    }
    return null
  }
  return {
    last,
    begin,
    clear,
    remember,
    compatible,
    apply,
    changed,
    forgetCurrent,
    restorationPending,
    restorationFailure,
  }
}
