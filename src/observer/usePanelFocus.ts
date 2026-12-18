import { nextTick, watch, onBeforeUnmount, ref, type Ref } from 'vue'

export function availableFocusTarget(el: HTMLElement) {
  return (
    el.getClientRects().length > 0 &&
    !el.closest('[inert]') &&
    !el.matches(':disabled') &&
    getComputedStyle(el).visibility === 'visible'
  )
}

/** Keep a nonmodal inspector in the normal tab order. A launcher can be
 * remounted on close (e.g. the flight facts or collapsed train controls). */
export function usePanelFocus(
  panel: Readonly<Ref<HTMLElement | null>>,
  current: () => string | null,
  fallback: string | (() => string),
  compactFallback?: string,
) {
  let opener: HTMLElement | null = null
  let label: string | null = null
  watch(current, async (name, previous) => {
    const active = document.activeElement
    if (name && (!previous || (active && !panel.value?.contains(active)))) {
      opener = active instanceof HTMLElement && active !== document.body ? active : null
      label = opener?.getAttribute('aria-label') ?? null
    }
    await nextTick()
    if (current() !== name || document.querySelector('dialog[open]')) return
    const restoredStudy = previous === 'conditions' && (name === 'observer' || name === 'train')
    if (name && !restoredStudy) {
      if (!panel.value?.contains(document.activeElement))
        panel.value?.focus({ preventScroll: true })
      return
    }
    const find = (text: string) =>
      Array.from(document.querySelectorAll<HTMLElement>('button[aria-label]')).find(
        (el) => el.getAttribute('aria-label') === text && availableFocusTarget(el),
      )
    const target =
      opener && availableFocusTarget(opener)
        ? opener
        : (label && find(label)) ||
          find(typeof fallback === 'function' ? fallback() : fallback) ||
          (compactFallback && find(compactFallback)) ||
          undefined
    target?.focus({ preventScroll: true })
    opener = null
    label = null
  })
}

export function useCompactPanel(query: string) {
  const media = window.matchMedia(query)
  const compact = ref(media.matches)
  function updateLayout() {
    compact.value = media.matches
  }
  media.addEventListener('change', updateLayout)
  onBeforeUnmount(() => media.removeEventListener('change', updateLayout))
  return compact
}
