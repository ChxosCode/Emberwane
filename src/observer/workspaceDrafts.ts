import {
  computed,
  inject,
  onMounted,
  onScopeDispose,
  provide,
  ref,
  shallowReactive,
  watch,
  type InjectionKey,
} from 'vue'
import type { EditorDraft } from '../persistence/workspace'
import { sameSettings } from './workProtection'
import { catalogShowerKey } from '../simulation/showers'
import { experimentLimits } from '../simulation/solutions/experiment'
import type { SetupDraft } from './setupDraft'

type Context = 'observation' | 'investigation'
type Scope = Context | 'current'
type Reader = () => readonly EditorDraft[]
type Editor = EditorDraft['editor']
type TrialEditor = Extract<Editor, 'experiment' | 'breakup'>

// Most editors own their raw text. Physical and breakup drafts stay in the
// investigation bucket while their inputs move between tools and the graph.
// That keeps one source of truth for validation, Apply and private capture.
export function createDraftRegistry(inspecting: () => boolean) {
  const readers = new Map<Reader, Scope>()
  const pending = shallowReactive<Record<Context, EditorDraft[]>>({
    observation: [],
    investigation: [],
  })
  let stagedSetup: SetupDraft | undefined
  function contextOf(scope: Scope): Context {
    return scope === 'current' ? (inspecting() ? 'investigation' : 'observation') : scope
  }
  function register(scope: Scope, reader: Reader) {
    readers.set(reader, scope)
    return () => readers.delete(reader)
  }
  function capture(context: Context): readonly EditorDraft[] {
    const drafts = [...pending[context]]
    for (const [read, scope] of readers) {
      if (contextOf(scope) !== context) continue
      for (const draft of read()) drafts.push(Object.freeze({ ...draft }))
    }
    return Object.freeze(drafts)
  }

  // Restored trial fields stay here. Other editors claim theirs on mount.
  function restore(context: Context, rows: readonly EditorDraft[], setup?: SetupDraft) {
    pending[context] = rows.map((row) => Object.freeze({ ...row }))
    if (context === 'observation') stagedSetup = setup
  }
  function clear(context: Context, editor?: Editor) {
    pending[context] = editor ? pending[context].filter((row) => row.editor !== editor) : []
    if (context === 'observation' && (!editor || editor === 'setup')) stagedSetup = undefined
  }
  function take(scope: Scope, editor: Editor, field: string) {
    const rows = pending[contextOf(scope)]
    const index = rows.findIndex((row) => row.editor === editor && row.field === field)
    if (index >= 0) return rows.splice(index, 1)[0]!.text
  }
  function takeSetup() {
    const setup = stagedSetup
    if (setup) {
      stagedSetup = undefined
      // Location and raw seed fields have their own readers in child editors.
      for (const { field } of setupDrafts(setup)) take('observation', 'setup', field)
    }
    return setup
  }
  function has(context: Context, editor: Editor, field?: string) {
    return pending[context].some(
      (row) => row.editor === editor && (field === undefined || row.field === field),
    )
  }
  function trialText(editor: TrialEditor, field: string) {
    return (
      pending.investigation.find((row) => row.editor === editor && row.field === field)?.text ??
      null
    )
  }
  function writeTrial(editor: TrialEditor, field: string, text: string | null) {
    if (trialText(editor, field) === text) return false
    const rows = pending.investigation.filter((row) => row.editor !== editor || row.field !== field)
    if (text !== null) rows.push(Object.freeze({ editor, field, text }))
    pending.investigation = rows
    return true
  }
  function backup() {
    const observation = capture('observation')
    const investigation = capture('investigation')
    const setup = stagedSetup
    const original = new WeakSet(readers.keys())
    return () => {
      // A switch can be rolled back before Vue unmounts the old editors.
      // Those readers still own their fields, so never queue duplicate drafts.
      function unclaimed(context: Context, rows: readonly EditorDraft[]) {
        const live = Array.from(readers).flatMap(([read, scope]) =>
          original.has(read) && contextOf(scope) === context ? read() : [],
        )
        return rows.filter(
          (d) => !live.some((row) => row.editor === d.editor && row.field === d.field),
        )
      }
      restore('observation', unclaimed('observation', observation), setup)
      restore('investigation', unclaimed('investigation', investigation))
    }
  }
  return { register, capture, restore, clear, take, takeSetup, has, backup, trialText, writeTrial }
}

const key: InjectionKey<ReturnType<typeof createDraftRegistry>> = Symbol('workspace drafts')

export function provideWorkspaceDrafts(inspecting: () => boolean) {
  const registry = createDraftRegistry(inspecting)
  provide(key, registry)
  const { capture, restore, clear, backup } = registry
  return Object.assign(capture, { restore, clear, backup })
}

export const draftActivity: InjectionKey<(editing: boolean) => void> = Symbol(
  'workspace draft activity',
)

export function useTrialDrafts() {
  const registry = inject(key)!
  const activity = inject(draftActivity, null)
  return {
    get experiment() {
      return registry.has('investigation', 'experiment')
    },
    get breakup() {
      return registry.has('investigation', 'breakup')
    },
    get any() {
      return this.experiment || this.breakup
    },
    get massText() {
      return registry.trialText('experiment', 'massMg')
    },
    get mass() {
      return this.massText !== null
    },
    get massInvalid() {
      const text = this.massText
      if (text === null) return false
      // This is only the folded indicator. The native field still owns
      // validation and commits, including when a draft is restored.
      const [lo, hi] = experimentLimits.massMg
      const value = Number(text)
      return !(value >= lo && value <= hi)
    },
    clear(editor: TrialEditor, field?: string) {
      if (field !== undefined) {
        if (!registry.writeTrial(editor, field, null)) return
      } else {
        if (!registry.has('investigation', editor)) return
        registry.clear('investigation', editor)
      }
      activity?.(false)
    },
  }
}

export function useNumberDraft(scope: Scope, editor: Editor, field: string) {
  if (scope === 'investigation' && (editor === 'experiment' || editor === 'breakup')) {
    const registry = inject(key)!
    const activity = inject(draftActivity, null)
    return computed({
      get: () => registry.trialText(editor, field),
      set(text: string | null) {
        if (registry.writeTrial(editor, field, text)) activity?.(text !== null)
      },
    })
  }
  const text = ref<string | null>(null)
  const take = useWorkspaceDrafts(scope, () =>
    text.value === null ? [] : [{ editor, field, text: text.value }],
  )
  text.value = take(editor, field) ?? null
  return text
}

export function useWorkspaceDrafts(scope: Scope, read: Reader, form = false) {
  const registry = inject(key, null)
  if (registry) onScopeDispose(registry.register(scope, read))
  const activity = inject(draftActivity, null)
  // Start after initialization so reopening a form or restoring saved text
  // never counts as typing. Closing a form can clear already captured drafts.
  if (activity)
    onScopeDispose(() => {
      if (read().length) activity(false)
    })
  if (activity)
    onMounted(() => {
      watch(
        read,
        (next, previous) => {
          if ((form && !previous.length) || sameSettings(next, previous)) return
          activity(next.length > 0)
        },
        { flush: 'sync' },
      )
    })
  return (editor: Editor, field: string) => registry?.take(scope, editor, field)
}

export function useStagedSetup() {
  return inject(key, null)?.takeSetup
}

export function hasWorkspaceDrafts(context: Context, editor: Editor, field?: string) {
  return inject(key, null)?.has(context, editor, field) ?? false
}

// A valid edit inside Observation settings is still staged until Apply.
// Store shared options once and keep each shower's inactive choices too.
// Location fields supply their own raw and last committed strings.
export function setupDrafts(draft: SetupDraft, includeSearch = true): EditorDraft[] {
  const result: EditorDraft[] = []
  function add(field: string, value: string | boolean | number | null) {
    result.push({ editor: 'setup', field, text: String(value) })
  }
  add('shower', catalogShowerKey(draft.current.shower))
  // Only the working form remembers the request. Looking up a different
  // comet alone is not an edit to the settings about to be applied.
  if (includeSearch && draft.requestedComet) add('comet.requested', draft.requestedComet)
  if (draft.centerComet) add('comet.center', draft.centerComet)
  if (draft.skipOpening) add('opening.skip', true)
  for (const choice of draft.choices) {
    const id = catalogShowerKey(choice.shower)
    for (const key of ['model', 'profile', 'structure', 'minimumMg'] as const)
      add('shower.' + id + '.' + key, choice[key])
  }
  const { options } = draft
  for (const key of [
    'seed',
    'landscapeId',
    'flights',
    'entries',
    'paths',
    'enhanced',
    'spectral',
    'optics',
  ] as const)
    add(key, options[key])
  for (const key of [
    'skyMag',
    'extinction',
    'moonlight',
    'sunlight',
    'sensitivity',
    'limit',
    'azimuthDeg',
    'observerSeed',
  ] as const)
    add('conditions.' + key, options.conditions[key])
  return result
}

export function locationDrafts(
  rows: readonly {
    key: keyof SetupDraft['location']
    raw: string
    committed: string
  }[],
): EditorDraft[] {
  const result: EditorDraft[] = []
  for (const { key, raw, committed } of rows) {
    result.push({ editor: 'setup', field: key, text: raw })
    if (committed !== raw)
      result.push({ editor: 'setup', field: 'committed.' + key, text: committed })
  }
  return result
}
