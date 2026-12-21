import { dot, magnitude, subtract, type Vec3 } from '../../astronomy/vector'
import { ease } from './evolution'
import { bottomKm, topKm, type AuroraFrame, type Column } from './types'

function cross(a: Vec3, b: Vec3): Vec3 {
  return {
    x: a.y * b.z - a.z * b.y,
    y: a.z * b.x - a.x * b.z,
    z: a.x * b.y - a.y * b.x,
  }
}

const epsilon = 1e-9

// Signed areas projected along the ENU ray yield the barycentric weights
// of B and C. Keep forward intersections from either side of the curtain.
function intersect(ray: Vec3, a: Vec3, b: Vec3, c: Vec3) {
  const normal = cross(subtract(b, a), subtract(c, a))
  const d = dot(normal, ray)
  if (d * dot(normal, a) <= 0 || d * d <= epsilon ** 2 * dot(normal, normal) * dot(ray, ray)) return
  const u = dot(ray, cross(c, a)) / d
  const v = dot(ray, cross(a, b)) / d
  if (u >= -epsilon && v >= -epsilon && u + v <= 1 + epsilon) return { u, v }
}

/** Broad relative emission in an ENU direction, before sky and terrain masking.
 * Resolve the same triangle strips as the renderer but omit fine rays and glow.
 * These are independent emission weights, without a photometric calibration. */
export function sampleAurora(frame: AuroraFrame, direction: Vec3) {
  const light = { green: 0, violet: 0, red: 0 }
  if (direction.z <= 0) return light

  function emit(a: Column, b: Column, along: number, up: number) {
    const h = bottomKm + up * (topKm - bottomKm)
    const fade = ease((h - bottomKm) / 10) * (1 - ease((h - 333) / (topKm - 333)))
    const mix = (first: number, second: number) =>
      fade * Math.max(0, first + along * (second - first))
    light.green += mix(a.green, b.green) * ease((h - 96) / 4) * Math.exp(-Math.max(0, h - 100) / 30)
    light.violet += mix(a.violet, b.violet) * Math.exp(-(((h - 98) / 5) ** 2))
    light.red += mix(a.red, b.red) * ease((h - 140) / 63) * Math.exp(-(((h - 260) / 85) ** 2))
  }

  for (const strip of frame.strips) {
    if (strip.length < 2) continue
    const closed = magnitude(subtract(strip[0]!.bottom, strip[strip.length - 1]!.bottom)) < 1e-6
    for (let i = 1; i < strip.length; i++) {
      const a = strip[i - 1]!
      const b = strip[i]!
      // Each cell owns its left column, plus the terminal edge of an open
      // strip. The lower triangle owns the diagonal. Folds can hit both faces.
      const last = i === strip.length - 1 && !closed
      const low = intersect(direction, a.bottom, a.top, b.bottom)
      if (low && (low.v < 1 - epsilon || last)) emit(a, b, low.v, low.u)
      const high = intersect(direction, b.top, b.bottom, a.top)
      if (high && high.u + high.v < 1 - epsilon && (high.v > epsilon || last))
        emit(a, b, 1 - high.v, 1 - high.u)
    }
  }
  return light
}
