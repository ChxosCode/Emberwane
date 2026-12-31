import {
  DataUtils,
  Matrix4,
  Vector3,
  Vector4,
  type DataTexture,
  type PerspectiveCamera,
} from 'three'
import { enuToHorizontal, horizontalToEnu, type Horizontal } from '../astronomy/frames'
import type { Illumination } from './illumination'

export interface GuidePoint {
  x: number
  y: number
}

export interface GuideSegment {
  a: GuidePoint
  b: GuidePoint
  trimA: boolean
  trimB: boolean
}

export function worldDirection(h: Horizontal) {
  const d = horizontalToEnu(h)
  return new Vector3(d.x, d.z, -d.y)
}

export function bearing(d: Vector3) {
  return enuToHorizontal({ x: d.x, y: -d.z, z: d.y })
}

// In this stationary perspective camera a great-circle arc projects to
// the same line as the chord. Clip *before* the divide. A line may cross
// the whole field with both endpoints offscreen, or one behind the eye.
export function clipArc(
  a: Vector4,
  b: Vector4,
  width: number,
  height: number,
): GuideSegment | null {
  let first = 0,
    last = 1
  function keep(left: number, right: number) {
    if (left < 0 && right < 0) return false
    if (left < 0) first = Math.max(first, left / (left - right))
    else if (right < 0) last = Math.min(last, left / (left - right))
    return last > first
  }
  if (
    !keep(a.w - 1e-7, b.w - 1e-7) ||
    !keep(a.w + a.x, b.w + b.x) ||
    !keep(a.w - a.x, b.w - b.x) ||
    !keep(a.w + a.y, b.w + b.y) ||
    !keep(a.w - a.y, b.w - b.y)
  )
    return null
  function point(t: number) {
    const w = a.w + t * (b.w - a.w)
    return {
      x: width * 0.5 * (1 + (a.x + t * (b.x - a.x)) / w),
      y: height * 0.5 * (1 - (a.y + t * (b.y - a.y)) / w),
    }
  }
  return { a: point(first), b: point(last), trimA: first === 0, trimB: last === 1 }
}

export function guideProjection(camera: PerspectiveCamera, light: Illumination) {
  const matrix = new Matrix4(),
    ray = new Vector3(),
    clip = new Vector4()
  let width = 0,
    height = 0,
    detailed = false
  let weatherThreshold: ((d: Vector3) => number) | undefined
  function update(w: number, h: number, detail: boolean, threshold?: (d: Vector3) => number) {
    width = w
    height = h
    detailed = detail
    weatherThreshold = threshold
    matrix.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse)
  }
  function project(d: Vector3, allowOutside = false) {
    if (d.y < 0) return null
    clip.set(d.x, d.y, d.z, 1).applyMatrix4(matrix)
    if (clip.w <= 0 || (!allowOutside && (Math.abs(clip.x) > clip.w || Math.abs(clip.y) > clip.w)))
      return null
    return { x: width * 0.5 * (1 + clip.x / clip.w), y: height * 0.5 * (1 - clip.y / clip.w) }
  }
  function segment(a: Vector3, b: Vector3) {
    if (a.y <= 0 && b.y <= 0) return null
    const start = clip.set(a.x, a.y, a.z, 1).applyMatrix4(matrix)
    const end = new Vector4(b.x, b.y, b.z, 1).applyMatrix4(matrix)
    return clipArc(start, end, width, height)
  }
  function clear(x: number, y: number, blocked: (h: Horizontal) => boolean) {
    ray.set((x * 2) / width - 1, 1 - (y * 2) / height, 0).unproject(camera)
    return ray.y > 0 && !blocked(bearing(ray))
  }
  // Same half-float lookup and interpolation as illumination.glsl. The
  // simulated observer's manual limit, sensitivity and gaze never enter it.
  function margin(d: Vector3, mag: number) {
    if (
      d.y <= 0 ||
      d.distanceTo(light.sun.value) < light.sunRadius.value * light.diskScale.value.x ||
      d.distanceTo(light.moon.value) < light.moonRadius.value * light.diskScale.value.y
    )
      return -Infinity
    const air = light.airLoss.value.image
    const elevation = (Math.asin(Math.min(1, d.y)) * 2) / Math.PI
    const t = Math.sqrt(elevation) * (air.width - 1)
    const loss = linear(air.data as Uint16Array, Math.floor(t), Math.ceil(t), t)
    if (weatherThreshold) return weatherThreshold(d) - mag - loss + (detailed ? 0.52 : 0)
    const azimuth = Math.atan2(d.x, -d.z) / (2 * Math.PI)
    let threshold = sample(light.starLimit.value, azimuth, elevation, 1)
    const field = light.auroraField.value
    const curve = light.auroraResponse.value?.image
    if (field && curve) {
      const w = light.auroraWeights.value
      const extra =
        (w.x * sample(field, azimuth, elevation, 2) +
          w.y * sample(field, azimuth, elevation, 2, 1)) /
        1024
      if (extra > 0) {
        const clear = sample(light.skyLight.value, azimuth, elevation, 4)
        const combined =
          clear - 0.75257499 * Math.log2(1 + (extra * 2 ** (1.32877124 * clear)) / 108065)
        const limit = (brightness: number) => {
          const a = Math.max(0, Math.min(1, brightness / 24)) * (curve.width - 1)
          return linear(curve.data as Uint16Array, Math.floor(a), Math.ceil(a), a)
        }
        threshold += Math.min(0, limit(combined) - limit(clear))
      }
    }
    return threshold - mag - loss + (detailed ? 0.52 : 0)
  }
  return { update, project, segment, clear, margin }
}

function sample(
  texture: DataTexture,
  azimuth: number,
  elevation: number,
  stride: number,
  channel = 0,
) {
  const { width, height, data } = texture.image
  // Tiny negative bearings at true north can round up to one full turn.
  const u = ((azimuth - Math.floor(azimuth)) * width) % width
  const v = elevation * (height - 1)
  const horizontal = (row: number) => {
    const index = row * width * stride + channel
    return linear(
      data as Uint16Array,
      index + Math.floor(u) * stride,
      index + ((Math.floor(u) + 1) % width) * stride,
      u,
    )
  }
  return horizontal(Math.floor(v)) * (1 - (v % 1)) + horizontal(Math.ceil(v)) * (v % 1)
}

function linear(values: Uint16Array, a: number, b: number, fraction: number) {
  return (
    DataUtils.fromHalfFloat(values[a]!) * (1 - (fraction % 1)) +
    DataUtils.fromHalfFloat(values[b]!) * (fraction % 1)
  )
}
