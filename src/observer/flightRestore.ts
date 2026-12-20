import type { FlightCapture } from './flightCapture'
import type { FlightInspection } from './useFlightInspection'
import type { FlightEditor } from './workspaceCapture'

export function savedEditor({ metric, folded, graphRange }: FlightCapture): FlightEditor {
  return { metric, folded, graphRange: graphRange ? [graphRange.fromMs, graphRange.toMs] : null }
}

// Set these after selecting the meteor and installing its solutions. A change
// of active solution resets component selection and tracking synchronously.
export function restoreFlightControls(ui: FlightInspection, state: FlightCapture) {
  ui.flightStep = state.step
  ui.compare = state.compare
  ui.paths = state.paths
  ui.follow = state.follow
  ui.loop = state.loop
  ui.enhanced = state.enhanced
  ui.showComponents = state.showComponents
  ui.componentId = state.componentId
  ui.tracking = state.tracking
  ui.panel = state.panel
  ui.appearanceTab = state.appearanceTab
  ui.emissionTab = state.emissionTab
  ui.illuminationTab = state.illuminationTab
  ui.flashMetric = state.flashMetric
  ui.elementMetric = state.elementMetric
}
