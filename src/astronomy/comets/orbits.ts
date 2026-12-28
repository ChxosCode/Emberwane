import { ttMinusUtcSeconds } from '../time'
import type { Vec3 } from '../vector'
import type { CometId } from './catalog'
import { dustOrbits } from './data/dustOrbits'

/**
 * Heliocentric geometric ICRF position (km) and velocity (km/s) at physical
 * UTC. Includes prehistory for dust releases. Apparent head positions and
 * the public date limits remain the responsibility of trajectoryAt.
 */
export function orbitAt(id: CometId, utcMs: number): { position: Vec3; velocity: Vec3 } | null {
  const { startUtcMs, rows } = dustOrbits[id]
  const hours = (utcMs - startUtcMs) / 3_600_000
  let low = 0
  let high = rows.length - 1
  if (!(hours >= 0 && hours <= rows[high]![0])) return null
  while (high - low > 1) {
    const mid = (low + high) >>> 1
    if (rows[mid]![0] <= hours) low = mid
    else high = mid
  }
  const a = rows[low]!
  const b = rows[high]!
  // All epochs are post-1972. Include the UTC leap second on 1997-06-30
  // when scaling endpoint velocities by the real duration of a segment.
  const start = startUtcMs + a[0] * 3_600_000
  const end = startUtcMs + b[0] * 3_600_000
  const offset = ttMinusUtcSeconds(start)!
  const span = (end - start) / 1000 + (ttMinusUtcSeconds(end)! - offset)
  const t = ((utcMs - start) / 1000 + (ttMinusUtcSeconds(utcMs)! - offset)) / span

  // Cubic Hermite. Evaluate the analytic derivative of the same curve to
  // avoid a separate interpolation shifting the instantaneous launch velocity.
  function axis(i: 1 | 2 | 3, j: 4 | 5 | 6) {
    const delta = b[i] - a[i]
    const c = 3 * delta - span * (2 * a[j] + b[j])
    const d = -2 * delta + span * (a[j] + b[j])
    return {
      p: a[i] + t * (span * a[j] + t * (c + t * d)),
      v: a[j] + (t * (2 * c + 3 * t * d)) / span,
    }
  }
  const x = axis(1, 4)
  const y = axis(2, 5)
  const z = axis(3, 6)
  return { position: { x: x.p, y: y.p, z: z.p }, velocity: { x: x.v, y: y.v, z: z.v } }
}
