import { onScopeDispose, ref } from 'vue'

/** The visible status updates immediately. Wait for rapid scientific edits
 * to settle before speaking a result, and retire it on the next request. */
export function useCalculationNotice() {
  const notice = ref('')
  let timer: ReturnType<typeof setTimeout> | undefined
  function clear() {
    clearTimeout(timer)
    notice.value = ''
  }
  function announce(text: string, timing: 'now' | 'settled') {
    clear()
    const publish = () => {
      if (!document.hidden) notice.value = text
    }
    if (timing === 'now') publish()
    else timer = setTimeout(publish, 250)
  }
  onScopeDispose(clear)
  return { notice, announce, clear }
}
