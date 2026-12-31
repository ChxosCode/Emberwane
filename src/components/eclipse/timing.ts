import type { ObserverSite } from '../../astronomy/earth'
import { landmarks, secondAfter } from '../../astronomy/lunarCatalog'
import { lunarAt } from '../../astronomy/lunar'
import { observeAt } from '../../astronomy/observation'
import { civil, displayDate } from '../../exploration/civil'
import { daylightGradient } from '../../exploration/daylight'
import { eclipseDuration } from '../../observer/lunarReadings'
import { observingNight, type Span } from '../../opportunities/calendar'
import type { EclipseVisit } from '../../opportunities/types'

export const wholeSecond = (utcMs: number) => Math.floor(utcMs / 1000) * 1000

export function instantLabel(utcMs: number, zone: string) {
  const { date, clock, short } = civil(utcMs, zone)
  return displayDate(date) + ' · ' + clock + ' ' + short
}

export function localDuration({ event, visibleTotalityMs }: EclipseVisit) {
  if (event.u2 === null || event.u3 === null)
    return event.u1 !== null ? 'Partial eclipse' : 'Outer shadow'
  const total = secondAfter(event.u3) - secondAfter(event.u2)
  if (visibleTotalityMs === total) return 'Totality · ' + eclipseDuration(total)
  return visibleTotalityMs > 0
    ? 'Visible totality · ' + eclipseDuration(visibleTotalityMs)
    : 'Totality below horizon'
}

/** Only the Moon's geometric center determines the hatched part of the time
 * bar. The weather and foreground can obstruct an otherwise visible stage. */
export function hiddenParts({ event, intervals }: EclipseVisit) {
  let previous = secondAfter(event.p1)
  const spans: Span[] = []
  for (const interval of intervals) {
    if (interval.startUtcMs > previous)
      spans.push({ startUtcMs: previous, endUtcMs: interval.startUtcMs })
    previous = interval.endUtcMs
  }
  const end = secondAfter(event.p4)
  if (previous < end) spans.push({ startUtcMs: previous, endUtcMs: end })
  return spans
}

export function aboveHorizon(visit: EclipseVisit, site: ObserverSite, utcMs: number) {
  if (utcMs >= secondAfter(visit.event.p1) && utcMs < secondAfter(visit.event.p4))
    return visit.intervals.some((i) => utcMs >= i.startUtcMs && utcMs < i.endUtcMs)
  // The last contact is exclusive; the Moon can remain up for hours.
  return lunarAt(observeAt({ site, epochUtcMs: utcMs }, 0)).altitudeDeg >= 0
}

export function stageList({ event, riseUtcMs, setUtcMs }: EclipseVisit) {
  const items: { name: string; utc: number }[] = landmarks(event).map(({ name, utc }) => ({
    name,
    utc,
  }))
  if (riseUtcMs !== undefined) items.push({ name: 'Moonrise', utc: riseUtcMs })
  if (setUtcMs !== undefined) items.push({ name: 'Moonset', utc: setUtcMs })
  return items.sort((a, b) => a.utc - b.utc)
}

export interface PhotoMoment {
  utc: number
  label: string
  edge?: 'rise' | 'set'
}

/** Equal-sized photographic buttons are independent of the proportional
 * time ruler. Even a few seconds of totality keeps its own target. */
export function photoMoments(visit: EclipseVisit, bestUtcMs: number) {
  const { event, intervals, riseUtcMs, setUtcMs } = visit
  const { p1, p4, u1, u2, u3, u4 } = event
  const peak = Math.round(event.peak / 1000) * 1000
  const moments = new Map<number, PhotoMoment>()
  function add(utc: number, label: string, edge?: 'rise' | 'set') {
    const at = secondAfter(utc)
    if (
      !edge &&
      intervals.length &&
      at !== secondAfter(p4) &&
      !intervals.some((i) => at >= i.startUtcMs && at < i.endUtcMs)
    )
      return
    if (at === secondAfter(p4) && setUtcMs !== undefined && setUtcMs === intervals.at(-1)?.endUtcMs)
      return
    moments.set(at, { utc: at, label, ...(edge && { edge }) })
  }
  if (u1 !== null && u4 !== null) {
    add(u1 + 0.58 * ((u2 ?? peak) - u1), 'Entering')
    if (u2 !== null && u3 !== null) {
      add(u2, 'Totality')
      add(u3, 'Return')
    } else {
      add(u1 + 0.86 * (peak - u1), 'Deeper')
      add(peak + 0.14 * (u4 - peak), 'Leaving')
    }
    add((u3 ?? peak) + 0.52 * (u4 - (u3 ?? peak)), u3 === null ? 'Brighter' : 'Leaving')
  } else {
    add(p1, 'Start')
    add(p4, 'End')
  }
  add(peak, 'Peak')
  if (intervals.length && !moments.has(peak)) add(bestUtcMs, 'Best here')
  if (riseUtcMs !== undefined) add(riseUtcMs, 'Moonrise', 'rise')
  if (setUtcMs !== undefined) add(setUtcMs, 'Moonset', 'set')
  // A grazing horizon can cut out the chosen partiality illustration
  // while keeping the beginning/end of that phase visible.
  if (moments.size < 5 && u1 !== null && ![...moments.values()].some((m) => m.label === 'Entering'))
    add(u1, 'Start')
  if (moments.size < 5 && u4 !== null && ![...moments.values()].some((m) => m.label === 'Leaving'))
    add(u4, 'End')
  const list = [...moments.values()]
  for (const lessImportant of ['Brighter', 'Leaving', 'Entering', 'Deeper']) {
    if (list.length <= 5) break
    const index = list.findIndex((m) => m.label === lessImportant)
    if (index >= 0) list.splice(index, 1)
  }
  return list.sort((a, b) => a.utc - b.utc)
}

export function eventSpan({ event }: EclipseVisit): Span {
  return { startUtcMs: secondAfter(event.p1), endUtcMs: secondAfter(event.p4) }
}

export function nightTrack(
  visit: EclipseVisit,
  site: ObserverSite,
  zone: string,
  anchorUtcMs: number,
) {
  // Anchor to this opening's observing night. The UTC distance between
  // local noons also accounts for daylight-saving transitions.
  const night = observingNight(anchorUtcMs, zone)
  const { startUtcMs, endUtcMs } = eventSpan(visit)
  const start = Math.min(startUtcMs, night.startUtcMs)
  const end = Math.max(endUtcMs, night.endUtcMs)
  const ticks = Array.from({ length: 5 }, (_, i) =>
    civil(start + ((end - start) * i) / 4, zone).clock.slice(0, 5),
  )
  return { startUtcMs: start, endUtcMs: end, gradient: daylightGradient(site, start, end), ticks }
}
