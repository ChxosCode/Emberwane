import { wrapDegrees } from '../frames'
import { tracks } from './data/tracks'
import { covers, type Apparition } from './catalog'

// Uniform UTC knots with a guard on each side. Endpoint slopes are the
// centered secants, scaled by the interval for cubic Hermite interpolation.
function cubic(a: number, b: number, c: number, d: number, t: number) {
  const m = (c - a) / 2,
    n = (d - b) / 2
  return b + t * (m + t * (3 * (c - b) - 2 * m - n + t * (2 * (b - c) + m + n)))
}
function angle(a: number, b: number, c: number, d: number, t: number) {
  const diff = (x: number, y: number) => wrapDegrees(x - y + 180) - 180
  const end = b + diff(c, b)
  return wrapDegrees(cubic(b + diff(a, b), b, end, end + diff(d, c), t))
}

/** Apparent position at reception UTC, relative to Earth's center, in ICRF
 * equatorial km. RA and declination are never interpolated as scalars. */
export function trajectoryAt(apparition: Apparition, utcMs: number) {
  if (!covers(apparition, utcMs)) return null
  const track = tracks[apparition.id]
  const span = track.stepHours * 3_600_000
  const elapsed = utcMs - track.startUtcMs
  const i = Math.floor(elapsed / span)
  const t = (elapsed - i * span) / span
  const a = track.rows[i - 1]!,
    b = track.rows[i]!,
    c = track.rows[i + 1]!,
    d = track.rows[i + 2]!
  const scalar = (k: 0 | 1 | 2 | 3 | 4) => cubic(a[k], b[k], c[k], d[k], t)
  const pa = (k: 5 | 6) => angle(a[k], b[k], c[k], d[k], t)
  return {
    eciKm: { x: scalar(0), y: scalar(1), z: scalar(2) },
    heliocentricAu: scalar(3),
    phaseDeg: scalar(4),
    antiSunPA: pa(5),
    negativeVelocityPA: pa(6),
  }
}
