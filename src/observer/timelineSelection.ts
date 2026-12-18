import { nextTick } from 'vue'
import { MINUTE_MS, type EntryWindow } from './entries'

/** Native keyboard and assistive clicks have no location. Use the displayed
 * cursor at activation, never the wall clock or the time focus entered. */
export function nearestTick<T>(
  event: MouseEvent,
  window: Pick<EntryWindow, 'startMs' | 'utcMs'>,
  ticks: readonly T[],
  at: (tick: T) => number,
): T | undefined {
  if (!ticks.length) return
  let target = window.utcMs
  if (event.detail !== 0) {
    const { left, width } = (event.currentTarget as HTMLElement).getBoundingClientRect()
    if (!width) return
    target = window.startMs + ((event.clientX - left) / width) * MINUTE_MS
  }
  // Prefer the later tick on a tie, as on the original pointer timelines.
  return ticks.reduce((a, b) => (Math.abs(at(a) - target) < Math.abs(at(b) - target) ? a : b))
}

/** A changing minute can remove a focused picker or action. Only intervene
 * if this update lost focus, never after someone has moved to another control. */
export async function retainTimelineFocus(
  root: HTMLElement | null,
  fallback: () => HTMLElement | null,
) {
  const active = document.activeElement
  if (!active || !root?.contains(active)) return
  await nextTick()
  if (
    document.activeElement === document.body &&
    (!active.isConnected || active.matches(':disabled'))
  )
    fallback()?.focus()
}
