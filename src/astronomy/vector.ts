/** Coordinates and units are specified by the calling frame. */
export type Vec3 = { readonly x: number; readonly y: number; readonly z: number }

export function dot(a: Vec3, b: Vec3): number {
  return a.x * b.x + a.y * b.y + a.z * b.z
}

export function add(a: Vec3, b: Vec3): Vec3 {
  return { x: a.x + b.x, y: a.y + b.y, z: a.z + b.z }
}

export function subtract(a: Vec3, b: Vec3): Vec3 {
  return { x: a.x - b.x, y: a.y - b.y, z: a.z - b.z }
}

export function magnitude(v: Vec3): number {
  return Math.hypot(v.x, v.y, v.z)
}

export function assertFiniteVector(v: Vec3): void {
  if (!Number.isFinite(v.x) || !Number.isFinite(v.y) || !Number.isFinite(v.z)) {
    throw new RangeError('Vector components must be finite')
  }
}
