import type { FlightInspection } from './useFlightInspection'
import { minimumSpanMs } from './flightZoomLimits'
export { minimumSpanMs }
export const graphZoomStep = 1.5
export type FlightRange = readonly [number, number] | null

/** A null range follows the entire flight as its physical solution changes.
 * Pinch/wheel supply their own anchor. Buttons and keys use the cursor. */
export function zoomFlight(
  { start, stop, utcMs }: Pick<FlightInspection, 'start' | 'stop' | 'utcMs'>,
  range: FlightRange,
  factor: number,
  anchorMs: number,
): FlightRange {
  const from = range?.[0] ?? start
  const span = (range?.[1] ?? stop) - from
  const next = Math.max(minimumSpanMs, span * factor)
  // Absolute UTC timestamps have sub-millisecond rounding error after a
  // zoom step and its inverse. Snap that last fraction back to Full.
  if (next >= stop - start - 0.001) return null
  if (next === span) return range
  const x = Math.min(utcMs, Math.max(utcMs - next, anchorMs - ((anchorMs - from) * next) / span))
  const left = Math.max(start, Math.min(stop - next, x))
  return [left, left + next]
}
