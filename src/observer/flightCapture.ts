import type { ExperimentInputs } from '../persistence/experiments'
import type { FlightState } from '../persistence/flight'
import type { Investigation } from '../persistence/workspace'
import type { FlightRange } from './flightZoom'
import type { FlightInspection } from './useFlightInspection'

// Read these values from the mounted Flight, or from the Flight position
// parked before a study takes over its camera, transport and editor.
export type FlightContext = Pick<
  FlightState,
  | 'utcMs'
  | 'view'
  | 'rate'
  | 'paths'
  | 'follow'
  | 'loop'
  | 'panel'
  | 'showComponents'
  | 'landscapeId'
  | 'conditions'
  | 'folded'
  | 'metric'
> & { readonly graphRange: FlightRange }

// Compatibility is derived once the complete investigation is available,
// since a parked Train or Recovery can require additional physics.
export type FlightCapture = Omit<FlightState, 'compatibility'>
export type CapturedInvestigation = Omit<Investigation, 'flight'> & {
  readonly flight: FlightCapture
}

export function experimentEdits(ui: FlightInspection) {
  return {
    spectral: ui.spectral,
    useMaterial: ui.useMaterial,
    compositionSettings: ui.compositionSettings,
    emissionSettings: ui.emissionSettings,
    appearanceA: ui.appearanceA,
    appearanceB: ui.appearanceB,
    pinnedProbe: ui.pinnedProbe,
  }
}

export function experimentInputs(ui: FlightInspection): ExperimentInputs {
  return {
    ...experimentEdits(ui),
    settings: { camo: ui.camo, shell: ui.shell },
    trial: ui.trial,
    breakup: ui.trialBreakup,
  }
}

/** Only take the immutable control values and entry identity. No solution,
 * computed inventory, preview, renderer state or pending job is inspected. */
export function captureFlight(
  ui: FlightInspection,
  baseline: ExperimentInputs,
  context: FlightContext,
): FlightCapture | null {
  if (!ui.inspecting || !ui.selected) return null
  const { id, showerId, showerVersion, populationId, utcMs } = ui.selected
  const range = context.graphRange
  return {
    ...experimentInputs(ui),
    ...(ui.replayOnly && { guided: true }),
    entry: { id, showerId, showerVersion, populationId, utcMs },
    skyPeakMs: ui.originalSkyPeakMs,
    model: ui.current,
    previous: ui.successfulInputs(),
    baseline,
    utcMs: context.utcMs,
    view: { ...context.view },
    rate: context.rate,
    step: ui.flightStep,
    compare: ui.compare,
    paths: context.paths,
    enhanced: ui.enhanced,
    showComponents: context.showComponents,
    follow: context.follow,
    loop: context.loop,
    componentId: ui.componentId,
    tracking: ui.tracking,
    conditions: { ...context.conditions },
    landscapeId: context.landscapeId,
    panel: context.panel,
    folded: context.folded,
    appearanceSlot: ui.appearanceSlot,
    appearanceTab: ui.appearanceTab,
    emissionTab: ui.emissionTab,
    illuminationTab: ui.illuminationTab,
    graphProbe: ui.graphProbe,
    metric: context.metric,
    flashMetric: ui.flashMetric,
    elementMetric: ui.elementMetric,
    graphRange: range ? { fromMs: range[0], toMs: range[1] } : null,
  }
}
