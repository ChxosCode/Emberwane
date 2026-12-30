import { MS_PER_DAY, parseUtc, firstUtcMs, afterLastUtcMs } from '../astronomy/time'

export { firstUtcMs, afterLastUtcMs }
export function inRange(utcMs: number) {
  return utcMs >= firstUtcMs && utcMs < afterLastUtcMs
}

const formats = new Map<string, Intl.DateTimeFormat>()
function formatter(zone: string) {
  let format = formats.get(zone)
  if (!format) {
    format = new Intl.DateTimeFormat('en-US', {
      timeZone: zone,
      hourCycle: 'h23',
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
      timeZoneName: 'short',
    })
    // City previews can traverse many zones. Keep a bounded cache.
    if (formats.size >= 32) formats.delete(formats.keys().next().value!)
    formats.set(zone, format)
  }
  return format
}

export function validZone(zone: string): boolean {
  if (!/^[A-Za-z][A-Za-z0-9_+/-]{0,63}$/.test(zone)) return false
  try {
    formatter(zone)
    return true
  } catch {
    return false
  }
}
const two = (n: number) => n.toString().padStart(2, '0')
/** Work at whole civil seconds, including historical non-minute offsets.
 * UTC stays authoritative even when a browser has older time-zone data. */
export function civil(utcMs: number, zone: string) {
  const second = Math.floor(utcMs / 1000) * 1000
  const parts: Record<string, string> = {}
  for (const part of formatter(zone).formatToParts(second)) parts[part.type] = part.value
  const date = parts.year + '-' + parts.month + '-' + parts.day
  const clock = (parts.hour === '24' ? '00' : parts.hour) + ':' + parts.minute + ':' + parts.second
  const offsetMs = Date.parse(date + 'T' + clock + 'Z') - second
  const seconds = Math.abs(offsetMs / 1000)
  const offset =
    'UTC' +
    (offsetMs < 0 ? '−' : '+') +
    two(Math.floor(seconds / 3600)) +
    ':' +
    two(Math.floor(seconds / 60) % 60) +
    (seconds % 60 ? ':' + two(seconds % 60) : '')
  return { date, clock, offset, offsetMs, short: parts.timeZoneName ?? offset }
}

export const displayDate = (date: string) => {
  const [year, month, day] = date.split('-')
  return (
    Number(day) +
    ' ' +
    ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'][
      Number(month) - 1
    ] +
    ' ' +
    year
  )
}

export type WallResolution =
  | { kind: 'invalid' }
  | { kind: 'gap'; before: number; after: number }
  | { kind: 'valid'; instants: number[] }

/** Round-trip candidate offsets on either side of a civil transition,
 * including 30-minute changes and skipped dates. Never normalize a gap. */
export function resolveWall(date: string, clock: string, zone: string): WallResolution {
  let nominal: number
  try {
    nominal = parseUtc(date, clock)
  } catch {
    return { kind: 'invalid' }
  }
  const offsets = new Set(
    [-2, -1, 0, 1, 2].map((day) => civil(nominal + day * MS_PER_DAY, zone).offsetMs),
  )
  const candidates = [...offsets].map((offset) => nominal - offset).sort((a, b) => a - b)
  const instants = candidates.filter((utc) => utc + civil(utc, zone).offsetMs === nominal)
  if (instants.length) return { kind: 'valid', instants }
  // Locate the first valid instant following this skipped wall time.
  let lo = candidates[0]!
  let hi = candidates.at(-1)!
  while (hi - lo > 1000) {
    const mid = lo + Math.floor((hi - lo) / 2000) * 1000
    if (mid + civil(mid, zone).offsetMs < nominal) lo = mid
    else hi = mid
  }
  return { kind: 'gap', before: lo, after: hi }
}

function startOfDay(date: string, zone: string) {
  const start = resolveWall(date, '00:00', zone)
  return start.kind === 'valid' ? start.instants[0]! : start.kind === 'gap' ? start.after : NaN
}

/** The slider covers actual elapsed time, even on 23- or 25-hour days. */
export function civilDay(date: string, zone: string) {
  const midnight = Date.parse(date + 'T00:00:00Z')
  if (!Number.isFinite(midnight)) return null
  const start = startOfDay(date, zone)
  const end = startOfDay(new Date(midnight + MS_PER_DAY).toISOString().slice(0, 10), zone)
  if (!(end > start)) return null
  const ticks = []
  for (let hour = 0; hour < 24; hour++) {
    const label = two(hour)
    const times = resolveWall(date, label + ':00', zone)
    if (times.kind === 'valid')
      for (const utcMs of times.instants) {
        ticks.push({ label, position: (utcMs - start) / (end - start), major: hour % 3 === 0 })
      }
  }
  ticks.push({ label: '24', position: 1, major: true })
  return { start, end, ticks }
}

export type TimeUnit = 'minute' | 'hour' | 'day' | 'month' | 'year'
/** Calendar buttons keep the local clock and clamp month ends.
 * Hour and minute buttons instead advance elapsed time. */
export function stepTime(utcMs: number, zone: string, step: TimeUnit, direction: -1 | 1) {
  const reading = civil(utcMs, zone)
  if (step === 'minute' || step === 'hour') {
    const next = utcMs + direction * (step === 'hour' ? 3600000 : 60000)
    return { ...civil(next, zone), at: next }
  }
  const date = new Date(reading.date + 'T00:00:00Z')
  if (step === 'day') date.setUTCDate(date.getUTCDate() + direction)
  else {
    const current = date.getUTCDate()
    date.setUTCDate(1)
    date.setUTCMonth(date.getUTCMonth() + direction * (step === 'year' ? 12 : 1))
    const days = new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth() + 1, 0)).getUTCDate()
    date.setUTCDate(Math.min(current, days))
  }
  return { date: date.toISOString().slice(0, 10), clock: reading.clock, at: null }
}
