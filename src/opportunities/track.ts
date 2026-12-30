import type { ObserverSite } from '../astronomy/earth'
import { enuToHorizontal } from '../astronomy/frames'
import { lunarAt } from '../astronomy/lunar'
import { observeAt } from '../astronomy/observation'
import type { Candidate, Target } from './types'

/** Sample the apparent path, including the last frame. Bearing interpolation
 * would take the long way around north during the midnight Sun. */
export function trackTargets(
  opening: Candidate,
  site: ObserverSite,
  utcMs: number,
  endUtcMs: number,
): Target[] {
  const first = opening.targets[0]
  if (!first || !(endUtcMs > utcMs)) return []
  const positions: Target[] = []
  const segments = 4
  const durationSeconds = (endUtcMs - utcMs) / 1000
  for (let step = 1; step <= segments; step++) {
    const sky = observeAt({ site, epochUtcMs: utcMs }, (durationSeconds * step) / segments)
    if (opening.family === 'milky-way') {
      positions.push({ ...first, ...enuToHorizontal(sky.galacticToEnu[0]) })
    } else if (opening.family === 'moonlight') {
      const { azimuthDeg, altitudeDeg, diameterDeg } = lunarAt(sky)
      positions.push({ ...first, azimuthDeg, altitudeDeg, radiusDeg: diameterDeg / 2 })
    } else if (opening.family === 'geography' && opening.key === 'midnight-sun') {
      positions.push({ ...first, ...sky.sun })
    } else if (opening.family === 'twilight' || opening.family === 'geography') {
      // Below the horizon we follow the glow at the defined viewing height.
      positions.push({ ...first, azimuthDeg: sky.sun.azimuthDeg })
    } else return []
  }
  return positions
}
