import { provideGraphVisit } from './graphVisit'
import { computed, nextTick, onBeforeUnmount, ref, watch, type Ref } from 'vue'
import { flightToolFor } from './flightTools'
import { useActionLayout } from './compactLayout'
import { graphSeparate, type FlightLayout } from './flightLayout'
import { useNavigationSurface } from './navigationSurfaces'
import type { FlightInspection } from './useFlightInspection'
import type { SheetSize } from './useInspectorLayout'
import { createInspectorPreview } from './view'

type ElementRef = Readonly<Ref<HTMLElement | null>>

export function useFlightLayout(
  ui: FlightInspection,
  display: FlightLayout,
  root: ElementRef,
  drawer: ElementRef,
) {
  const { compact, rail, narrowRail } = useActionLayout()
  const graph = provideGraphVisit(
    'flight',
    display,
    root,
    computed(() => display.folded),
  )
  const size = computed(() => (display.folded ? 'collapsed' : display.sheet))
  const editing = computed(() => !!ui.panel && !display.folded)
  watch([() => ui.panel, () => ui.selected?.id, () => ui.editorRevision], () => graph.leave(false))
  const layout = computed(() => ({
    'compact-flight': compact.value,
    'side-editor': rail.value,
    'editor-open': editing.value,
    'editor-folded': display.folded,
    'editor-expanded': size.value === 'expanded' && !rail.value,
    'graph-shown': display.shown,
    'graph-visit': graph.visiting,
    'graph-pinned': graph.pinned,
    separate: display.shown && !graph.visiting && graphSeparate(display),
  }))
  let scroll = 0
  function resize(next: SheetSize | 'reopen') {
    const changed = display.folded !== (next === 'collapsed')
    if (next === 'collapsed' && changed) scroll = drawer.value?.scrollTop ?? 0
    if (next === 'expanded' || next === 'intermediate') display.sheet = next
    display.folded = next === 'collapsed'
    if (changed) {
      // Folding replaces the tools with the summary's single reopening handle.
      // Keep focus on the surviving control, even on a keyboard-only visit.
      void nextTick(() => {
        if (!root.value || document.querySelector('dialog[open]')) return
        const handle = display.folded
          ? '.scientific-summary [data-resize-editor]'
          : '.flight-tools [data-resize-editor]'
        root.value.querySelector<HTMLElement>(handle)?.focus({ preventScroll: true })
      })
    }
  }
  function toggleFold() {
    graph.leave(false)
    resize(display.folded ? 'reopen' : 'collapsed')
  }
  useNavigationSurface(
    () => (ui.panel ? (root.value?.querySelector<HTMLElement>('.flyout') ?? null) : null),
    {
      dismiss() {
        if (compact.value && !display.folded) {
          resize('collapsed')
        } else ui.panel = null
      },
      reopen(includeExpanded) {
        if (!includeExpanded && !display.folded) return false
        resize('reopen')
        void nextTick(() => drawer.value?.focus({ preventScroll: true }))
        return true
      },
    },
  )
  watch(
    () => ui.panel,
    (name, previous) => {
      scroll = 0
      resize('reopen')
      // Introduce the plot until the user elects to hide it.
      if (!display.dismissed && name && flightToolFor(name) !== flightToolFor(previous))
        display.shown = true
    },
  )
  watch(
    () => display.folded,
    (folded) => {
      if (!folded && drawer.value) drawer.value.scrollTop = scroll
    },
    { flush: 'post' },
  )

  // Keep projection in canvas coordinates. Observe the actual occupied
  // rectangles, including changes due to the keyboard, text zoom and errors.
  const preview = createInspectorPreview()
  const deckHeight = ref(0)
  function measure() {
    const page = root.value
    const deck = page?.querySelector<HTMLElement>('.ui-deck')
    const editor = page?.querySelector<HTMLElement>('.flyout')
    const chart = page?.querySelector<HTMLElement>('.flight-chart')
    const toolbar = page?.parentElement?.querySelector('header')
    if (
      !page ||
      !deck?.offsetHeight ||
      !editor ||
      !toolbar ||
      !ui.inspecting ||
      ui.trainMode ||
      ui.recoveryMode
    )
      return
    const bounds = page.getBoundingClientRect()
    const header = toolbar.getBoundingClientRect().bottom - bounds.top
    const bottom = bounds.bottom - deck.getBoundingClientRect().top
    deckHeight.value = deck.offsetHeight
    const beside = rail.value || !compact.value
    const panel = (graph.visiting && chart ? chart : editor).getBoundingClientRect()
    const plot = chart?.getBoundingClientRect()
    const lifted =
      !graph.visiting &&
      (graph.pinned || (display.shown && graphSeparate(display))) &&
      !!plot?.height
    const gap = compact.value ? 4 : 8
    const top = Math.max(0, header + gap)
    const occupiedBottom = Math.max(
      bottom,
      !beside ? bounds.bottom - panel.top : 0,
      !beside && plot?.height ? bounds.bottom - plot.top : 0,
      lifted && plot ? bounds.bottom - plot.top : 0,
    )
    const left = beside ? panel.right - bounds.left + gap : 0
    ui.preview = preview(bounds.width, bounds.height, bottom, {
      header: top,
      leftInset: left,
      bottomInset: occupiedBottom + gap,
    })
  }
  // At extreme page magnification only one surface fits between the
  // header and playback. Keep the requested control within the shared
  // scrollport, including a slider that already held keyboard focus.
  function reveal(target: Element | null) {
    const stack = root.value?.querySelector<HTMLElement>('.flight-stack')
    if (target && stack?.contains(target) && stack.scrollHeight > stack.clientHeight)
      target.scrollIntoView({ block: 'nearest', inline: 'nearest' })
  }
  watch(
    () => display.shown,
    (shown) => {
      if (shown && !editing.value)
        void nextTick(() => reveal(root.value?.querySelector('.flight-chart select') ?? null))
    },
    { flush: 'post' },
  )
  const observer = new ResizeObserver(schedule)
  watch(
    root,
    (page) => {
      observer.disconnect()
      if (!page) return
      for (const el of [
        page,
        page.querySelector('.flyout'),
        page.querySelector('.ui-deck'),
        page.querySelector('.flight-chart'),
        page.parentElement?.querySelector('header'),
      ]) {
        if (el) observer.observe(el)
      }
      measure()
    },
    { flush: 'post' },
  )
  let frame = 0
  function schedule() {
    cancelAnimationFrame(frame)
    frame = requestAnimationFrame(() => {
      measure()
      reveal(document.activeElement)
    })
  }
  window.addEventListener('resize', schedule)
  window.visualViewport?.addEventListener('scroll', schedule)
  watch(layout, measure, { flush: 'post' })
  onBeforeUnmount(() => {
    observer.disconnect()
    window.removeEventListener('resize', schedule)
    window.visualViewport?.removeEventListener('scroll', schedule)
    cancelAnimationFrame(frame)
  })
  return { graph, compact, rail, narrowRail, size, editing, layout, resize, toggleFold, deckHeight }
}
