import { DEG, type Horizontal } from '../astronomy/frames'
import type { SkySnapshot } from '../astronomy/observation'
import { magnitude } from '../astronomy/vector'
import type { PlanetReading } from '../astronomy/planets'
import { terrainBlocks, type Terrain } from '../landscapes/obstruction'
import { bearingU, horizontalSpan } from '../landscapes/projection'
import { separation } from './celestialGeometry'

const halfDegree = Math.PI / 360
const narrow = Math.tan(10 * halfDegree)
const wide = Math.tan(72 * halfDegree)

// Round the two corners of a clamp with tangent quadratics. Inside the
// limits, more than one shoulder away, the result is exactly the input.
export function softClamp(x: number, low: number, high: number, shoulder: number) {
  if (x <= low - shoulder) return low
  if (x >= high + shoulder) return high
  if (x < low + shoulder) return low + (x - low + shoulder) ** 2 / (4 * shoulder)
  if (x > high - shoulder) return high - (high - x + shoulder) ** 2 / (4 * shoulder)
  return x
}

export function smoothFraction(t: number) {
  const x = Math.max(0, Math.min(t, 1))
  return x * x * (3 - 2 * x)
}

// A screen-size heuristic, independent of device pixel ratio or storage.
// Blend the study's phone, tablet, laptop and monitor assumptions in CSS
// space. A one-pixel change at a device boundary must never resize the Moon.
export function eyeDistancePx(width: number, height: number) {
  const long = Math.max(width, height),
    short = Math.min(width, height)
  const blend = (a: number, b: number, t: number) => a + (b - a) * smoothFraction(t)
  const large = blend(500 / 13.6, 600 / 27, (long - 1500) / 420)
  const tablet = blend(450 / 11, large, (long - 1100) / 250)
  return (Math.hypot(width, height) * blend(400 / 6.1, tablet, (short - 500) / 180)) / 25.4
}

export function enhancedGain(fovDeg: number, height: number, eyePx: number) {
  if (height <= 0 || eyePx <= 0 || !Number.isFinite(height + eyePx)) return 1
  const lens = Math.tan(fovDeg * halfDegree)
  // Use the estimated viewing distance only to set the wide-field
  // anchor. Recomputing an eye-size target at every zoom would keep
  // the image stationary while the neighboring stars spread apart.
  if (fovDeg <= 10) return 1
  const anchor = (2 * eyePx * wide) / height
  if (fovDeg > 72) {
    // A wider field used to shrink the disk in direct proportion to the
    // lens. Recover most of that loss while retaining some response to
    // zoom. Smooth the first 5% of lens travel to join the 72° shoulder.
    // The log slope stays below 1, so zooming in always grows the disk.
    const x = Math.log(lens / wide)
    const eased = x < 0.05 ? (x * x) / 0.1 : x - 0.025
    return softClamp(anchor * Math.exp(0.88 * eased), 1, 6, 0.65)
  }
  const gain = softClamp(anchor, 1, 6, 0.65)
  // Ease at both ends in log tangent space. Even at the ceiling,
  // log(6)/(0.94 * log(wide/narrow)) < 0.91, so the centered disk
  // grows strictly as the vertical field narrows.
  const t = Math.log(lens / narrow) / Math.log(wide / narrow)
  return gain ** ((softClamp(t, 0.03, 0.97, 0.03) - 0.03) / 0.94)
}

export function solarDiameterDeg(sky: Pick<SkySnapshot, 'sunEciKm'>) {
  return (2 * Math.asin(695700 / magnitude(sky.sunEciKm))) / DEG
}

export function angularGain(diameterDeg: number, scale: number) {
  if (scale === 1) return 1
  const radius = diameterDeg * halfDegree
  return Math.atan(Math.tan(radius) * scale) / radius
}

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

export function diskSightlines(
  sun: Disc,
  moon: Disc & { fraction: number },
  terrain: Terrain | null,
  planets: readonly PlanetReading[],
  sunlight: boolean,
  moonlight: boolean,
) {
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
    if (sunlight && moonlight)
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

// A fixed angular transition keeps the weight independent of FOV. The
// projected diameter is a blend of two widths that each grow with zoom.
// Six diameters reaches full strength within the 4° skyline search here.
// smoothstep(t)/t peaks at 9/8, so even at 6× the added radius consumes
// at most (6 - 1) * (9/8) / 12 of the free gap, just under half.
export function enhancedScale(line: Sightline, wanted: number) {
  const gap = line.clearance - line.diameterDeg / 2
  if (line.covered || gap <= 0 || wanted <= 1) return 1
  return 1 + (wanted - 1) * smoothFraction(gap / (6 * line.diameterDeg))
}
