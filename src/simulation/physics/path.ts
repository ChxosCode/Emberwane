import { ecefToGeodetic, rayEllipsoidInterval, WGS84 } from '../../astronomy/earth'
import { assertFiniteVector, magnitude, type Vec3 } from '../../astronomy/vector'
import { ENTRY_KM, type Entry } from '../arrivals'

/** Only the incident state and identity cross from 2B. Air-relative ECEF
 * velocity already includes the encounter speed and rotating-air correction. */
export type EntryInput = Pick<
  Entry,
  'id' | 'utcMs' | 'massMg' | 'positionEcefKm' | 'velocityEcefKmS'
>

export function scale(v: Vec3, factor: number): Vec3 {
  return { x: v.x * factor, y: v.y * factor, z: v.z * factor }
}

/** The path in the rotating frame is straight. Its time law is numerical.
 * Intersect both shells once in the astronomy library's native km. */
export function entryPath(entry: EntryInput) {
  const { positionEcefKm: p, velocityEcefKmS: v } = entry
  assertFiniteVector(p)
  assertFiniteVector(v)
  const speedMS = magnitude(v) * 1000
  const massKg = entry.massMg / 1_000_000
  if (!(
    massKg > 0 &&
    speedMS > 0 &&
    Number.isFinite(0.5 * massKg * speedMS ** 2) &&
    Number.isSafeInteger(entry.utcMs) &&
    entry.id.length
  ))
    throw new RangeError('Invalid initial meteoroid state')

  const a = WGS84.equatorialRadiusKm + ENTRY_KM
  const b = WGS84.polarRadiusKm + ENTRY_KM
  const radius = Math.hypot(p.x, p.y, p.z * (a / b))
  const outer = rayEllipsoidInterval(p, v, ENTRY_KM)
  if (Math.abs(radius - a) > 1e-9 || !outer || outer.farKm <= 0)
    throw new RangeError('Expected an inbound crossing of the upper atmosphere')
  const surface = rayEllipsoidInterval(p, v)
  const endDistanceM = 1000 * (surface?.nearKm ?? outer.farKm)
  const endReason = surface ? ('ground' as const) : ('exit' as const)
  const origin = scale(p, 1000)
  const direction = scale(v, 1000 / speedMS)

  function positionAt(distanceM: number): Vec3 {
    return {
      x: origin.x + direction.x * distanceM,
      y: origin.y + direction.y * distanceM,
      z: origin.z + direction.z * distanceM,
    }
  }

  function altitudeAt(distanceM: number) {
    // A trial RK stage can overrun the end while bracketing a crossing.
    // Never sample the atmosphere underground or on the far side of Earth.
    const position = positionAt(Math.min(distanceM, endDistanceM))
    const height = ecefToGeodetic(scale(position, 0.001)).elevationM
    return Math.min(ENTRY_KM * 1000, Math.max(0, height))
  }

  return { massKg, speedMS, direction, endDistanceM, endReason, positionAt, altitudeAt }
}
