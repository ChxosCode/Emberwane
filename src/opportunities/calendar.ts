import { MS_PER_DAY, firstUtcMs, afterLastUtcMs } from '../astronomy/time'
import { civil, resolveWall, inRange, validZone } from '../exploration/civil'
import type { Horizon } from './types'

export interface Span {
  startUtcMs: number
  endUtcMs: number
}
export const minute = 60_000
export const hour = 60 * minute

// The arithmetic is on calendar *labels*, before conversion to physical UTC.
// Project skipped civil dates onto the next real noon (a zero-length night).
export function addDates(date: string, days: number) {
  return new Date(Date.parse(date + 'T12:00:00Z') + days * MS_PER_DAY).toISOString().slice(0, 10)
}

function noon(date: string, zone: string): number {
  for (let i = 0; i < 3; i++) {
    const at = addDates(date, i)
    const time = resolveWall(at, '12:00', zone)
    if (time.kind === 'valid') return time.instants[0]!
    if (time.kind === 'gap' && civil(time.after, zone).date === at) return time.after
  }
  throw new RangeError('Could not resolve the observing date.')
}

export function observingNight(utcMs: number, zone: string) {
  if (!inRange(utcMs) || !validZone(zone))
    throw new RangeError('Choose a supported time and time zone.')
  const local = civil(utcMs, zone)
  let date = local.date
  while (noon(date, zone) > utcMs) date = addDates(date, -1)
  return { date, ...nightOn(date, zone) }
}

export function nightOn(date: string, zone: string): Span {
  return clipped(noon(date, zone), noon(addDates(date, 1), zone))
}

function clipped(a: number, b: number): Span {
  const bound = (value: number) => Math.max(firstUtcMs, Math.min(afterLastUtcMs, value))
  return { startUtcMs: bound(a), endUtcMs: bound(b) }
}

export function searchSpan(utcMs: number, zone: string, horizon: Horizon): Span {
  const { date, startUtcMs, endUtcMs } = observingNight(utcMs, zone)
  switch (horizon) {
    case 'night':
      return { startUtcMs, endUtcMs }
    case 'recent':
      return clipped(noon(addDates(date, -7), zone), startUtcMs)
    case 'upcoming':
      return clipped(endUtcMs, noon(addDates(date, 31), zone))
    case 'year': {
      const first = addDates(date, 1)
      const next = String(Number(first.slice(0, 4)) + 1) + first.slice(4)
      // An anniversary on a missing leap day ends at the last day of February.
      return clipped(
        endUtcMs,
        noon(addDates(next, 0) === next ? next : next.slice(0, 8) + '28', zone),
      )
    }
    case 'highlights':
    case 'world':
      return { startUtcMs: firstUtcMs, endUtcMs: afterLastUtcMs }
  }
}
