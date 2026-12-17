import { add, assertFiniteVector, dot, magnitude, subtract, type Vec3 } from './vector'

/** East-positive longitude. Elevation is measured from the WGS 84 ellipsoid. */
export interface ObserverSite {
  readonly latitudeDeg: number
  readonly longitudeDeg: number
  readonly elevationM: number
}

// EPSG:7030, https://epsg.io/7030-ellipsoid
const DEG = Math.PI / 180
const FLATTENING = 1 / 298.257223563
const E2 = FLATTENING * (2 - FLATTENING)
const A = 6378.137
export const WGS84 = Object.freeze({
  equatorialRadiusKm: A,
  polarRadiusKm: A * (1 - FLATTENING),
})

function orientation({ latitudeDeg, longitudeDeg, elevationM }: ObserverSite) {
  if (!Number.isFinite(latitudeDeg) || Math.abs(latitudeDeg) > 90) {
    throw new RangeError('Latitude must be within ±90°')
  }
  if (!Number.isFinite(longitudeDeg) || Math.abs(longitudeDeg) > 180) {
    throw new RangeError('Longitude must be within ±180°')
  }
  if (!Number.isFinite(elevationM) || elevationM <= -WGS84.polarRadiusKm * 1000) {
    throw new RangeError('Elevation must be finite and above the centre of Earth')
  }
  return {
    sinLat: Math.sin(latitudeDeg * DEG),
    cosLat: Math.abs(latitudeDeg) === 90 ? 0 : Math.cos(latitudeDeg * DEG),
    sinLon: Math.sin(longitudeDeg * DEG),
    cosLon: Math.cos(longitudeDeg * DEG),
  }
}

/** ECEF positions are in km. +X crosses Greenwich, +Y 90° east, +Z the North Pole. */
export function geodeticToEcef(site: ObserverSite): Vec3 {
  const { sinLat, cosLat, sinLon, cosLon } = orientation(site)
  const h = site.elevationM / 1000
  const n = A / Math.sqrt(1 - E2 * sinLat ** 2)
  return {
    x: (n + h) * cosLat * cosLon,
    y: (n + h) * cosLat * sinLon,
    z: (n * (1 - E2) + h) * sinLat,
  }
}

/** Invert the geodetic normal for surface and orbital positions. Pole longitude defaults to 0. */
export function ecefToGeodetic(point: Vec3): ObserverSite {
  assertFiniteVector(point)
  const { x, y, z } = point
  const p = Math.hypot(x, y)
  if (p === 0 && z === 0) throw new RangeError('Earth centre has no geodetic coordinates')

  let latitude = Math.atan2(z, p * (1 - E2))
  for (let i = 0; i < 10; i++) {
    const sinLat = Math.sin(latitude)
    const n = A / Math.sqrt(1 - E2 * sinLat ** 2)
    const next = Math.atan2(z + E2 * n * sinLat, p)
    if (Math.abs(next - latitude) < 1e-14) {
      // Project onto geodetic up to avoid dividing by cos(latitude) near the poles.
      const h = p * Math.cos(latitude) + z * sinLat - A * Math.sqrt(1 - E2 * sinLat ** 2)
      return {
        latitudeDeg: latitude / DEG,
        longitudeDeg: p === 0 ? 0 : Math.atan2(y, x) / DEG,
        elevationM: h * 1000,
      }
    }
    latitude = next
  }
  throw new RangeError('Geodetic latitude did not converge')
}

// EPSG:9836, https://epsg.io/9836-method. ENU axes are +X east, +Y north, +Z up.
// Directions rotate without translation and preserve their magnitude.
export function ecefDirectionToEnu(direction: Vec3, site: ObserverSite): Vec3 {
  assertFiniteVector(direction)
  const { sinLat, cosLat, sinLon, cosLon } = orientation(site)
  const { x, y, z } = direction
  const radial = x * cosLon + y * sinLon
  return {
    x: -x * sinLon + y * cosLon,
    y: -radial * sinLat + z * cosLat,
    z: radial * cosLat + z * sinLat,
  }
}

export function enuDirectionToEcef(direction: Vec3, site: ObserverSite): Vec3 {
  assertFiniteVector(direction)
  const { sinLat, cosLat, sinLon, cosLon } = orientation(site)
  const { x, y, z } = direction
  const radial = z * cosLat - y * sinLat
  return {
    x: radial * cosLon - x * sinLon,
    y: radial * sinLon + x * cosLon,
    z: y * cosLat + z * sinLat,
  }
}

export function ecefToEnu(point: Vec3, site: ObserverSite): Vec3 {
  return ecefDirectionToEnu(subtract(point, geodeticToEcef(site)), site)
}

export function enuToEcef(point: Vec3, site: ObserverSite): Vec3 {
  return add(geodeticToEcef(site), enuDirectionToEcef(point, site))
}

export interface RayInterval {
  readonly nearKm: number
  readonly farKm: number
}

export interface Atmosphere {
  readonly bottomKm: number
  readonly topKm: number
}

/** A configurable simulation envelope. Air density and luminous heights are separate models. */
export const DEFAULT_ATMOSPHERE = Object.freeze({ bottomKm: 0, topKm: 120 })
const EPSILON_KM = 1e-9 // One micrometre, to ignore numerical surface contact.

/**
 * Forward distances inside a WGS 84 ellipsoid, or null for a miss. Exactly
 * tangent rays return a single distance. The direction need not be normalized.
 * Expanding both axes by heightKm approximates a constant geodetic height.
 */
export function rayEllipsoidInterval(
  origin: Vec3,
  direction: Vec3,
  heightKm = 0,
): RayInterval | null {
  assertFiniteVector(origin)
  const length = magnitude(direction)
  if (!Number.isFinite(length) || length === 0) throw new RangeError('Invalid ray direction')
  if (!Number.isFinite(heightKm) || heightKm < 0) throw new RangeError('Invalid shell height')
  const radius = WGS84.equatorialRadiusKm + heightKm
  const stretch = radius / (WGS84.polarRadiusKm + heightKm)
  // Scale Z to turn the ellipsoid into a sphere. Ray parameters stay in physical km.
  const p = { ...origin, z: origin.z * stretch }
  const d = {
    x: direction.x / length,
    y: direction.y / length,
    z: (direction.z / length) * stretch,
  }
  const speed2 = dot(d, d)
  const midpoint = -dot(p, d) / speed2
  // On the boundary the first crossing is exactly at the origin. Avoid
  // subtracting nearly equal roots for shallow rays at ground level.
  if (Math.abs(magnitude(p) - radius) <= EPSILON_KM) {
    return { nearKm: 0, farKm: Math.max(0, 2 * midpoint) }
  }
  const closest = Math.hypot(p.x + midpoint * d.x, p.y + midpoint * d.y, p.z + midpoint * d.z)
  if (closest > radius + EPSILON_KM) return null
  const halfChord =
    radius - closest <= EPSILON_KM
      ? 0
      : Math.sqrt(((radius - closest) * (radius + closest)) / speed2)
  const farKm = midpoint + halfChord
  if (farKm < -EPSILON_KM) return null
  return { nearKm: Math.max(0, midpoint - halfChord), farKm: Math.max(0, farKm) }
}

/** Geometry only. When the ray passes through Earth the far-side segment is also returned. */
export function atmosphereIntervals(
  origin: Vec3,
  direction: Vec3,
  shell: Atmosphere = DEFAULT_ATMOSPHERE,
): RayInterval[] {
  if (!(shell.bottomKm >= 0 && shell.bottomKm < shell.topKm)) {
    throw new RangeError('Atmospheric boundaries must satisfy 0 ≤ bottom < top')
  }
  const outer = rayEllipsoidInterval(origin, direction, shell.topKm)
  if (!outer || outer.farKm - outer.nearKm <= EPSILON_KM) return []
  const inner = rayEllipsoidInterval(origin, direction, shell.bottomKm)
  if (!inner || inner.farKm - inner.nearKm <= EPSILON_KM) return [outer]
  return [
    { nearKm: outer.nearKm, farKm: inner.nearKm },
    { nearKm: inner.farKm, farKm: outer.farKm },
  ].filter(({ nearKm, farKm }) => farKm - nearKm > EPSILON_KM)
}

/** Test a distant source. Surface contact alone leaves the horizon visible. */
export function isBelowHorizon(origin: Vec3, direction: Vec3): boolean {
  const earth = rayEllipsoidInterval(origin, direction)
  return !!earth && earth.farKm - earth.nearKm > EPSILON_KM
}

/** A finite meteor can be visible before its sight line intersects the Earth. */
export function earthOccludes(origin: Vec3, target: Vec3): boolean {
  const delta = subtract(target, origin)
  const distance = magnitude(delta)
  if (distance === 0) return false
  const earth = rayEllipsoidInterval(origin, delta)
  return !!earth && Math.min(earth.farKm, distance) - earth.nearKm > EPSILON_KM
}
