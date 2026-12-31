// Source-space optical loss. No camera, exposure, display gain or threshold.
// The weather snapshot is immutable for the lifetime of a sampler.
import type { Vec3 } from '../../astronomy/vector'
import { cloudFrame, opticalDepth, type CloudFrame } from './field.ts'
import { validRay, type Ray, type Weather } from './weather.ts'

export function cloudExtinctionMag(depth: number) {
  if (!(depth >= 0)) throw RangeError('Invalid cloud depth')
  // Use depth directly. exp(-depth) can underflow before magnitude does.
  return (2.5 / Math.LN10) * depth
}

export function cloudDirection(enu: Vec3): Ray {
  return { x: enu.x, y: enu.z, z: -enu.y }
}

export interface DiskOptions {
  /** One ray at each equal projected area sample. */
  samples?: number
  /** Unit vector from the Moon toward the Sun in east/up/south coordinates. */
  sun?: Ray
  /** Relative incident light at a lunar surface normal (east/up/south).
   * Only redistributes the cloud beam weights within the physical disk. */
  illumination?: (normal: Ray) => number
  /** Optional skyline obstruction. The geometric horizon is always applied. */
  blocked?: (ray: Ray) => boolean
  /** Clear-air direct transmission by altitude. Applied per ray once. */
  air?: (ray: Ray) => number
}
export interface DiskReading {
  /** Cloud transmission toward the center. Zero if the center is below the horizon. */
  center: number
  /** Mean transmission of the unblocked emitting area, weighted by emission. */
  mean: number
  /** Cloud transmission weighted by the remaining light across an eclipse. */
  beam: number
  minimum: number
  maximum: number
  /** Resolved spread of at least five percentage points across the emitting area. */
  partial: boolean
  /** Fraction of projected area above the horizon and terrain, before clouds. */
  visibleFraction: number
  /** Transmission of the entire source, including horizon and terrain. */
  receivedFraction: number
  /** Air transmission on the unblocked emitting area. */
  air: number
  /** Entire disk including clouds, air and obstruction. */
  total: number
  /** Magnitude loss for the weather alone, even for a very opaque disk. */
  extinctionMag: number
  /** No sampled sunlit surface, or all of it lies behind the skyline. */
  hasLight: boolean
}

/** A bound callback can be passed directly to exposure and train sampling.
 * Reuse the frame only at identical fractional UTC. A long flight sweep
 * must not retain its history. */
export function createCloudOptics(weather: Weather, steps = 320) {
  if (weather.revision !== 1 || !Number.isInteger(steps) || steps <= 0)
    throw RangeError('Invalid weather revision or direct integration count')
  const frames = new Map<number, CloudFrame>()
  function frame(utcMs: number) {
    let value = frames.get(utcMs)
    if (!value) {
      value = cloudFrame(weather, utcMs)
      if (frames.size >= 8) frames.delete(frames.keys().next().value!)
      frames.set(utcMs, value)
    }
    return value
  }
  function depth(direction: Ray, utcMs: number, rangeKm = Infinity) {
    if (!validRay(direction) || !(rangeKm >= 0)) throw RangeError('Invalid direct sightline')
    const sky = frame(utcMs)
    return (
      opticalDepth(sky.low, direction, rangeKm, steps) +
      opticalDepth(sky.high, direction, rangeKm, steps)
    )
  }
  function ray(direction: Ray, utcMs: number, rangeKm = Infinity) {
    return Math.exp(-depth(direction, utcMs, rangeKm))
  }
  function beam(enuKm: Vec3, utcMs: number) {
    const { x, y, z } = enuKm
    const distance = Math.hypot(x, y, z)
    if (!Number.isFinite(distance) || distance === 0 || !Number.isFinite(utcMs))
      throw RangeError('Invalid finite source')
    if (z < 0) return 0
    return ray({ x: x / distance, y: z / distance, z: -y / distance }, utcMs, distance)
  }

  function disk(
    center: Ray,
    utcMs: number,
    radiusRad: number,
    options: DiskOptions = {},
  ): DiskReading {
    const { samples = 129, sun, illumination, blocked } = options
    const unit = (r: Ray) => validRay({ x: r.x, y: Math.abs(r.y), z: r.z })
    if (
      !unit(center) ||
      !Number.isFinite(utcMs) ||
      !Number.isInteger(samples) ||
      samples < 1 ||
      !(radiusRad > 0 && radiusRad < Math.PI / 2) ||
      (sun && !unit(sun)) ||
      (illumination && !sun)
    )
      throw RangeError('Invalid apparent disk')
    // Orthogonal unit tangents. The sampling pattern is fixed in the
    // observer's local frame, independent of screen orientation and zoom.
    const { x, y, z } = center,
      horizontal = Math.hypot(x, z)
    const ex = horizontal ? -z / horizontal : 1,
      ez = horizontal ? x / horizontal : 0
    const nx = -y * ez,
      ny = x * ez - z * ex,
      nz = y * ex
    const sine = Math.sin(radiusRad)
    const centerDepth = y < 0 ? Infinity : depth(center, utcMs)
    let totalWeight = 0,
      openWeight = 0,
      openArea = 0,
      beamWeight = 0,
      beamLight = 0,
      airLight = 0,
      received = 0
    let minDepth = Infinity,
      maxDepth = 0,
      scaled = 0
    // Integrate paired, opposite rays. For odd counts the innermost cell
    // uses the center. Each pair covers two cells on the projected disk.
    const odd = samples % 2
    for (let i = 0; i < samples; i++) {
      const j = Math.floor((i - odd) / 2)
      const radius = j < 0 ? 0 : Math.sqrt((2 * j + 1 + odd) / samples)
      const angle = (j + 0.5) * (Math.PI * (3 - Math.sqrt(5)))
      const a = (i % 2 === odd ? 1 : -1) * radius * Math.cos(angle)
      const b = (i % 2 === odd ? 1 : -1) * radius * Math.sin(angle)
      const axial = Math.sqrt(1 - radius * radius * sine * sine)
      const d = {
        x: axial * x + sine * (a * ex + b * nx),
        y: axial * y + sine * b * ny,
        z: axial * z + sine * (a * ez + b * nz),
      }
      let weight = 1
      let remaining = 1
      if (sun) {
        // Near intersection on the lunar sphere. Approximate sunlit
        // emission by the incidence cosine, excluding glare and earthshine.
        const limb = Math.sqrt(1 - radius * radius)
        const along = axial / sine - limb
        const normalX = along * d.x - x / sine,
          normalY = along * d.y - y / sine,
          normalZ = along * d.z - z / sine
        weight = Math.max(0, normalX * sun.x + normalY * sun.y + normalZ * sun.z)
        if (illumination) {
          remaining = illumination({ x: normalX, y: normalY, z: normalZ })
          if (!(remaining >= 0 && remaining <= 1)) throw RangeError('Invalid lunar illumination')
        }
      }
      totalWeight += weight
      if (d.y < 0 || blocked?.(d)) continue
      openArea++
      if (!weight) continue
      openWeight += weight
      const tau = j < 0 ? centerDepth : depth(d, utcMs)
      const air = options.air?.(d) ?? 1
      if (!(air >= 0 && air <= 1)) throw RangeError('Invalid clear-air transmission')
      airLight += air * weight
      const transmission = Math.exp(-tau)
      received += air * weight * transmission
      if (illumination) {
        // Normalize out the disk's changing brightness. The source supplies
        // that separately. Both averages share this exact cloud ray.
        beamWeight += weight * remaining
        beamLight += weight * remaining * transmission
      }
      // Sum intensities relative to the brightest ray. Taking a log
      // after averaging transmitted fractions otherwise loses dim beams.
      if (tau < minDepth) {
        scaled *= Math.exp(tau - minDepth)
        minDepth = tau
      }
      scaled += weight * Math.exp(minDepth - tau)
      maxDepth = Math.max(maxDepth, tau)
    }
    const effective = openWeight ? minDepth - Math.log(Math.min(1, scaled / openWeight)) : Infinity
    const minimum = openWeight ? Math.exp(-maxDepth) : 0,
      maximum = Math.exp(-minDepth)
    const mean = Math.exp(-effective)
    return {
      center: Math.exp(-centerDepth),
      mean,
      beam: illumination ? (beamWeight ? beamLight / beamWeight : 0) : mean,
      minimum,
      maximum,
      partial: maximum - minimum >= 0.05,
      visibleFraction: openArea / samples,
      receivedFraction: totalWeight ? (mean * openWeight) / totalWeight : 0,
      air: openWeight ? airLight / openWeight : 0,
      total: totalWeight ? received / totalWeight : 0,
      extinctionMag: cloudExtinctionMag(effective),
      hasLight: openWeight > 0,
    }
  }
  return { beam, depth, ray, disk }
}

export type CloudOptics = ReturnType<typeof createCloudOptics>
