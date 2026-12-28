import { MS_PER_DAY, parseUtc } from '../../../src/astronomy/time'

export const historicalSpeeds = [1, 10, 60, 600, 3600]

type Coverage = { startUtcMs: number; endUtcMs: number }
type Clock = { scene: Coverage; utcMs: number }

/** Keep the clock time, even when a week step reaches a partial week at
 * the edge of the catalog. The study bounds cover whole days in UTC. */
export function shiftedUtc({ scene, utcMs }: Clock, days: number) {
  const day = (ms: number) => Math.floor(ms / MS_PER_DAY)
  const targetDay = Math.max(
    day(scene.startUtcMs),
    Math.min(day(scene.endUtcMs), day(utcMs) + days),
  )
  const target = utcMs + (targetDay - day(utcMs)) * MS_PER_DAY
  return Math.min(scene.endUtcMs, Math.max(scene.startUtcMs, target))
}

export function shiftDays(study: Clock & { seek(offset: number): void }, days: number) {
  const target = shiftedUtc(study, days)
  if (target !== study.utcMs) study.seek(target - study.scene.startUtcMs)
}

/** A fixed two-hour span for fine scrubbing. Near an edge, slide the
 * interval inwards so the entire track remains useful. */
export function detailWindow({ startUtcMs, endUtcMs }: Coverage, utcMs: number): Coverage {
  const hour = 3_600_000
  const end = Math.floor(endUtcMs / 1000) * 1000
  const center = Math.floor(utcMs / 1000) * 1000
  const from = Math.max(startUtcMs, Math.min(end - 2 * hour, center - hour))
  return { startUtcMs: from, endUtcMs: Math.min(end, from + 2 * hour) }
}

export function readInstant(scene: Coverage, date: string, time: string) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date) || !/^\d{2}:\d{2}(:\d{2})?$/.test(time)) return null
  try {
    const ms = parseUtc(date, time)
    return ms >= scene.startUtcMs && ms <= scene.endUtcMs ? ms : null
  } catch {
    return null
  }
}
