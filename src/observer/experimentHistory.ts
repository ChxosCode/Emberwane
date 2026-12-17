import { shallowRef } from 'vue'
import { sameSettings } from './workProtection'
import type { Entry } from '../simulation/arrivals'
import { modelReason, showerKey } from '../simulation/showers'
import type { FlightInspection } from './useFlightInspection'
import type { RecoverySession } from './useRecovery'
import type { View } from './view'

// All of these settings are immutable values replaced on edit. Keep a single
// record of inputs, never a worker, trace, compiled inventory or light history.
function settings(ui: FlightInspection) {
  return {
    camo: ui.appliedThermal?.camo ?? ui.camo,
    shell: ui.appliedThermal?.shell ?? ui.shell,
    spectral: ui.spectral,
    useMaterial: ui.useMaterial,
    compositionSettings: ui.compositionSettings,
    emissionSettings: ui.emissionSettings,
    appearanceA: ui.appearanceA,
    appearanceB: ui.appearanceB,
    appearanceSlot: ui.appearanceSlot,
    flashProbe: ui.flashProbe,
    trainSettings: ui.trainSettings,
    trainEnabled: ui.trainEnabled,
    trainTarget: ui.trainTarget,
    trainTab: ui.trainTab,
    trainZoom: ui.trainZoom,
  }
}
export interface SavedExperiment {
  readonly showerKey: string
  readonly entry: Entry
  readonly settings: ReturnType<typeof settings>
  readonly trial: FlightInspection['trial']
  readonly breakup: FlightInspection['trialBreakup']
  readonly model: FlightInspection['current']
  readonly utcMs: number
  readonly view: View
  readonly recovery: RecoverySession | null
  readonly trainOffsetMs: number
}

export function useExperimentHistory(ui: FlightInspection) {
  const last = shallowRef<SavedExperiment | null>(null)
  // Keep navigation and automatically prepared examples out of loss prompts.
  // An input snapshot also recognizes edits the user subsequently undid.
  function inputs() {
    const s = settings(ui)
    return {
      trial: ui.trial,
      breakup: ui.trialBreakup,
      camo: ui.camo,
      shell: ui.shell,
      spectral: s.spectral,
      useMaterial: s.useMaterial,
      composition: s.compositionSettings,
      emission: s.emissionSettings,
      a: s.appearanceA,
      b: s.appearanceB,
      probe: s.flashProbe,
      train: s.trainSettings,
    }
  }
  let baseline = inputs()
  function begin() {
    baseline = inputs()
  }
  function changed() {
    return ui.inspecting && !sameSettings(inputs(), baseline)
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
        settings: settings(ui),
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
    if (ui.selected?.id !== saved.entry.id || !compatible(saved)) return
    if (last.value === saved) last.value = null
    Object.assign(ui, saved.settings)
    if (ui.camo || ui.shell) ui.request('thermal')
    if (saved.trial) ui.experiment(saved.trial, saved.breakup)
  }
  return { last, begin, clear, remember, compatible, apply, changed, forgetCurrent }
}
