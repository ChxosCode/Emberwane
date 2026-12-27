import type { VisualEvent } from './carbonWorkspace'

// All values use absolute UTC milliseconds. Even an event before the
// proposed opening keeps its real position; only rehearsal is time-limited.
export function linkedScale(events: readonly VisualEvent[], openingMs: number, until = 0) {
  const ordered = [...events].sort((a, b) => a.entryMs - b.entryMs)
  const first = Math.min(openingMs, ...ordered.map((e) => e.entryMs))
  const last = Math.max(openingMs + Math.max(22000, until), ...ordered.map((e) => e.entryMs + 3000))
  const percent = (ms: number) => (100 * (ms - first)) / (last - first)
  const ticks = ordered.map((e, index) => ({
    event: e,
    // Centers of equal-width cards and the true times they point to.
    center: ((index + 0.5) * 100) / ordered.length,
    position: percent(e.entryMs),
  }))
  return { first, last, ticks, percent }
}
