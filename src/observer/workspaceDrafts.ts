import { inject, onScopeDispose, provide, type InjectionKey } from 'vue'
import type { EditorDraft } from '../persistence/workspace'
import { showerKey } from '../simulation/showers'
import type { SetupDraft } from './setupDraft'

type Context = 'observation' | 'investigation'
type Scope = Context | 'current'
type Reader = () => readonly EditorDraft[]

// Editors retain ownership of raw text. Read only on explicit capture, with
// distinct buckets for parked map controls and active scientific controls.
export function createDraftRegistry(inspecting: () => boolean) {
  const readers = new Map<Reader, Scope>()
  function register(scope: Scope, reader: Reader) {
    readers.set(reader, scope)
    return () => readers.delete(reader)
  }
  function capture(context: Context): readonly EditorDraft[] {
    const current = inspecting() ? 'investigation' : 'observation'
    const drafts: EditorDraft[] = []
    for (const [read, scope] of readers) {
      if ((scope === 'current' ? current : scope) !== context) continue
      for (const draft of read()) drafts.push(Object.freeze({ ...draft }))
    }
    return Object.freeze(drafts)
  }
  return { register, capture }
}

const key: InjectionKey<ReturnType<typeof createDraftRegistry>['register']> =
  Symbol('workspace drafts')

export function provideWorkspaceDrafts(inspecting: () => boolean) {
  const { register, capture } = createDraftRegistry(inspecting)
  provide(key, register)
  return capture
}

export function useWorkspaceDrafts(scope: Scope, read: Reader) {
  const register = inject(key, null)
  if (register) onScopeDispose(register(scope, read))
}

// A valid edit inside Observation settings is still staged until Apply.
// Store shared options once and keep each shower's inactive choices too.
// Location fields supply their own raw and last committed strings.
export function setupDrafts(draft: SetupDraft): EditorDraft[] {
  const result: EditorDraft[] = []
  function add(field: string, value: string | boolean | number | null) {
    result.push({ editor: 'setup', field, text: String(value) })
  }
  add('shower', showerKey(draft.current.shower))
  for (const choice of draft.choices) {
    const id = showerKey(choice.shower)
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
