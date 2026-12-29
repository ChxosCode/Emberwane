import { KM_PER_AU } from 'astronomy-engine'
import { ecefToEci } from '../ephemeris'
import { DEG, eciToEquatorial, enuToHorizontal, rotate, wrapDegrees } from '../frames'
import type { SkySnapshot } from '../observation'
import { add, dot, magnitude, subtract, type Vec3 } from '../vector'
import { cometCatalog, type Apparition } from './catalog'
import { trajectoryAt } from './trajectory'
export { cometCatalog, cometName, covers, type Apparition, type CometId } from './catalog'

function scale(v: Vec3, by: number) {
  return { x: v.x * by, y: v.y * by, z: v.z * by }
}
function unit(v: Vec3) {
  return scale(v, 1 / magnitude(v))
}
function separation(v: Vec3, w: Vec3) {
  return (2 * Math.atan2(magnitude(subtract(v, w)), magnitude(add(v, w)))) / DEG
}

function tangent(axis: Vec3) {
  const equatorial = eciToEquatorial(axis)
  const ra = equatorial.raDeg * DEG
  const east = { x: -Math.sin(ra), y: Math.cos(ra), z: 0 }
  const north = {
    x: -axis.z * Math.cos(ra),
    y: -axis.z * Math.sin(ra),
    z: Math.hypot(axis.x, axis.y),
  }
  return { equatorial, east, north }
}

// Relative to the stellar frame, including the observer's rotation around
// Earth's axis. At the first/last instant use a one-sided difference.
function angularMotion(a: Apparition, sky: SkySnapshot) {
  const start = Math.max(a.startUtcMs, sky.utcMs - 30_000)
  const end = Math.min(a.untilUtcMs - 1, sky.utcMs + 30_000)
  function at(utc: number) {
    const angle = (utc - sky.utcMs) * 7.292115e-8
    const s = Math.sin(angle),
      c = Math.cos(angle)
    const { x, y, z } = sky.observerEcefKm
    const site = ecefToEci({ x: x * c - y * s, y: y * c + x * s, z }, sky)
    return unit(subtract(trajectoryAt(a, utc)!.eciKm, site))
  }
  return (separation(at(start), at(end)) * 3_600_000) / (end - start)
}

/** A dated, airless sightline. The track has light-time and aberration
 * corrections. Apply site parallax once, with the same frame as planetsAt.
 * Retain the head below the horizon so the caller can still project dust. */
export function cometPosition(apparition: Apparition, sky: SkySnapshot) {
  const geo = trajectoryAt(apparition, sky.utcMs)
  if (!geo) return null
  const site = ecefToEci(sky.observerEcefKm, sky)
  const ray = subtract(geo.eciKm, site)
  const head = unit(ray)
  const axisEnu = rotate(head, sky.eciToEnu)
  const local = tangent(head)

  // Reconstruct the three-dimensional Sun-to-comet direction using the
  // geocentric sky-plane PA and phase, then project onto the site's plane.
  // Do not use RA of date or treat catalog north as local up.
  const axis = unit(geo.eciKm)
  const { east, north } = tangent(axis)
  const pa = geo.antiSunPA * DEG,
    phase = geo.phaseDeg * DEG
  const radial = add(scale(north, Math.cos(pa)), scale(east, Math.sin(pa)))
  const away = add(scale(axis, Math.cos(phase)), scale(radial, Math.sin(phase)))
  const projected = subtract(away, scale(head, dot(away, head)))
  const resolved = magnitude(projected) > 1e-8
  return {
    id: apparition.id,
    apparitionId: apparition.apparitionId,
    utcMs: sky.utcMs,
    ...local.equatorial,
    ...enuToHorizontal(axisEnu),
    axisEnu,
    distanceKm: magnitude(ray),
    heliocentricKm: geo.heliocentricAu * KM_PER_AU,
    elongationDeg: separation(head, unit(subtract(sky.sunEciKm, site))),
    phaseDeg: separation(head, away),
    motionDegPerHour: angularMotion(apparition, sky),
    // East of ICRF north. The projected reverse velocity is a geocentric
    // reference for future dust work, not a measurement of a visible tail.
    negativeVelocityGeocentricDeg: geo.negativeVelocityPA,
    antiSunPositionAngleDeg: resolved
      ? wrapDegrees(Math.atan2(dot(away, local.east), dot(away, local.north)) / DEG)
      : null,
    antiSunEnu: resolved ? rotate(unit(projected), sky.eciToEnu) : null,
  }
}

export type CometReading = NonNullable<ReturnType<typeof cometPosition>>

/** Evaluated on demand, outside the high-frequency meteor worker path. */
export function cometsAt(sky: SkySnapshot): readonly CometReading[] {
  const result: CometReading[] = []
  for (const apparition of cometCatalog) {
    const reading = cometPosition(apparition, sky)
    if (reading) result.push(reading)
  }
  return result
}
