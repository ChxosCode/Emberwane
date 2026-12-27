import {
  computed,
  onBeforeUnmount,
  shallowReactive,
  shallowRef,
  type InjectionKey,
  type ShallowRef,
} from 'vue'
import type { Horizontal } from '../astronomy/frames'
import type { ScenarioSky } from '../scenarios'
import { copyName, meteorNameError, withName } from '../scenarios/meteors/names'
import { duplicateMeteor, type AuthoredId, type AuthoredMeteor } from '../scenarios/meteors'
import type { FlightSolution } from '../simulation/solutions'
import { captureMeteor, newMeteorId } from './authoredMeteor'
import { prepareAuthored, type AppliedMeteor, type AuthoredSky } from './authoredSky'
import type { FlightInspection } from './useFlightInspection'
import type { ObservationCapture } from './scenarioCapture'
import { sameSettings } from './workProtection'

export interface Visibility {
  reason: string
  warning: string
  mag: number | null
  candidate?: boolean
  receivedMs?: number
  direction?: Horizontal | null
}
export interface PlacementEdit {
  readonly previous: AuthoredSky
  readonly sky: ScenarioSky
  readonly event: AppliedMeteor
  readonly base: AuthoredMeteor
  readonly currentUtcMs: number
  readonly duplicate: boolean
}
type Commands = {
  savedId: () => string | undefined
  epoch: () => number | undefined
  cursor: () => number
  sky: ShallowRef<AuthoredSky>
  ui: FlightInspection
  capture: () => ObservationCapture
  hasDrafts: () => boolean
  hold: (active: boolean) => void
  commit: (sky: AuthoredSky, id: string, undo: boolean) => void
  inspect: (event: AppliedMeteor) => void
  watch: (event: AppliedMeteor) => void
  visible: (flight: FlightSolution) => Visibility
  flights: () => boolean
  sourcePresent: (event: AppliedMeteor) => boolean
}
type Change = { definitions: readonly AuthoredMeteor[]; id: AuthoredId }
export type MeteorEdit = 'edit' | 'duplicate' | 'rename' | 'remove'
type Page = 'rename' | 'edit' | 'list' | 'review' | 'remove' | 'undo' | 'applied'
export type MeteorActions = ReturnType<typeof useMeteorActions>
export const meteorActionsKey: InjectionKey<MeteorActions> = Symbol('authored meteor actions')

export function useMeteorActions({
  sky,
  cursor,
  epoch,
  savedId,
  ui,
  capture,
  hasDrafts,
  hold,
  commit,
  inspect,
  watch,
  visible,
  flights,
  sourcePresent,
}: Commands) {
  let pending: AbortController | undefined
  const beforeInterruption = shallowRef<() => void>()
  let fromList = false
  // Only a dialog launched by the live navigator bypasses the original
  // held list. Closing or cancelling returns to the ID that opened it.
  let navigation: { id: AuthoredId; finish: (id: AuthoredId | null) => void } | undefined
  const state = shallowReactive({
    page: null as Page | null,
    target: null as AppliedMeteor | null,
    edit: null as PlacementEdit | null,
    focus: null as AuthoredId | null,
    id: null as AuthoredId | null,
    role: 'replacement' as AuthoredMeteor['role'],
    delay: 5 as 0 | 5 | 10,
    name: '',
    look: 'sky' as 'sky' | 'A' | 'B' | 'keep',
    undo: null as Change | null,
    notice: '',
    error: '',
    busy: false,
  })
  function show(page: Page) {
    fromList = state.page === 'list'
    if (!state.page) hold(true)
    state.page = page
    state.error = ''
  }
  function close() {
    pending?.abort()
    pending = undefined
    state.busy = false
    state.error = ''
    state.target = null
    state.edit = null
    state.focus = null
    state.id = null
    if (state.page) hold(false)
    state.page = null
    const origin = navigation
    navigation = undefined
    if (origin) origin.finish(sky.value.find(origin.id) ? origin.id : null)
  }
  function reset() {
    navigation = undefined
    close()
    state.undo = null
    state.notice = ''
  }
  onBeforeUnmount(reset)
  function review() {
    state.target = ui.applied ?? null
    state.id = state.target?.definition.id ?? newMeteorId()
    state.role = state.target?.definition.role ?? 'replacement'
    state.delay = 5
    state.look = state.target?.definition.appearance ? 'keep' : 'sky'
    show('review')
  }
  function project(id: AuthoredId) {
    const current = capture()
    if (!current.ok) throw Error(current.message ?? 'The observation is not ready.')
    const result = captureMeteor(ui, current.scenario.sky, {
      id,
      role: state.role,
      delaySeconds: state.delay,
      ...(state.look !== 'keep' && { appearance: state.look }),
      hasDrafts: hasDrafts(),
    })
    if (!result.ok) throw Error(result.issues[0]!.message)
    return result.value
  }
  const preview = computed(() => {
    if (state.page !== 'review' || !state.id) return null
    try {
      const value = project(state.id)
      return {
        value,
        issue: '',
        unchanged: sameSettings(value.definition, state.target?.definition),
      }
    } catch (e) {
      return { value: null, issue: (e as Error).message, unchanged: false }
    }
  })
  function edit(event: AppliedMeteor, duplicate = false) {
    const current = capture()
    if (!current.ok) {
      state.error = current.message
      return
    }
    if (sky.value.find(event.entry.id) !== event) return
    const setup = current.scenario.sky
    let base = event.definition
    if (duplicate) {
      const copy = duplicateMeteor(base, newMeteorId(), setup.epochUtcMs)
      if (!copy.ok) {
        state.error = copy.issues[0]!.message
        return
      }
      const name = event.definition.name
      base = name
        ? withName(copy.value.definition, copyName(name, sky.value.definitions))
        : copy.value.definition
    }
    state.edit = {
      previous: sky.value,
      sky: setup,
      event,
      base,
      currentUtcMs: Math.round(cursor()),
      duplicate,
    }
    state.notice = ''
    show('edit')
  }
  function list(id?: AuthoredId) {
    if (navigation && id) navigation.id = id
    state.focus = id ?? null
    state.edit = null
    state.target = null
    state.id = null
    show('list')
  }
  function backToList(id = state.edit?.event.definition.id) {
    if (navigation) {
      if (id) navigation.id = id
      close()
      return
    }
    list(id)
  }
  // The same editor can open from a list, Scenario, or the live navigator.
  // Only a return to the held list keeps the other workspace drafts alive.
  function returnsToList(action: 'cancel' | 'confirm') {
    if (navigation) return false
    return (
      state.page === 'edit' ||
      state.page === 'rename' ||
      (action === 'cancel' && fromList && (state.page === 'remove' || state.page === 'undo'))
    )
  }
  function applyPlacement(edit: PlacementEdit, proposed: AuthoredMeteor, prepared: AuthoredSky) {
    const live = capture()
    const id = edit.base.id
    if (
      state.edit !== edit ||
      sky.value !== edit.previous ||
      !live.ok ||
      !sameSettings(live.scenario.sky, edit.sky) ||
      !sameSettings(prepared.find(id)?.definition, proposed) ||
      prepared.events.length !== edit.previous.events.length + Number(edit.duplicate) ||
      edit.previous.events.some((e) => e.entry.id !== id && prepared.find(e.entry.id) !== e) ||
      (edit.duplicate && sky.value.find(id))
    ) {
      throw Error('The sky changed. Reopen the editor to review this meteor.')
    }
    commit(prepared, id, false)
    state.undo = { definitions: edit.previous.definitions, id }
    state.notice = edit.duplicate ? 'Independent meteor added' : 'Meteor updated in sky'
    backToList(id)
  }
  function rename(event: AppliedMeteor) {
    state.target = event
    state.name = event.definition.name ?? ''
    state.id = event.definition.id
    show('rename')
  }
  const nameError = computed(() => (state.name.trim() ? meteorNameError(state.name.trim()) : ''))
  const canRename = computed(
    () => !nameError.value && state.name.trim() !== (state.target?.definition.name ?? ''),
  )
  function remove(event: AppliedMeteor) {
    state.target = event
    state.id = event.definition.id
    show('remove')
  }
  function fromNavigator(
    event: AppliedMeteor,
    command: MeteorEdit,
    finish: (id: AuthoredId | null) => void,
  ) {
    if (state.page || sky.value.find(event.entry.id) !== event) return false
    if (command === 'rename') rename(event)
    else if (command === 'remove') remove(event)
    else edit(event, command === 'duplicate')
    if (!state.page) return false
    navigation = { id: event.definition.id, finish }
    return true
  }
  function undo() {
    if (!state.undo) return
    state.id = state.undo.id
    show('undo')
  }
  async function confirm() {
    const page = state.page
    const id = state.id
    if (!id || page === 'list' || page === 'edit' || page === 'applied' || !page || pending) return
    const operation = new AbortController()
    pending = operation
    state.busy = true
    state.error = ''
    const previous = sky.value
    try {
      const current = capture()
      if (!current.ok) throw Error(current.message)
      const epoch = current.scenario.sky.epochUtcMs
      let definitions = previous.definitions.filter((m) => m.id !== id)
      let next: AuthoredMeteor | undefined
      if (page === 'undo') {
        if (!state.undo) throw Error('This change can no longer be undone.')
        definitions = [...state.undo.definitions]
      } else {
        if ((previous.find(id) ?? null) !== state.target)
          throw Error('The meteor changed. Review it again.')
        if (page === 'rename') {
          if (!state.target || !canRename.value) return
          definitions.push(withName(state.target.definition, state.name.trim()))
        } else if (page === 'review') {
          next = project(id).definition
          if (sameSettings(next, state.target?.definition)) throw Error('No changes to apply.')
          definitions.push(next)
        }
      }
      const prepared = await prepareAuthored(definitions, epoch, operation.signal, previous)
      operation.signal.throwIfAborted()
      const live = capture()
      if (
        !live.ok ||
        previous !== sky.value ||
        !sameSettings(live.scenario.sky, current.scenario.sky) ||
        (next && !sameSettings(project(id).definition, next))
      )
        throw Error('The sky or experiment changed during preparation. Review it again.')
      commit(prepared, id, page === 'undo')
      state.undo = page === 'undo' ? null : { definitions: previous.definitions, id }
      if (page === 'rename') {
        state.notice = state.name.trim() ? 'Meteor renamed' : 'Automatic label restored'
        backToList(id)
        return
      }
      state.notice =
        page === 'undo'
          ? 'Meteor change undone'
          : page === 'remove'
            ? state.target?.definition.role === 'replacement'
              ? 'Replacement removed'
              : 'Meteor removed'
            : state.target
              ? 'Meteor updated in sky'
              : 'Meteor applied to sky'
      close()
    } catch (e) {
      if (operation.signal.aborted) return
      state.error = e instanceof Error ? e.message : 'Could not prepare the meteor.'
    } finally {
      if (pending === operation) {
        state.busy = false
        pending = undefined
      }
    }
  }
  function play(event: AppliedMeteor) {
    if (sky.value.find(event.entry.id) !== event || visible(event.solution).reason) return
    close()
    watch(event)
  }
  return {
    state,
    preview,
    visible,
    flights,
    sourcePresent,
    fromNavigator,
    cursor,
    review,
    discardsPrivateStudy: () =>
      !!state.id &&
      savedId() === state.id &&
      (state.page === 'remove' ||
        (state.page === 'undo' && !state.undo?.definitions.some((d) => d.id === state.id))),
    edit,
    returnsToList,
    applyPlacement,
    rename,
    nameError,
    canRename,
    epoch,
    cancel: () => {
      if (!returnsToList('cancel')) return close()
      pending?.abort()
      pending = undefined
      state.busy = false
      backToList(state.id ?? undefined)
    },
    remove,
    undo,
    confirm,
    play,
    beforeInterruption,
    interrupt() {
      beforeInterruption.value?.()
      close()
    },
    reset,
    close,
    list,
    viewApplied(event: AppliedMeteor) {
      state.target = event
      show('applied')
    },
    events: computed(() => sky.value.events),
    appliedVisibility: computed(() => (ui.applied ? visible(ui.applied.solution) : null)),
    inspect(event: AppliedMeteor) {
      if (sky.value.find(event.entry.id) !== event) return
      close()
      inspect(event)
    },
    canApply: computed(
      () =>
        ui.trialStatus === 'ready' &&
        ui.current === 'experiment' &&
        !ui.activeBlocked &&
        !hasDrafts(),
    ),
    hasDrafts,
  }
}
