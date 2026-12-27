import {
  computed,
  inject,
  nextTick,
  provide,
  reactive,
  ref,
  shallowRef,
  watch,
  type InjectionKey,
  type Ref,
} from 'vue'
import { useNavigationSurface } from './navigationSurfaces'
import { useCompactPanel } from './usePanelFocus'
import type { FlightLayout } from './flightLayout'

type Workspace = 'flight' | 'train' | 'recovery'
type ElementRef = Readonly<Ref<HTMLElement | null>>

// Only the explicit disclosure choices outlive the inspection. The editor,
// draft, chart window and pin remain owned by their existing workspace.
export const graphPreferences: InjectionKey<Record<Workspace, boolean>> =
  Symbol('graph adjustments')
const visitKey: InjectionKey<ReturnType<typeof provideGraphVisit>> = Symbol('graph visit')

export function provideGraphVisit(
  kind: Workspace,
  display: FlightLayout,
  root: ElementRef,
  folded: Readonly<Ref<boolean>>,
) {
  const preferences = inject(graphPreferences)!
  // Keep both the drawer and the containing scroll area. On a very small
  // screen either can be the scroll owner. All stay mounted for the visit.
  function remember() {
    return Array.from(
      root.value!.querySelectorAll<HTMLElement>(
        '.flight-stack, .study-stack, .study-flyout, .drawer, .study-editor, .facts',
      ),
      (element) => ({ element, top: element.scrollTop }),
    )
  }
  const origin = shallowRef<ReturnType<typeof remember> | null>(null)
  const visiting = computed(() => origin.value !== null)
  const cramped = useCompactPanel('(max-height: 299px), (max-width: 559px) and (max-height: 420px)')
  const pinned = computed(
    () => display.pinned && display.shown && !visiting.value && !cramped.value,
  )
  // A short viewport may lend the adjustment's space to the curve.
  // Never close an active correction. Shrinking alone does not change
  // the user's preference, and the value remains available on demand.
  const short = useCompactPanel('(max-height: 235px), (max-width: 559px) and (max-height: 368px)')
  const forcedOpen = ref(false)
  watch(short, (tight) => {
    forcedOpen.value = tight && !!root.value?.querySelector('.graph-adjustment:focus-within')
  })
  const expanded = computed(() => preferences[kind] && (!short.value || forcedOpen.value))
  function focus(selector: string) {
    void nextTick(() => {
      if (document.querySelector('dialog[open]')) return
      const control = root.value?.querySelector<HTMLElement>(selector)
      control?.focus({ preventScroll: true })
      control?.scrollIntoView({ block: 'nearest', inline: 'nearest' })
    })
  }
  function enter() {
    if (!display.shown || visiting.value || !root.value) return
    forcedOpen.value = false
    origin.value = remember()
    focus('[data-graph-return]')
  }
  function leave(restoreFocus = true) {
    const parked = origin.value
    if (!parked) return
    origin.value = null
    void nextTick(() => {
      if (!root.value || visiting.value) return
      for (const { element, top } of parked) if (element.isConnected) element.scrollTop = top
      if (restoreFocus && !document.querySelector('dialog[open]'))
        root.value.querySelector<HTMLElement>('[data-visit-graph]')?.focus({ preventScroll: true })
    })
  }
  function adjust() {
    const open = !expanded.value
    preferences[kind] = open
    forcedOpen.value = short.value && open
    if (expanded.value)
      focus(
        '.graph-adjustment input[type=number], .graph-adjustment button[aria-pressed=true], .graph-adjustment [role=group]:not(:has([aria-pressed=true])) button:first-child',
      )
    else focus('[data-adjust-graph]')
  }
  useNavigationSurface(
    () =>
      visiting.value ? (root.value?.querySelector<HTMLElement>('.visit-actions') ?? null) : null,
    {
      overlay: true,
      dismiss() {
        if (expanded.value) adjust()
        else leave()
      },
    },
  )
  watch([() => display.shown, folded], () => leave(false))
  const size = computed(() => (visiting.value || display.pinned ? 'normal' : display.graphSize))
  const controls = reactive({
    visiting,
    folded,
    pinned,
    expanded,
    display,
    size,
    enter,
    leave,
    adjust,
  })
  provide(visitKey, controls)
  return controls
}
export function useGraphVisit() {
  return inject(visitKey)!
}
