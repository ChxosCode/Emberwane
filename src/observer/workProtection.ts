import { inject, onBeforeUnmount, provide, ref, shallowRef, type InjectionKey } from 'vue'

export const retentionHint =
  'This tab can restore one previous edited meteor per observation. After reloading, use Resume work for an autosaved study.'
export const compactRetentionHint = 'One previous edit per sky. After reloading, use Resume work.'

export const draftHint =
  'Unapplied edits. Leave a valid field or press Enter to apply. Escape reverts.'

// Only compare immutable configuration records, never computed histories or views.
export function sameSettings(a: unknown, b: unknown): boolean {
  if (a === b) return true
  if (!a || !b || typeof a !== 'object' || typeof b !== 'object') return false
  return (
    Object.keys(a).length === Object.keys(b).length &&
    Object.entries(a).every(
      ([key, value]) => Object.hasOwn(b, key) && sameSettings(value, Reflect.get(b, key)),
    )
  )
}

export interface Confirmation {
  title: string
  detail: string
  action: string
}

type Commit = () => void
type Ask = (needed: boolean, prompt: Confirmation, commit: Commit, decline?: Commit) => void
interface WorkProtection {
  ask: Ask
  resetExperiment: (draft: boolean, commit: Commit) => void
  replaceSky: (commit: Commit) => void
}
const protectionKey: InjectionKey<WorkProtection> = Symbol('protect-work')
export function useProtection() {
  return inject(protectionKey)!
}

export function provideProtection(
  hold: (active: boolean) => void,
  edited: () => boolean,
  savedExperiment: () => string,
) {
  const confirmation = shallowRef<Confirmation | null>(null)
  let pending: ((accept: boolean) => void) | null = null
  const ask: Ask = (needed, prompt, commit, decline) => {
    if (pending) return
    if (!needed) return commit()
    hold(true)
    pending = (accept) => (accept ? commit() : decline?.())
    confirmation.value = prompt
  }
  function resolveConfirmation(accept: boolean) {
    if (!pending) return
    const commit = pending
    pending = null
    confirmation.value = null
    hold(false)
    commit(accept)
  }
  provide(protectionKey, {
    ask,
    resetExperiment(draft, commit) {
      ask(
        draft || edited(),
        {
          title: 'Reset this meteor?',
          detail:
            'Discard this meteor’s physical trial, breakup, color, both appearance slots, lighting, train and recovery study. Any meteor already applied to the observation stays intact.',
          action: 'Reset experiment',
        },
        commit,
      )
    },
    replaceSky(commit) {
      const saved = savedExperiment()
      ask(
        !!saved,
        {
          title: 'Change the observation?',
          detail:
            'This change clears your saved ' +
            saved +
            '. You won’t be able to restore that meteor’s edits.',
          action: 'Discard saved experiment',
        },
        commit,
      )
    },
  })
  return { confirmation, resolveConfirmation, ask }
}

// Local to the action surface. An unmounted editor cannot publish a late notice.
export function useFeedback() {
  const feedback = ref('')
  let timer: number | undefined
  function clearFeedback() {
    clearTimeout(timer)
    feedback.value = ''
  }
  function notify(text: string) {
    clearFeedback()
    feedback.value = text
    timer = window.setTimeout(clearFeedback, 2500)
  }
  onBeforeUnmount(clearFeedback)
  return { feedback, notify, clearFeedback }
}
