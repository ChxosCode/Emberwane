import { assertFiniteVector, dot, type Vec3 } from './vector'
import type { Equatorial } from './radiant'

export interface Horizontal {
  readonly azimuthDeg: number
  readonly altitudeDeg: number
}

/** Images of the source X, Y, Z unit axes in the destination frame. */
export type Basis = readonly [Vec3, Vec3, Vec3]
export const DEG = Math.PI / 180

export function wrapDegrees(degrees: number) {
  return ((degrees % 360) + 360) % 360
}

export function rotate(v: Vec3, [i, j, k]: Basis): Vec3 {
  assertFiniteVector(v)
  return {
    x: i.x * v.x + j.x * v.y + k.x * v.z,
    y: i.y * v.x + j.y * v.y + k.y * v.z,
    z: i.z * v.x + j.z * v.y + k.z * v.z,
  }
}

/** The transpose is the inverse for orthonormal frames. */
export function unrotate(v: Vec3, [i, j, k]: Basis): Vec3 {
  assertFiniteVector(v)
  return { x: dot(i, v), y: dot(j, v), z: dot(k, v) }
}

export function transformBasis([i, j, k]: Basis, transform: (v: Vec3) => Vec3): Basis {
  return [transform(i), transform(j), transform(k)]
}

function sphericalDirection(longitude: number, latitude: number): Vec3 {
  if (!Number.isFinite(longitude) || !Number.isFinite(latitude) || Math.abs(latitude) > 90) {
    throw new RangeError('Invalid angular coordinates')
  }
  const radius = Math.cos(latitude * DEG)
  return {
    x: radius * Math.cos(longitude * DEG),
    y: radius * Math.sin(longitude * DEG),
    z: Math.sin(latitude * DEG),
  }
}

function directionAngles(v: Vec3) {
  assertFiniteVector(v)
  const horizontal = Math.hypot(v.x, v.y)
  const length = Math.hypot(horizontal, v.z)
  if (!length) throw new RangeError('A zero vector has no direction')
  // Azimuth at the zenith and RA at the pole are undefined. Use 0 by convention.
  const longitude = horizontal < length * 1e-14 ? 0 : wrapDegrees(Math.atan2(v.y, v.x) / DEG)
  return { longitude, latitude: Math.atan2(v.z, horizontal) / DEG }
}

export function equatorialToEci({ raDeg, decDeg }: Equatorial) {
  return sphericalDirection(raDeg, decDeg)
}

export function eciToEquatorial(direction: Vec3): Equatorial {
  const { longitude, latitude } = directionAngles(direction)
  return { raDeg: longitude, decDeg: latitude }
}

export function horizontalToEnu({ azimuthDeg, altitudeDeg }: Horizontal): Vec3 {
  const { x, y, z } = sphericalDirection(azimuthDeg, altitudeDeg)
  return { x: y, y: x, z }
}

export function enuToHorizontal({ x, y, z }: Vec3): Horizontal {
  const { longitude, latitude } = directionAngles({ x: y, y: x, z })
  return { azimuthDeg: longitude, altitudeDeg: latitude }
}
