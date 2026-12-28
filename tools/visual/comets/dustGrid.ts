import {
  cometCatalog,
  covers,
  type Apparition,
  type CometId,
} from '../../../src/astronomy/comets/catalog'
import { trajectoryAt } from '../../../src/astronomy/comets/trajectory'
import { MS_PER_DAY } from '../../../src/astronomy/time'

const hour = MS_PER_DAY / 24
const calendar = new Map<Apparition, Map<number, number>>()

// Change cadence only at UTC midnight. Every cadence divides 24 so the
// outgoing and incoming intervals share the same reconstruction there.
function stride(a: Apparition, day: number) {
  let days = calendar.get(a)
  if (!days) {
    days = new Map()
    calendar.set(a, days)
  }
  const cached = days.get(day)
  if (cached) return cached

  // Six-hour change of the projected anti-solar direction catches rapid
  // turns away from perihelion too. Always cover McNaught's inner passage
  // and subsequent fan with hourly maps, even on slower turning days.
  let angle = trajectoryAt(a, day)!.antiSunPA
  let turn = 0
  for (let i = 1; i <= 4; i++) {
    const next = trajectoryAt(a, Math.min(a.untilUtcMs - 1, day + i * 6 * hour))!.antiSunPA
    turn = Math.max(turn, Math.abs(((next - angle + 540) % 360) - 180))
    angle = next
  }
  const offset = day / MS_PER_DAY - Math.floor(a.perihelionUtcMs / MS_PER_DAY)
  const rapid = a.id === 'mcnaught' && offset >= -4 && offset <= 12
  const hours =
    rapid || turn >= 3.5
      ? 1
      : Math.abs(offset) <= 24 || turn >= 1
        ? 3
        : Math.abs(offset) <= 48 || turn >= 0.45
          ? 6
          : 12
  days.set(day, hours * hour)
  return hours * hour
}

/** Bracket an appearance instant without snapping the cursor or extrapolating
 * beyond the last supported millisecond. Adjacent times are for prefetch. */
export function dustInterval(id: CometId, utcMs: number) {
  const a = cometCatalog.find((entry) => entry.id === id)
  if (!a || !covers(a, utcMs)) return null
  const day = Math.floor(utcMs / MS_PER_DAY) * MS_PER_DAY
  const step = stride(a, day)
  const last = a.untilUtcMs - 1
  const before = day + Math.floor((utcMs - day) / step) * step
  const after = Math.min(before + step, last)
  const previous =
    before === a.startUtcMs ? null : before - (before === day ? stride(a, day - MS_PER_DAY) : step)
  const next =
    after === last
      ? null
      : Math.min(after + (after === day + MS_PER_DAY ? stride(a, after) : step), last)
  return {
    before,
    after,
    previous,
    next,
    intervalHours: step / hour,
    mix: Math.min(1, (utcMs - before) / (after - before)),
  }
}
