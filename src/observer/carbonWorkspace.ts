import { inject, provide, reactive, ref, type InjectionKey, type Ref } from 'vue'
import type { AppliedMeteor } from './authoredSky'
import type { AuthoredId } from '../scenarios/meteors'
import type { Ask } from './workProtection'

export type CarbonPage = 'explore' | 'library' | 'settings' | 'scenario' | 'edit' | 'meteors'
type Editor = Extract<CarbonPage, 'settings' | 'edit' | 'meteors'>
interface DraftExit {
  active?: Editor | undefined
  onlyCurrent?: boolean
  decline?: () => void
}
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
  dirty: Record<Editor, boolean>
  protectDrafts(commit: () => void, exit?: DraftExit): void
  navigate(page: CarbonPage): void
  reset(): void
}
const key: InjectionKey<WorkspaceState> = Symbol('Carbon workspaces')
export const foldKey: InjectionKey<Ref<boolean>> = Symbol('Carbon editor fold')
export function provideCarbonWorkspace(
  options: Pick<WorkspaceState, 'navigate' | 'openingMs' | 'available' | 'showSky' | 'heldUtc'> & {
    ask: Ask
  },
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
    // A parked editor can contain only a viewing position. Protect changed
    // values, including invalid text, independently of the resume indicators.
    dirty: { settings: false, edit: false, meteors: false },
    protectDrafts(commit: () => void, exit: DraftExit = {}) {
      const labels = {
        settings: 'observation settings',
        edit: 'opening',
        meteors: 'meteor placement',
      }
      const pending = (Object.keys(labels) as Editor[]).filter(
        (editor) => exit.active === editor || (!exit.onlyCurrent && state.dirty[editor]),
      )
      if (!pending.length) return commit()
      const subject = pending.map((editor) => labels[editor])
      const last = subject.pop()
      const names = subject.length ? subject.join(', ') + ' and ' + last : last
      const visit = state.resetToken
      options.ask(
        true,
        {
          title:
            pending.length === 1 && last === labels.edit
              ? 'Discard the opening edit?'
              : 'Discard unfinished changes?',
          detail:
            'Your changes to the ' +
            names +
            ' have not been applied. Continuing will discard these edits.',
          cancel: 'Keep editing',
          action: pending.length === 1 ? 'Discard edit' : 'Discard edits',
        },
        () => {
          if (state.resetToken === visit) commit()
        },
        exit.decline,
      )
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
      state.dirty.settings = state.dirty.edit = state.dirty.meteors = false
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
