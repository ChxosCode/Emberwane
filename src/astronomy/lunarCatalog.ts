import { NextLunarEclipse, SearchLunarEclipse } from 'astronomy-engine'
import { afterLastUtcMs, firstUtcMs, MS_PER_DAY } from './time.ts'
import { eventAt, type EclipseEvent } from './lunarEclipse.ts'

const cache = new Map<number, EclipseEvent>()
function resolve(peak: number) {
  let result = cache.get(peak)
  if (!result) {
    result = eventAt(peak)
    cache.set(peak, result)
  }
  return result
}

/** Exact event overlap with a half-open interval. The library only locates
 * candidate dates. Allow room for contacts on either side of a date boundary
 * and for small differences on Emberwane's own time scale. */
export function* eclipsesInSpan(start: number, end: number) {
  start = Math.max(start, firstUtcMs)
  end = Math.min(end, afterLastUtcMs)
  if (!(end > start)) return
  let candidate = SearchLunarEclipse(new Date(start - MS_PER_DAY))
  while (candidate.peak.date.getTime() < end + MS_PER_DAY) {
    const event = resolve(candidate.peak.date.getTime())
    if (event.p4 > start && event.p1 < end) yield event
    candidate = NextLunarEclipse(candidate.peak)
  }
}

export function eventsInYear(year: number) {
  if (!Number.isInteger(year) || year < 1900 || year > 2100) return []
  const start = Date.UTC(year, 0, 1),
    end = Date.UTC(year + 1, 0, 1)
  return [...eclipsesInSpan(start, end)].filter((e) => e.peak >= start && e.peak < end)
}
export function eventById(id: string) {
  return eventsInYear(Number(id.slice(0, 4))).find((e) => e.id === id)
}

export function eventNear(utcMs: number) {
  if (!Number.isFinite(utcMs) || utcMs < firstUtcMs || utcMs >= afterLastUtcMs) return
  const e = SearchLunarEclipse(new Date(utcMs - MS_PER_DAY))
  if (Math.abs(e.peak.date.getTime() - utcMs) > MS_PER_DAY) return
  const candidate = resolve(e.peak.date.getTime())
  return utcMs >= windowStart(candidate) && utcMs <= windowEnd(candidate) ? candidate : undefined
}

export const secondAfter = (utcMs: number) => Math.ceil(utcMs / 1000) * 1000
export const windowStart = (e: EclipseEvent) => Math.floor(e.p1 / 1000) * 1000 - 300000
export const windowEnd = (e: EclipseEvent) => secondAfter(e.p4) + 300000
export function landmarks(event: EclipseEvent) {
  const points = [
    ['p1', 'Shading begins'],
    ['u1', 'Partial begins'],
    ['u2', 'Totality begins'],
    ['peak', 'Greatest eclipse'],
    ['u3', 'Totality ends'],
    ['u4', 'Partial ends'],
    ['p4', 'Shading ends'],
  ] as const
  return points.flatMap(([key, name]) => {
    const at = event[key]
    if (at === null) return []
    return [{ key, name, utc: key === 'peak' ? Math.round(at / 1000) * 1000 : secondAfter(at) }]
  })
}
export type Landmark = ReturnType<typeof landmarks>[number]
export function duration(ms: number) {
  const seconds = Math.round(ms / 1000)
  const minutes = Math.floor(seconds / 60)
  if (minutes < 10) return minutes + 'm ' + (seconds % 60) + 's'
  return minutes >= 60 ? Math.floor(minutes / 60) + 'h ' + (minutes % 60) + 'm' : minutes + ' min'
}
export function percent(f: number) {
  return f <= 0
    ? '0%'
    : f >= 1
      ? '100%'
      : f < 0.0001
        ? '<0.01%'
        : f > 0.9999
          ? '>99.99%'
          : +(f * 100).toFixed(2) + '%'
}
export function typeName(event: EclipseEvent) {
  return event.kind[0]!.toUpperCase() + event.kind.slice(1) + ' lunar eclipse'
}
