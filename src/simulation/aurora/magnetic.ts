import { geodeticToEcef, WGS84, type ObserverSite } from '../../astronomy/earth'
import { eciToEcef, ephemerisAt } from '../../astronomy/ephemeris'
import { DEG, rotate, unrotate, wrapDegrees, type Basis } from '../../astronomy/frames'
import { dot, magnitude, type Vec3 } from '../../astronomy/vector'

// Fixed WMM2025 centered dipole, geocentric latitude. No secular drift.
// https://www.ncei.noaa.gov/products/wandering-geomagnetic-poles
const lat = 80.79 * DEG
const lon = -72.76 * DEG
const north = {
  x: Math.cos(lat) * Math.cos(lon),
  y: Math.cos(lat) * Math.sin(lon),
  z: Math.sin(lat),
}
// Magnetic longitude increases eastward from the pole's geographic meridian.
const magneticToEcef: Basis = [
  { x: Math.sin(lat) * Math.cos(lon), y: Math.sin(lat) * Math.sin(lon), z: -Math.cos(lat) },
  { x: -Math.sin(lon), y: Math.cos(lon), z: 0 },
  north,
]

export function magneticCoordinates(site: ObserverSite) {
  const { x, y, z } = unrotate(geodeticToEcef(site), magneticToEcef)
  const horizontal = Math.hypot(x, y)
  return {
    latitudeDeg: Math.atan2(z, horizontal) / DEG,
    longitudeDeg: horizontal < Math.abs(z) * 1e-14 ? 0 : wrapDegrees(Math.atan2(y, x) / DEG),
  }
}

/** Follow a magnetic direction to the expanded WGS 84 shell, in ECEF km.
 * Unwrapped longitudes let a continuous band cross the zero meridian. */
export function magneticPosition(
  latitudeDeg: number,
  longitudeDeg: number,
  heightKm: number,
): Vec3 {
  if (!(Math.abs(latitudeDeg) <= 90) || !Number.isFinite(heightKm) || heightKm < 0)
    throw new RangeError('Invalid magnetic latitude or height')
  const radius = Math.abs(latitudeDeg) === 90 ? 0 : Math.cos(latitudeDeg * DEG)
  const { x, y, z } = rotate(
    {
      x: radius * Math.cos(longitudeDeg * DEG),
      y: radius * Math.sin(longitudeDeg * DEG),
      z: Math.sin(latitudeDeg * DEG),
    },
    magneticToEcef,
  )
  const a = WGS84.equatorialRadiusKm + heightKm
  const b = WGS84.polarRadiusKm + heightKm
  const distance = 1 / Math.sqrt((x * x + y * y) / (a * a) + (z * z) / (b * b))
  return { x: x * distance, y: y * distance, z: z * distance }
}

/** Unit tangent along the dipole field line, oriented away from the Earth
 * in either hemisphere. At the magnetic equator use the northern convention. */
export function magneticUp(point: Vec3): Vec3 {
  const length = magnitude(point)
  if (!length || !Number.isFinite(length)) throw new RangeError('Invalid magnetic position')
  const sinLatitude = dot(point, north) / length
  // 3(m · r)r − m for unit dipole m and unit radial direction r.
  const radial = (3 * sinLatitude) / length
  const gain = (sinLatitude < -1e-14 ? -1 : 1) / Math.sqrt(1 + 3 * sinLatitude ** 2)
  return {
    x: (radial * point.x - north.x) * gain,
    y: (radial * point.y - north.y) * gain,
    z: (radial * point.z - north.z) * gain,
  }
}

/** Magnetic longitude opposite the subsolar meridian. Evaluate once per instant. */
export function magneticMidnight(utcMs: number): number {
  const sky = ephemerisAt(utcMs)
  const { x, y } = unrotate(eciToEcef(sky.sunEciKm, sky), magneticToEcef)
  return wrapDegrees(Math.atan2(-y, -x) / DEG)
}

// Approximate equatorward edge, absolute magnetic latitude for either oval.
// https://www.spaceweather.gov/content/tips-viewing-aurora
export function equatorwardLatitude(kp: number): number {
  if (!(kp >= 0 && kp <= 9)) throw new RangeError('Kp must be between 0 and 9')
  return 66 - 2 * kp
}
