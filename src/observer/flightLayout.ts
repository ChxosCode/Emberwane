import type { SheetSize } from './useInspectorLayout'
import type { FlightEditor } from './workspaceCapture'

export type GraphSize = 'tiny' | 'normal' | 'large'

// Owned by one inspection, including time spent studying Train or Recovery.
// Only the existing FlightEditor fields belong in a private checkpoint.
export type FlightLayout = { -readonly [K in keyof FlightEditor]: FlightEditor[K] } & {
  shown: boolean
  dismissed: boolean
  detached: boolean
  graphSize: GraphSize
  sheet: Exclude<SheetSize, 'collapsed'>
}
export function flightLayout(shown = false): FlightLayout {
  return {
    shown,
    dismissed: false,
    detached: false,
    graphSize: 'normal',
    folded: false,
    sheet: 'intermediate',
    graphRange: null,
    metric: 'power',
  }
}

export function graphSeparate(layout: FlightLayout) {
  return layout.detached || layout.graphSize === 'large'
}
export function toggleDock(layout: FlightLayout) {
  layout.detached = !layout.detached
  if (!layout.detached && layout.graphSize === 'large') layout.graphSize = 'normal'
}
export function toggleGraphSize(layout: FlightLayout, size: Exclude<GraphSize, 'normal'>) {
  layout.graphSize = layout.graphSize === size ? 'normal' : size
}
