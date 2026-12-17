import { geminidShower, type ShowerDefinition } from '../simulation/showers'
import { wrapDegrees } from './frames'

/** Equatorial direction referred to the mean equator and equinox of J2000. */
export interface Equatorial {
  readonly raDeg: number
  readonly decDeg: number
}

/** Calendar guide, independent of the sampled stream and its activity.
 * Knots use increasing, unwrapped solar longitudes. Interpolate right
 * ascension over the shorter arc, including when it crosses zero. */
export function calendarRadiant(
  solarLongitudeDeg: number,
  knots: ShowerDefinition['guide']['calendar'],
): Equatorial | null {
  if (!Number.isFinite(solarLongitudeDeg)) throw new RangeError('Expected finite solar longitude')
  if (!knots) return null
  const start = knots[0]![0]
  const remainder = solarLongitudeDeg % 360
  const longitude = remainder + 360 * Math.ceil((start - remainder) / 360)
  for (let i = 1; i < knots.length; i++) {
    const [end, endRa, endDec] = knots[i]!
    if (longitude >= end) continue
    const [begin, beginRa, beginDec] = knots[i - 1]!
    const t = (longitude - begin) / (end - begin)
    const drift = wrapDegrees(endRa - beginRa + 180) - 180
    return { raDeg: wrapDegrees(beginRa + drift * t), decDeg: beginDec + t * (endDec - beginDec) }
  }
  return null
}

// Backward-compatible IMO 2026 calendar lookup for the original astronomy API.
export const GEMINID_PEAK_LONGITUDE_DEG = 262.2
export function geminidRadiant(solarLongitudeDeg: number) {
  return calendarRadiant(solarLongitudeDeg, geminidShower.guide.calendar)
}
