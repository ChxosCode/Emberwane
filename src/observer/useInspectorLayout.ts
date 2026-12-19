import { computed, nextTick, onBeforeUnmount, ref, watch, type Ref } from 'vue'
import type { FlightInspection } from './useFlightInspection'
import { previewRect } from './view'
import { useCompactPanel } from './usePanelFocus'
import { compactQuery } from './compactLayout'
import { useNavigationSurface } from './navigationSurfaces'
import { gripDistance } from './useGrip'

type Workspace = 'flight' | 'train' | 'recovery'
type Panel = Readonly<Ref<HTMLElement | null>>
export type SheetSize = 'collapsed' | 'intermediate' | 'expanded'
const sizes: Record<Workspace, Exclude<SheetSize, 'collapsed'>> = {
  flight: 'intermediate',
  train: 'intermediate',
  recovery: 'intermediate',
}
export function draggedSize(start: SheetSize, delta: number): SheetSize {
  if (Math.abs(delta) < gripDistance) return start
  if (delta < 0) return start === 'collapsed' ? 'intermediate' : 'expanded'
  return start === 'expanded' ? 'intermediate' : 'collapsed'
}

export function useInspectorLayout(
  ui: FlightInspection,
  workspace: Workspace,
  root: Panel,
  panel: Panel,
  active: () => string | null,
  close: () => void,
) {
  const compact = useCompactPanel(compactQuery)
  const short = useCompactPanel(
    '(max-height: 420px) and (max-width:760px), (max-height: 500px) and (max-width:439px)',
  )
  const landscape = useCompactPanel('(orientation: landscape) and (min-width: 560px)')
  const rail = computed(() => compact.value && landscape.value)
  const size = ref<SheetSize>(sizes[workspace])
  const folded = computed(() => compact.value && size.value === 'collapsed')
  const editing = computed(() => compact.value && !!active() && !folded.value)
  const layout = computed(() => ({
    'compact-inspector': compact.value,
    'side-editor': rail.value,
    'editor-open': editing.value,
    'editor-folded': folded.value && !!active(),
    'editor-expanded': !rail.value && size.value === 'expanded',
  }))
  let scroll = 0
  function resize(value: SheetSize | 'reopen') {
    const next = value === 'reopen' ? sizes[workspace] : value
    if (next === 'collapsed') scroll = panel.value?.scrollTop ?? 0
    else sizes[workspace] = next
    size.value = next
  }
  useNavigationSurface(() => panel.value, {
    dismiss() {
      if (editing.value) {
        // Keep focus on the surviving grip. A resize-related blur must
        // leave any unsubmitted text in the mounted editor.
        panel.value
          ?.querySelector<HTMLElement>('[data-resize-editor]')
          ?.focus({ preventScroll: true })
        resize('collapsed')
      } else close()
    },
    reopen(includeExpanded) {
      if (!includeExpanded && !folded.value) return false
      if (folded.value) resize('reopen')
      void nextTick(() => panel.value?.focus({ preventScroll: true }))
      return true
    },
  })
  watch(active, (name, prev) => {
    if (!name || !prev || folded.value) size.value = sizes[workspace]
    scroll = 0
  })
  watch(
    folded,
    (closed, wasClosed) => {
      if (wasClosed && !closed && panel.value) panel.value.scrollTop = scroll
    },
    { flush: 'post' },
  )

  // Read finalized bounds for the projection. Flight's editor shares a grid
  // with the timeline. Feeding deckHeight back into that observed drawer's
  // size would create a second layout in the same observer delivery.
  const deckHeight = ref(0)
  function measure() {
    const page = root.value
    const deck = page?.querySelector<HTMLElement>('.ui-deck')
    if (!page || !deck || !deck.offsetHeight || !ui.inspecting) return
    deckHeight.value = deck.offsetHeight
    const bounds = page.getBoundingClientRect()
    const bottom = bounds.bottom - deck.getBoundingClientRect().top
    const edge = panel.value
    const header = page.parentElement?.querySelector('header')?.getBoundingClientRect().bottom ?? 52
    const rect = previewRect(
      bounds.width,
      bounds.height,
      bottom,
      compact.value
        ? {
            header: Math.ceil(header - bounds.top + 4),
            leftInset: edge && rail.value && editing.value ? edge.offsetWidth : 0,
            bottomInset: edge && !rail.value ? bottom + edge.offsetHeight : 0,
          }
        : undefined,
    )
    // A fully expanded editor leaves no usable projection. Keep the last
    // view for a hidden HUD and avoid a near-zero camera or focal length.
    if (rect.height < 40 && ui.preview) return
    const prev = ui.preview
    if (
      !prev ||
      prev.width !== rect.width ||
      prev.height !== rect.height ||
      prev.left !== rect.left ||
      prev.top !== rect.top
    )
      ui.preview = rect
  }
  const observer = new ResizeObserver(measure)
  watch(
    [root, panel],
    ([page, sheet]) => {
      observer.disconnect()
      if (!page) return
      for (const el of [
        page,
        page.querySelector('.ui-deck'),
        sheet,
        page.parentElement?.querySelector('header'),
      ]) {
        if (el) observer.observe(el)
      }
      measure()
    },
    { flush: 'post' },
  )
  watch([compact, rail, size, active, deckHeight], measure, { flush: 'post' })
  watch([compact, rail], async () => {
    const focused = document.activeElement
    await nextTick()
    if (!(focused instanceof HTMLElement) || !root.value?.contains(focused)) return
    if (!focused.getClientRects().length || focused.closest('[inert]'))
      (panel.value ?? root.value.querySelector<HTMLElement>('.ui-deck .ui-primary'))?.focus()
    else if (panel.value?.contains(focused) && focused !== panel.value)
      focused.scrollIntoView({ block: 'nearest' })
  })
  onBeforeUnmount(() => observer.disconnect())
  return { compact, short, rail, editing, layout, folded, size, resize, deckHeight, measure }
}
