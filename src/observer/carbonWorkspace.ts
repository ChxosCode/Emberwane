import { inject, provide, reactive, ref, type InjectionKey, type Ref } from 'vue'
import type { AppliedMeteor } from './authoredSky'
import type { AuthoredId } from '../scenarios/meteors'

export type CarbonPage = 'explore' | 'library' | 'settings' | 'scenario' | 'edit' | 'meteors'
export interface VisualEvent {
  id: AuthoredId
  entryMs: number
  name: string
  description?: string
  reason?: string
  source?: AppliedMeteor
  peakMs?: number
}
export interface WorkspaceState {
  expanded: boolean
  attached: boolean
  showTimeline: boolean
  selected: AuthoredId | null
  fromScenario: boolean
  resetToken: number
  readonly openingMs: number
  readonly available: boolean
  heldUtc(): number
  showSky(): void
  drafts: Record<CarbonPage, boolean>
  navigate(page: CarbonPage): void
  reset(): void
}
const key: InjectionKey<WorkspaceState> = Symbol('Carbon workspaces')
export const foldKey: InjectionKey<Ref<boolean>> = Symbol('Carbon editor fold')
export function provideCarbonWorkspace(
  options: Pick<WorkspaceState, 'navigate' | 'openingMs' | 'available' | 'showSky' | 'heldUtc'>,
) {
  const state: WorkspaceState = reactive({
    expanded: false,
    attached: false,
    showTimeline: true,
    selected: null as AuthoredId | null,
    fromScenario: false,
    resetToken: 0,
    drafts: {
      explore: false,
      library: false,
      settings: false,
      scenario: false,
      edit: false,
      meteors: false,
    },
    get openingMs() {
      return options.openingMs
    },
    get available() {
      return options.available
    },
    heldUtc: options.heldUtc,
    showSky: options.showSky,
    navigate: options.navigate,
    reset() {
      state.resetToken++
      state.fromScenario = false
      state.selected = null
      state.showTimeline = true
      for (const k of Object.keys(state.drafts) as CarbonPage[]) state.drafts[k] = false
    },
  })
  provide(key, state)
  return state
}
export const useCarbonWorkspace = () => inject(key)!
export function provideFold() {
  const folded = ref(false)
  provide(foldKey, folded)
  return folded
}
