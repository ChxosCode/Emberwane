import {
  DEFAULT_ATMOSPHERE,
  WGS84,
  ecefToGeodetic,
  geodeticToEcef,
  rayEllipsoidInterval,
  type ObserverSite,
} from '../../astronomy/earth'
import { ecefToEci, eciToEcef, type EarthOrientation } from '../../astronomy/ephemeris'
import { DEG } from '../../astronomy/frames'
import { add, dot, magnitude, subtract, type Vec3 } from '../../astronomy/vector'

// WGS 84 defining constants, in kilometers and seconds.
const GM = 398600.4418
const OMEGA = 7.292115e-5
export const ENTRY_KM = DEFAULT_ATMOSPHERE.topKm
const RADIUS = WGS84.equatorialRadiusKm + ENTRY_KM

/** Chord distance in km from the point on the upper shell over the site. */
export interface EntryRegion {
  readonly centerEcefKm: Vec3
  readonly radiusKm: number
}

export function entryRegion(site: ObserverSite, radiusKm: number): EntryRegion {
  if (!(radiusKm > 0 && Number.isFinite(radiusKm))) throw new RangeError('Invalid region radius')
  return { centerEcefKm: geodeticToEcef({ ...site, elevationM: ENTRY_KM * 1000 }), radiusKm }
}

function scale(v: Vec3, factor: number): Vec3 {
  return { x: v.x * factor, y: v.y * factor, z: v.z * factor }
}

function cross(a: Vec3, b: Vec3): Vec3 {
  return { x: a.y * b.z - a.z * b.y, y: a.z * b.x - a.x * b.z, z: a.x * b.y - a.y * b.x }
}

/** Tangent frame for one absolute time bucket, 1 km beyond the outer radius. */
export function streamPlane(radiant: Vec3, maxOffsetDeg: number) {
  const tilt = maxOffsetDeg * DEG
  const reference = Math.abs(radiant.z) < 0.95 ? { x: 0, y: 0, z: 1 } : { x: 1, y: 0, z: 0 }
  const tangent = cross(reference, radiant)
  const u = scale(tangent, 1 / magnitude(tangent))
  return {
    normal: radiant,
    u,
    v: cross(radiant, u),
    origin: scale(radiant, RADIUS + 1),
    maxTurn: 2 * Math.sin(tilt / 2),
  }
}

type Plane = ReturnType<typeof streamPlane>

/** Conservatively project a whole search ball onto every possible tilted
 * plane. Final inclusion is tested at the exact crossing in Earth-fixed km. */
export function planeBounds(
  plane: Plane,
  start: EarthOrientation,
  durationS: number,
  region?: EntryRegion,
) {
  const center = region ? ecefToEci(region.centerEcefKm, start) : { x: 0, y: 0, z: 0 }
  const radius = region ? region.radiusKm + magnitude(center) * OMEGA * durationS : RADIUS
  const rel = subtract(center, plane.origin)
  // A rotation through angle a moves a vector by at most 2 |v| sin(a/2).
  const margin = radius + magnitude(rel) * plane.maxTurn
  const limit = RADIUS + (RADIUS + 1) * plane.maxTurn
  return { u: dot(rel, plane.u), v: dot(rel, plane.v), margin, limit }
}

/** Parallel-transport the plane coordinates through the sampled offset.
 * Area stays perpendicular to travel, including away from the mean radiant. */
function planePoint(plane: Plane, radiant: Vec3, u: number, v: number) {
  const tangent = add(scale(plane.u, u), scale(plane.v, v))
  const tilt = dot(tangent, radiant) / (1 + dot(plane.normal, radiant))
  // Slide along travel so even a strongly tilted plane is entirely upstream.
  const lift = (RADIUS + 1) * (1 - dot(plane.normal, radiant))
  return add(
    add(plane.origin, scale(radiant, lift)),
    subtract(tangent, scale(add(plane.normal, radiant), tilt)),
  )
}

// Precession/nutation are held at the bucket start. Spin advances continuously.
function fixedFrame(vector: Vec3, start: EarthOrientation, sin: number, cos: number): Vec3 {
  const { x, y, z } = eciToEcef(vector, start)
  return { x: x * cos + y * sin, y: y * cos - x * sin, z }
}

export function intersectEntry(
  plane: Plane,
  start: EarthOrientation,
  seconds: number,
  radiant: Vec3,
  geocentricKmS: number,
  u: number,
  v: number,
  region?: EntryRegion,
) {
  const sin = Math.sin(OMEGA * seconds),
    cos = Math.cos(OMEGA * seconds)
  const upstream = fixedFrame(planePoint(plane, radiant, u, v), start, sin, cos)
  const source = fixedFrame(radiant, start, sin, cos)
  const travel = scale(source, -1)
  const interval = rayEllipsoidInterval(upstream, travel, ENTRY_KM)
  if (!interval || interval.nearKm === interval.farKm) return null
  const positionEcefKm = add(upstream, scale(travel, interval.nearKm))
  if (region && magnitude(subtract(positionEcefKm, region.centerEcefKm)) > region.radiusKm)
    return null

  // Gravity changes speed by conservation of energy. The straight-line
  // approximation omits zenith attraction and gravitational focusing.
  const entryKmS = Math.sqrt(geocentricKmS ** 2 + (2 * GM) / magnitude(positionEcefKm))
  const velocityEciKmS = scale(radiant, -entryKmS)
  const { x, y, z } = positionEcefKm
  const windlessAir = { x: -OMEGA * y, y: OMEGA * x, z: 0 }
  const velocityEcefKmS = subtract(scale(travel, entryKmS), windlessAir)
  const relativeKmS = magnitude(velocityEcefKmS)
  const normal = { x, y, z: z * (RADIUS / (WGS84.polarRadiusKm + ENTRY_KM)) ** 2 }
  const incidence = -dot(normal, velocityEcefKmS) / (magnitude(normal) * relativeKmS)
  if (incidence <= 0) return null
  return {
    positionEcefKm,
    velocityEciKmS,
    velocityEcefKmS,
    entryKmS,
    relativeKmS,
    ...ecefToGeodetic(positionEcefKm),
    entryAngleDeg: Math.asin(Math.min(1, incidence)) / DEG,
    flightFromPlaneS: interval.nearKm / entryKmS,
  }
}
