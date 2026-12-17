import { onScopeDispose, ref } from 'vue'

/** One live platform preference shared by independent display options. */
export function useReducedMotion() {
  const media = globalThis.matchMedia?.('(prefers-reduced-motion: reduce)')
  const reduced = ref(!!media?.matches)
  if (media) {
    const update = () => (reduced.value = media.matches)
    media.addEventListener('change', update)
    onScopeDispose(() => media.removeEventListener('change', update))
  }
  return reduced
}
