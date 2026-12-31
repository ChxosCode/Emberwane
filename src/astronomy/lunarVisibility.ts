import type { ObserverSite } from './earth'
import type { EclipseEvent } from './lunarEclipse'
import { secondAfter } from './lunarCatalog'
import { observeAt } from './observation'
import { lunarAt } from './lunar'
import { DEG } from './frames'

export interface EclipseCircumstances {
  /** Moon center at or above the geometric horizon during the event,
   * in whole UTC seconds [startUtcMs, endUtcMs). Terrain and weather
   * are evaluated separately at the selected observing instant. */
  intervals: readonly { startUtcMs: number; endUtcMs: number }[]
  riseUtcMs?: number
  setUtcMs?: number
  visibleTotalityMs: number
}

let last: { key: string; value: EclipseCircumstances } | undefined

/** Search all crossings, including a short passage above or below the
 * horizon at high latitudes. A single rising/setting assumption would
 * lose one of the two intervals around lower culmination. */
export function localCircumstances(event: EclipseEvent, site: ObserverSite): EclipseCircumstances {
  const { p1, p4, u2, u3 } = event
  const key = [p1, p4, u2, u3, site.latitudeDeg, site.longitudeDeg, site.elevationM].join('/')
  if (last?.key === key) return last.value
  const start = secondAfter(p1),
    end = secondAfter(p4)
  const intervals: { startUtcMs: number; endUtcMs: number }[] = []
  const height = (at: number) =>
    Math.sin(DEG * lunarAt(observeAt({ site, epochUtcMs: at }, 0)).altitudeDeg)
  const initial = height(start)
  let opened = initial >= 0 ? start : null
  function search(a: number, ha: number, b: number, hb: number) {
    // Bound the bow of the altitude sine away from its chord. Diurnal
    // rotation contributes at most (2π/23.93)^2 / 8 ≈ .0086 per hour².
    // Allow over twice that for changing direction and topocentric parallax.
    const same = (ha >= 0 && hb >= 0) || (ha < 0 && hb < 0)
    if (same && Math.min(Math.abs(ha), Math.abs(hb)) > 0.02 * ((b - a) / 3600000) ** 2) return
    if (b - a <= 1000) {
      if (same) return
      if (opened === null) opened = b
      else {
        intervals.push({ startUtcMs: opened, endUtcMs: b })
        opened = null
      }
      return
    }
    const middle = a + Math.floor((b - a) / 2000) * 1000
    const h = height(middle)
    search(a, ha, middle, h)
    search(middle, h, b, hb)
  }
  search(start, initial, end, height(end))
  if (opened !== null && opened < end) intervals.push({ startUtcMs: opened, endUtcMs: end })
  const rise = intervals.find((i) => i.startUtcMs > start)
  const set = intervals.find((i) => i.endUtcMs < end)
  const visibleTotalityMs =
    u2 === null || u3 === null
      ? 0
      : intervals.reduce(
          (total, i) =>
            total +
            Math.max(
              0,
              Math.min(i.endUtcMs, secondAfter(u3)) - Math.max(i.startUtcMs, secondAfter(u2)),
            ),
          0,
        )
  const value = {
    intervals,
    visibleTotalityMs,
    ...(rise && { riseUtcMs: rise.startUtcMs }),
    ...(set && { setUtcMs: set.endUtcMs }),
  }
  last = { key, value }
  return value
}
