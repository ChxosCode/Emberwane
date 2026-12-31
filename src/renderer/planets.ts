import { BufferAttribute, BufferGeometry, DynamicDrawUsage } from 'three'
import { DEG, equatorialToEci } from '../astronomy/frames'
import type { SkySnapshot } from '../astronomy/observation'
import { planetNames, displayPlanets, type PlanetName } from '../astronomy/planets'
import { phaseForHip, stellarTint } from './stellar'

// Art-directed coordinates on the same restrained palette as the stars.
// They are display inputs only, independent of the calculated V magnitudes.
const tint: Record<PlanetName, number> = {
  Mercury: 0.65,
  Venus: 0.77,
  Mars: 1.45,
  Jupiter: 0.83,
  Saturn: 1.02,
}

function anchor(sky: SkySnapshot) {
  const readings = displayPlanets(sky).map((p) => ({
    direction: equatorialToEci(p),
    magnitude: p.magnitude,
    diameter: p.diameterDeg * DEG,
  }))
  return { sky, readings }
}

function matches(cached: SkySnapshot, requested: SkySnapshot) {
  return cached.utcMs === requested.utcMs && cached.site === requested.site
}

/** The two sky snapshots also supply the sidereal rotation in celestialMotion.
 * Interpolate the much slower orbital and parallax offsets as J2000 vectors
 * so crossing north, RA zero or the zenith never reverses the motion. */
export function planetGeometry() {
  const geometry = new BufferGeometry()
  const attribute = (name: string, size: number) => {
    const buffer = new BufferAttribute(new Float32Array(planetNames.length * size), size)
    geometry.setAttribute(name, buffer)
    return buffer
  }
  const position = attribute('position', 3).setUsage(DynamicDrawUsage)
  const photometry = attribute('photometry', 2).setUsage(DynamicDrawUsage)
  const diameter = attribute('angularDiameter', 1).setUsage(DynamicDrawUsage)
  const color = attribute('starTint', 3)
  planetNames.forEach((name, i) => {
    color.setXYZ(i, ...stellarTint(tint[name]))
    // Negative phase keys cannot coincide with a positive Hipparcos ID.
    photometry.setY(i, phaseForHip(-1 - i))
  })

  let first: ReturnType<typeof anchor> | undefined
  let second: ReturnType<typeof anchor> | undefined
  let lastUtc = NaN
  function sample(sky: SkySnapshot, next: SkySnapshot, utcMs: number) {
    if (!first || !second || !matches(first.sky, sky)) {
      first = second && matches(second.sky, sky) ? second : anchor(sky)
      second = anchor(next)
    } else if (lastUtc === utcMs) return
    lastUtc = utcMs
    const t = Math.max(0, Math.min(1, (utcMs - sky.utcMs) / 1000))
    const mix = (a: number, b: number) => a + (b - a) * t
    for (let i = 0; i < planetNames.length; i++) {
      const a = first.readings[i]!
      const b = second.readings[i]!
      const p = a.direction,
        q = b.direction
      position.setXYZ(i, mix(p.x, q.x), mix(p.y, q.y), mix(p.z, q.z))
      photometry.setX(i, mix(a.magnitude, b.magnitude))
      diameter.setX(i, mix(a.diameter, b.diameter))
    }
    position.needsUpdate = photometry.needsUpdate = diameter.needsUpdate = true
  }
  return { geometry, sample }
}
