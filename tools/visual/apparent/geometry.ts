import { DEG } from '../../../src/astronomy/frames'
import { lunarAt } from '../../../src/astronomy/lunar'
import { observeAt } from '../../../src/astronomy/observation'
import type { ObserverSite } from '../../../src/astronomy/earth'
import { planetsAt } from '../../../src/astronomy/planets'
import type { Terrain } from '../../../src/landscapes/obstruction'
import { separation, skyProjection } from '../../../src/observer/celestialGeometry'
import {
  diskSightlines,
  enhancedScale,
  solarDiameterDeg,
  type Sightline,
} from '../../../src/observer/diskScale'
import type { View } from '../../../src/observer/view'
import { angularFactor, projectedDiameter } from './scale'

export { skylineDistance, type Sightline } from '../../../src/observer/diskScale'

export function sightlines(site: ObserverSite, utcMs: number, terrain: Terrain | null) {
  const sky = observeAt({ site, epochUtcMs: utcMs }, 0)
  const sun = { ...sky.sun, diameterDeg: solarDiameterDeg(sky) }
  return diskSightlines(sun, lunarAt(sky), terrain, planetsAt(sky), true, true)
}

// The artistic extra radius must fit into the free space between the
// real limb and the nearest obstruction. Ease towards the requested size
// before the cap recedes. The astronomical image is always recoverable.
export function guardedScale(diameterDeg: number, wanted: number, clearance: number) {
  const real = diameterDeg / 2
  if (wanted <= 1 || clearance <= real) return 1
  const extra = real * (angularFactor(diameterDeg, wanted) - 1)
  const room = 0.9 * (clearance - real)
  if (room >= 1.25 * extra) return wanted
  const gained = room <= 0.75 * extra ? room : extra - (1.25 * extra - room) ** 2 / extra
  return Math.tan((real + gained) * DEG) / Math.tan(real * DEG)
}

export function treatment(line: Sightline, wanted: number, enhanced = false) {
  const scale = enhanced
    ? enhancedScale(line, wanted)
    : guardedScale(line.diameterDeg, wanted, line.clearance)
  return { scale, angular: angularFactor(line.diameterDeg, scale), limited: scale + 1e-5 < wanted }
}

// A perspective camera projects an off-axis disk to an ellipse. Report
// the extent before cloud or landscape masking, exclusive of display glare.
export function measure(view: View, width: number, height: number, line: Sightline, scale: number) {
  const centered = projectedDiameter(line.diameterDeg, scale, view.fov, height)
  const position = skyProjection(view, line, width / height)
  if (!position || Math.max(Math.abs(position.x), Math.abs(position.y)) > 1)
    return { centered, visible: false, major: 0, minor: 0 }
  const angle = separation({ azimuthDeg: view.azimuth, altitudeDeg: view.altitude }, line) * DEG
  const r = (angularFactor(line.diameterDeg, scale) * line.diameterDeg * DEG) / 2
  const stretch = Math.cos(r) / Math.sqrt(Math.cos(angle) ** 2 - Math.sin(r) ** 2)
  return { centered, visible: true, major: centered * stretch ** 2, minor: centered * stretch }
}
