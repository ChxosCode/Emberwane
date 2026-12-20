import { MS_PER_DAY, utcAt } from '../astronomy/time'

/** Relative positions always refer to the configured start, even after a seek. */
export type ScenarioTime =
  | { readonly kind: 'absolute'; readonly utcMs: number }
  | { readonly kind: 'relative'; readonly offsetMs: number }

const firstStartMs = Date.UTC(1900, 0, 1)
const afterLastStartMs = Date.UTC(2101, 0, 1)

/** The start anchors the arrival query grid, which requires whole milliseconds. */
export function isScenarioStart(value: number): boolean {
  return Number.isSafeInteger(value) && value >= firstStartMs && value < afterLastStartMs
}

export function resolveTime(epochUtcMs: number, time: ScenarioTime): number {
  if (!isScenarioStart(epochUtcMs)) throw new RangeError('Invalid scenario start')

  // Keep fractional milliseconds through the addition. The resulting instant
  // may cross the editor's date boundaries but must fit the astronomical clock.
  if (time.kind === 'absolute' && Number.isFinite(time.utcMs)) return utcAt(time.utcMs, 0)
  if (time.kind === 'relative' && Number.isFinite(time.offsetMs))
    return utcAt(epochUtcMs + time.offsetMs, 0)
  throw new RangeError('Invalid scenario time')
}

/** A usable opening also needs nearby instants. The ephemeris samples the
 * following day and numerical queries reach back before the cursor. */
export function resolveOpeningTime(epochUtcMs: number, time: ScenarioTime): number {
  const instant = resolveTime(epochUtcMs, time)
  utcAt(instant - MS_PER_DAY, 0)
  utcAt(instant + MS_PER_DAY, 0)
  return instant
}
