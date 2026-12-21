import {
  ecefDirectionToEnu,
  ecefToGeodetic,
  enuDirectionToEcef,
  geodeticToEcef,
  rayEllipsoidInterval,
  WGS84,
} from '../../astronomy/earth'
import { DEG, wrapDegrees } from '../../astronomy/frames'
import { add, type Vec3 } from '../../astronomy/vector'
import { ENTRY_KM, type Entry } from '../../simulation/arrivals'
import { scale } from '../../simulation/physics/path'
import type { EntryLocation } from './types'

/** Compass entry is a convenience on a mean-radius globe. Only the resulting
 * geographic coordinates survive an observer change. The local frame also
 * defines the bearing convention at either pole using the chosen meridian. */
export function destination(
  site: EntryLocation,
  bearingDeg: number,
  distanceKm: number,
): EntryLocation {
  const here = { ...site, elevationM: 0 }
  const angle = distanceKm / 6371
  const bearing = bearingDeg * DEG
  const p = enuDirectionToEcef(
    {
      x: Math.sin(angle) * Math.sin(bearing),
      y: Math.sin(angle) * Math.cos(bearing),
      z: Math.cos(angle),
    },
    here,
  )
  if (!distanceKm) return { latitudeDeg: site.latitudeDeg, longitudeDeg: site.longitudeDeg }
  return {
    latitudeDeg: Math.atan2(p.z, Math.hypot(p.x, p.y)) / DEG,
    longitudeDeg: wrapDegrees(Math.atan2(p.y, p.x) / DEG + 180) - 180,
  }
}

// Entry angles use the local normal to the expanded ellipsoid. A geodetic
// normal at exactly 120 km differs slightly, which matters for grazing rays.
function tangentFrame(p: Vec3, longitudeDeg: number) {
  const a = WGS84.equatorialRadiusKm + ENTRY_KM
  const b = WGS84.polarRadiusKm + ENTRY_KM
  return {
    latitudeDeg: Math.atan2(p.z * (a / b) ** 2, Math.hypot(p.x, p.y)) / DEG,
    longitudeDeg,
    elevationM: 0,
  }
}

/** Always transport from the original ray. This avoids drift through repeated
 * moves. Inertial stream quantities remain provenance, as for speed trials. */
export function relocateEntry(source: Entry, target: EntryLocation): Entry {
  const ground = { ...target, elevationM: 0 }
  const origin = geodeticToEcef(ground)
  const up = enuDirectionToEcef({ x: 0, y: 0, z: 1 }, ground)
  const shell = rayEllipsoidInterval(origin, up, ENTRY_KM)
  if (!shell) throw new RangeError('Could not place the atmospheric entry.')
  const positionEcefKm = add(origin, scale(up, shell.farKm))
  const local = ecefDirectionToEnu(
    source.velocityEcefKmS,
    tangentFrame(source.positionEcefKm, source.longitudeDeg),
  )
  const velocityEcefKmS = enuDirectionToEcef(
    local,
    tangentFrame(positionEcefKm, target.longitudeDeg),
  )
  if (!(local.z < 0 && rayEllipsoidInterval(positionEcefKm, velocityEcefKmS, ENTRY_KM)?.farKm))
    throw new RangeError('The proposed path does not enter the atmosphere.')
  return {
    ...source,
    ...target,
    elevationM: ecefToGeodetic(positionEcefKm).elevationM,
    positionEcefKm,
    velocityEcefKmS,
  }
}
