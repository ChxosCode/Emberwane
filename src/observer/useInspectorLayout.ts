import { provideGraphVisit } from './graphVisit'
import { computed, nextTick, onBeforeUnmount, ref, watch, type Ref } from 'vue'
import type { FlightInspection } from './useFlightInspection'
import { createInspectorPreview } from './view'
import { useActionLayout } from './compactLayout'
import { useNavigationSurface } from './navigationSurfaces'
import { gripDistance, useGrip } from './useGrip'
import { graphSeparate, type FlightLayout } from './flightLayout'

type ElementRef = Readonly<Ref<HTMLElement | null>>
export type SheetSize = 'collapsed' | 'intermediate' | 'expanded'
export function draggedSize(start: SheetSize, delta: number): SheetSize {
  if (Math.abs(delta) < gripDistance) return start
  if (delta < 0) return start === 'collapsed' ? 'intermediate' : 'expanded'
  return start === 'expanded' ? 'intermediate' : 'collapsed'
}

/** Fold and move study panels without modifying the event, clock or chart window.
 * The applied open flag remains in the existing Train / Recovery checkpoint.
 * Size, graph visibility and docking belong to the current inspection only. */
export function useInspectorLayout(
  ui: FlightInspection,
  display: FlightLayout,
  root: ElementRef,
  drawer: ElementRef,
  open: Ref<boolean | null>,
) {
  const { compact, rail } = useActionLayout()
  const conditions = computed(() => ui.panel === 'conditions')
  const folded = computed(() => !conditions.value && !(open.value ?? !display.folded))
  const graph = provideGraphVisit(ui.trainMode ? 'train' : 'recovery', display, root, folded)
  const size = computed<SheetSize>(() => (folded.value ? 'collapsed' : display.sheet))
  watch([() => ui.panel, () => ui.selected?.id, () => ui.editorRevision], () => graph.leave(false))
  const layout = computed(() => ({
    'study-compact': compact.value,
    'side-editor': rail.value,
    'editor-folded': folded.value,
    'editor-expanded': size.value === 'expanded' && !rail.value,
    'graph-shown': display.shown,
    'graph-visit': graph.visiting,
    'graph-pinned': graph.pinned,
    separate: display.shown && !graph.visiting && graphSeparate(display),
  }))
  function focusHandle() {
    const handle = root.value?.querySelector<HTMLElement>(
      '.study-flyout .handle-grip, .study-flyout .scientific-summary [data-resize-editor]',
    )
    handle?.focus({ preventScroll: true })
    handle?.scrollIntoView({ block: 'nearest', inline: 'nearest' })
  }
  function resize(next: SheetSize | 'reopen') {
    if (next === 'collapsed' && conditions.value) {
      ui.panel = null
      return
    }
    if (next === 'intermediate' || next === 'expanded') display.sheet = next
    const changed = folded.value !== (next === 'collapsed')
    if (!conditions.value) {
      display.folded = next === 'collapsed'
      open.value = !display.folded
    }
    if (changed) void nextTick(focusHandle)
  }
  function toggleFold() {
    graph.leave(false)
    resize(folded.value ? 'reopen' : 'collapsed')
  }
  const { events, cue } = useGrip<SheetSize | 'reopen'>(
    () => rail.value,
    (delta) => {
      if (delta === 'tap') return 'collapsed'
      if (rail.value) return delta < 0 ? 'collapsed' : null
      const next = draggedSize(size.value, delta)
      return next === size.value ? null : next
    },
    resize,
  )
  // A folded summary is still interactive. Once folded, Esc can return to Flight.
  useNavigationSurface(() => (folded.value ? null : drawer.value), {
    dismiss() {
      resize('collapsed')
    },
    reopen(includeExpanded) {
      if (!includeExpanded && !folded.value) return false
      resize('reopen')
      return true
    },
  })
  const deckHeight = ref(0)
  const preview = createInspectorPreview()
  function measure() {
    const page = root.value
    const deck = page?.querySelector<HTMLElement>('.ui-deck')
    const stack = page?.querySelector<HTMLElement>('.study-stack')
    const plot = page?.querySelector<HTMLElement>('.study-chart')
    if (!page || !deck?.offsetHeight || !stack || !(ui.trainMode || ui.recoveryMode)) return
    const bounds = page.getBoundingClientRect()
    const tools = page.parentElement?.querySelector('header')?.getBoundingClientRect()
    const box = stack.getBoundingClientRect()
    const bottom = bounds.bottom - deck.getBoundingClientRect().top
    const beside = !compact.value || rail.value
    const lifted =
      !graph.visiting &&
      (graph.pinned ||
        (display.shown && graphSeparate(display) && !rail.value && !compact.value)) &&
      plot?.offsetHeight
    deckHeight.value = deck.offsetHeight
    ui.preview = preview(bounds.width, bounds.height, bottom, {
      header: Math.max(0, (tools?.bottom ?? bounds.top) - bounds.top + 4),
      leftInset: beside ? box.right - bounds.left + 8 : 0,
      bottomInset:
        Math.max(
          bottom,
          !beside ? bounds.bottom - box.top : 0,
          lifted ? bounds.bottom - plot.getBoundingClientRect().top : 0,
        ) + 6,
    })
  }
  let frame = 0
  function schedule() {
    cancelAnimationFrame(frame)
    frame = requestAnimationFrame(() => {
      measure()
      const active = document.activeElement
      const stack = root.value?.querySelector<HTMLElement>('.study-stack')
      if (active && stack?.contains(active) && stack.scrollHeight > stack.clientHeight)
        active.scrollIntoView({ block: 'nearest', inline: 'nearest' })
    })
  }
  const observer = new ResizeObserver(schedule)
  watch(
    root,
    (page) => {
      observer.disconnect()
      if (!page) return
      for (const el of [
        page,
        page.querySelector('.ui-deck'),
        page.querySelector('.study-stack'),
        page.querySelector('.study-chart'),
        page.parentElement?.querySelector('header'),
      ]) {
        if (el) observer.observe(el)
      }
      measure()
    },
    { flush: 'post' },
  )
  watch([layout, deckHeight, () => display.graphSize], measure, { flush: 'post' })
  watch([compact, rail], async () => {
    const focused = document.activeElement
    if (graph.visiting) return
    if (!(focused instanceof HTMLElement) || !root.value?.contains(focused)) return
    await nextTick()
    if (!focused.getClientRects().length || focused.closest('[inert]')) focusHandle()
    else if (drawer.value?.contains(focused)) focused.scrollIntoView({ block: 'nearest' })
  })
  window.addEventListener('resize', schedule)
  window.visualViewport?.addEventListener('scroll', schedule)
  onBeforeUnmount(() => {
    cancelAnimationFrame(frame)
    observer.disconnect()
    window.removeEventListener('resize', schedule)
    window.visualViewport?.removeEventListener('scroll', schedule)
  })
  return {
    graph,
    compact,
    rail,
    conditions,
    folded,
    size,
    resize,
    toggleFold,
    layout,
    deckHeight,
    measure,
    events,
    cue,
  }
}
