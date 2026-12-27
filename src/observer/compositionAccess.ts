import type { InjectionKey } from 'vue'
import type { Scenario } from '../scenarios'
import type { AppliedMeteor } from './authoredSky'
import type { View } from './view'

export interface SharedPreview {
  file: Scenario
  accept(view: Readonly<View>, report: string[]): void
}
export interface ShareOrigin {
  scrollTop: number
  expanded: boolean
  showingAll: boolean
  openDetails: readonly (string | undefined)[]
}
export type CompositionRequest =
  { event?: AppliedMeteor; opening?: boolean; afterShare?: ShareOrigin } | SharedPreview
export const composeKey: InjectionKey<(request?: CompositionRequest) => void> =
  Symbol('Compose scenario')
