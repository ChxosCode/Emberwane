import type { ScenarioOpening } from '../scenarios'
import type { OpeningForm, Shape } from './composition'
import type { View } from './view'

export type Adjustment = 'time' | 'camera' | 'meteor'
// Save editable values and the rehearsal pose only. GPU and worker resources
// are released on every switch away from the Opening workspace.
export interface OpeningSession {
  changed: boolean
  form: OpeningForm
  original: ScenarioOpening
  adjustment: Adjustment
  lead: string
  shape: Shape
  view: View
  cursor: number
}
