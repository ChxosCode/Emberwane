import type { ScenarioOpening } from '../scenarios'
import type { OpeningForm, Shape } from './composition'
import type { View } from './view'

export type Adjustment = 'time' | 'camera' | 'meteor'
export const defaultLeadSeconds = 3
export const frameShortcut = 'Frame for opening · ' + defaultLeadSeconds + ' s lead'

// Save editable values and the rehearsal pose only. GPU and worker resources
// are released on every switch away from the Opening workspace.
export interface OpeningSession {
  changed: boolean
  form: OpeningForm
  original: ScenarioOpening
  adjustment: Adjustment
  lead: string
  framedLead: string
  shape: Shape
  view: View
  cursor: number
}
