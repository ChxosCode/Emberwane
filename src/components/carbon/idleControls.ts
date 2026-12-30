import { onBeforeUnmount, onMounted, ref, watch, type Ref } from 'vue'

// Manual hiding always wins. Passive movement only restores controls the
// idle timer hid, never a deliberate immersion session.
export function useIdleControls(hidden: Ref<boolean>, blocked: () => boolean, hide: () => void) {
  const enabled = ref(false)
  const key = 'emberwane.autoHide'
  try {
    enabled.value = window.localStorage.getItem(key) === 'on'
  } catch {
    /* Device preference is optional */
  }
  const automatic = ref(false)
  let timer: number | undefined
  function schedule() {
    clearTimeout(timer)
    if (!enabled.value || hidden.value || blocked() || document.hidden) return
    timer = window.setTimeout(() => {
      if (
        blocked() ||
        document.hidden ||
        document.querySelector(
          'dialog[open], .hud :focus-visible, .hud input:focus, .hud select:focus, .hud .essentials.extended, .sky-feedback [role=alert]',
        )
      )
        return schedule()
      automatic.value = true
      hide()
    }, 5000)
  }
  function activity(event: Event) {
    // Focus is moved to the canvas when hiding. That focus change isn't
    // user input, and a tap already has its own reveal handler.
    if (
      automatic.value &&
      (event.type === 'wheel' ||
        event.type === 'pointermove' ||
        (event instanceof KeyboardEvent && !['h', 'escape'].includes(event.key.toLowerCase())))
    )
      hidden.value = false
    schedule()
  }
  watch(
    hidden,
    (hide) => {
      if (!hide) automatic.value = false
      schedule()
    },
    { flush: 'sync' },
  )
  watch(blocked, schedule)
  watch(enabled, () => {
    try {
      window.localStorage.setItem(key, enabled.value ? 'on' : 'off')
    } catch {
      /* Use session preference */
    }
    schedule()
  })
  const events = [
    'pointermove',
    'pointerdown',
    'wheel',
    'keydown',
    'focusin',
    'visibilitychange',
  ] as const
  onMounted(() => {
    for (const event of events)
      document.addEventListener(event, activity, { passive: true, capture: true })
    schedule()
  })
  onBeforeUnmount(() => {
    clearTimeout(timer)
    for (const event of events) document.removeEventListener(event, activity, true)
  })
  return { automatic, enabled }
}
