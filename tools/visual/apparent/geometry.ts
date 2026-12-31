import { DEG, type Horizontal } from '../../../src/astronomy/frames'
import { lunarAt } from '../../../src/astronomy/lunar'
import { observeAt } from '../../../src/astronomy/observation'
import type { ObserverSite } from '../../../src/astronomy/earth'
import { planetsAt } from '../../../src/astronomy/planets'
import { magnitude } from '../../../src/astronomy/vector'
import { terrainBlocks, type Terrain } from '../../../src/landscapes/obstruction'
import { bearingU, horizontalSpan } from '../../../src/landscapes/projection'
import { separation, skyProjection } from '../../../src/observer/celestialGeometry'
import type { View } from '../../../src/observer/view'
import { angularFactor, projectedDiameter } from './scale'

type Disc = Horizontal & { diameterDeg: number }
export interface Sightline extends Disc {
  illumination: number
  clearance: number
  limit: string
  covered: boolean
}

// Distance to the envelope of the terrain, including neighboring columns.
// Treat overhanging branches conservatively. Even in Open Sky the level
// horizon is opaque. No need to inspect columns beyond the largest guard.
export function skylineDistance(terrain: Terrain | null, body: Horizontal) {
  const alt = body.altitudeDeg
  const maxGuard = 4
  if (alt <= 0 || !terrain?.columns || alt > (terrain.stats?.highestDeg ?? 90) + maxGuard)
    return Math.max(0, alt)
  const { width, columns, projection = 'valley' } = terrain
  const step = horizontalSpan(projection) / width
  const pos = bearingU(projection, body.azimuthDeg, terrain.centerAzimuthDeg) * width
  const h = alt * DEG
  const span = Math.min(
    width / 2,
    Math.ceil(Math.asin(Math.min(1, Math.sin(maxGuard * DEG) / Math.cos(h))) / DEG / step) + 1,
  )
  let closest = alt
  for (let i = Math.floor(pos - span); i <= pos + span; i++) {
    const top = columns.top[(i + width) % width]!
    if (top <= alt - maxGuard || top === 0) continue
    const az = Math.max(0, Math.abs(pos - i - 0.5) - 0.5) * step * DEG
    // The nearest point on the meridian is either inside the opaque
    // column or at its upper edge. Use the exact spherical distance.
    const x = Math.cos(h) * Math.cos(az)
    const y = Math.sin(h)
    const t = Math.min(top * DEG, Math.atan2(y, x))
    const cos = x * Math.cos(t) + y * Math.sin(t)
    closest = Math.min(closest, Math.acos(Math.min(1, cos)) / DEG)
  }
  return closest
}

export function sightlines(site: ObserverSite, utcMs: number, terrain: Terrain | null) {
  const sky = observeAt({ site, epochUtcMs: utcMs }, 0)
  const moon = lunarAt(sky)
  const sun = { ...sky.sun, diameterDeg: (2 * Math.asin(695700 / magnitude(sky.sunEciKm))) / DEG }
  const planets = planetsAt(sky)
  const between = separation(sun, moon)
  function line(target: Disc, other: Disc, name: string, illumination: number): Sightline {
    let clearance = skylineDistance(terrain, target)
    let limit = clearance < target.altitudeDeg ? 'terrain' : 'horizon'
    const restrict = (distance: number, reason: string) => {
      if (distance < clearance) {
        clearance = distance
        limit = reason
      }
    }
    // Reserve each body's share of the gap. Near conjunction this
    // returns both to true scale rather than inventing an eclipse.
    restrict((between * target.diameterDeg) / (target.diameterDeg + other.diameterDeg), name)
    for (const p of planets) restrict(separation(target, p) - p.diameterDeg / 2, p.name)
    return {
      ...target,
      illumination,
      clearance,
      limit,
      covered: target.altitudeDeg < 0 || !!(terrain && terrainBlocks(terrain, target)),
    }
  }
  return { moon: line(moon, sun, 'Sun', moon.fraction), sun: line(sun, moon, 'Moon', 1) }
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

// A fixed angular transition keeps the weight independent of FOV. The
// projected diameter is a blend of two widths that each grow with zoom.
// Six diameters reaches full strength within the 4° skyline search here.
// smoothstep(t)/t peaks at 9/8, so even at 6× the added radius consumes
// at most (6 - 1) * (9/8) / 12 of the free gap, just under half.
function enhancedScale(line: Sightline, wanted: number) {
  const gap = line.clearance - line.diameterDeg / 2
  if (line.covered || gap <= 0 || wanted <= 1) return 1
  const t = Math.min(1, gap / (6 * line.diameterDeg))
  return 1 + (wanted - 1) * (t * t * (3 - 2 * t))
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
