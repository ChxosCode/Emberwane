import { onScopeDispose, ref } from 'vue'
import { tapTolerance } from './pointerGesture'

export const gripDistance = 24
type Direction = 'up' | 'down' | 'left' | 'right'

// Movement between the tap tolerance and the snap distance is deliberately
// neutral. Pulling back across the threshold before release cancels the snap.
export function gripDirection(dx: number, dy: number, rail: boolean): Direction | null {
  const along = rail ? dx : dy
  const across = rail ? dy : dx
  if (Math.abs(along) < gripDistance || Math.abs(along) <= Math.abs(across)) return null
  if (rail) return along < 0 ? 'left' : 'right'
  return along < 0 ? 'up' : 'down'
}

/** Only preview the direction during a drag. Resizing the measured sky at
 * every pointer event would move the content under the user's hand. */
export function useGrip<T>(
  rail: () => boolean,
  target: (delta: number | 'tap') => T | null,
  commit: (value: T) => void,
) {
  const cue = ref<Direction | null>(null)
  let start: {
    id: number
    x: number
    y: number
    moved: boolean
    listeners: AbortController
  } | null = null
  let tapped = false

  function cancel() {
    start?.listeners.abort()
    start = null
    cue.value = null
  }
  onScopeDispose(cancel)

  function pointerdown(event: PointerEvent) {
    tapped = false
    if (!event.isPrimary || event.button !== 0) return
    const listeners = new AbortController()
    const options = { signal: listeners.signal }
    start = { id: event.pointerId, x: event.clientX, y: event.clientY, moved: false, listeners }
    const handle = event.currentTarget as HTMLElement
    handle.setPointerCapture(event.pointerId)
    // A second finger (even on a sibling), rotation or focus loss invalidates
    // the original press before the grip can act in a different layout.
    window.addEventListener('pointerdown', cancel, { ...options, capture: true })
    // Hiding the interface moves focus to the canvas, but pointer capture
    // may survive until after the controls are shown again.
    document.addEventListener(
      'focusin',
      (e) => {
        if (e.target instanceof Node && !handle.contains(e.target)) cancel()
      },
      options,
    )
    window.addEventListener('resize', cancel, options)
    document.addEventListener('fullscreenchange', cancel, options)
    window.addEventListener('blur', cancel, options)
    document.addEventListener('visibilitychange', cancel, options)
  }
  function pointermove(event: PointerEvent) {
    if (!start || event.pointerId !== start.id) return
    const dx = event.clientX - start.x
    const dy = event.clientY - start.y
    if (Math.hypot(dx, dy) >= tapTolerance) start.moved = true
    const direction = gripDirection(dx, dy, rail())
    const next = direction && target(rail() ? dx : dy)
    cue.value = next === null ? null : direction
    return next
  }
  function pointerup(event: PointerEvent) {
    if (!start || event.pointerId !== start.id) return
    const next = pointermove(event)
    tapped = !start.moved
    cancel()
    if (next != null) commit(next)
  }
  function abort(event: PointerEvent) {
    if (start?.id === event.pointerId) cancel()
  }
  function click(event: MouseEvent) {
    // Native keyboard/assistive activation has no pointer sequence.
    if (event.detail && !tapped) return
    tapped = false
    const next = target('tap')
    if (next !== null) commit(next)
  }

  return {
    cue,
    events: {
      pointerdown,
      pointermove,
      pointerup,
      pointercancel: abort,
      lostpointercapture: abort,
      click,
    },
  }
}
