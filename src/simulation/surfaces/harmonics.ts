import { dot, type Vec3 } from '../../astronomy/vector'
import type { FlashField } from '../illumination/types'
import type { SurfaceColor } from './types'

// Real polynomial harmonics grouped by degree 0, 1, 2 and 4. Degree 3
// vanishes in the hemisphere cosine integral. The shader consumes these
// same unnormalized basis functions, in ENU order, once per surface.
function basis({ x, y, z }: Vec3) {
  const xx = x * x,
    yy = y * y,
    zz = z * z,
    m = xx - yy,
    q = 2 * x * y
  return [
    1,
    x,
    y,
    z,
    3 * zz - 1,
    x * z,
    y * z,
    m,
    q,
    35 * zz * zz - 30 * zz + 3,
    x * z * (7 * zz - 3),
    y * z * (7 * zz - 3),
    m * (7 * zz - 1),
    q * (7 * zz - 1),
    x * z * (xx - 3 * yy),
    y * z * (3 * xx - yy),
    m * m - q * q,
    2 * m * q,
  ]
}

// The Legendre projection of max(0,c) uses 1/4, 1/2, 5/16, -3/32.
// Factor P_l(n·w) into products of basis terms at n and w. Absorb each
// term's normalization into the projection so evaluation only needs a dot.
const k2 = 5 / 16,
  k4 = -3 / 32
const weights = [
  1 / 4,
  1 / 2,
  1 / 2,
  1 / 2,
  k2 / 4,
  3 * k2,
  3 * k2,
  (3 * k2) / 4,
  (3 * k2) / 4,
  k4 / 64,
  (5 * k4) / 8,
  (5 * k4) / 8,
  (5 * k4) / 16,
  (5 * k4) / 16,
  (35 * k4) / 8,
  (35 * k4) / 8,
  (35 * k4) / 64,
  (35 * k4) / 64,
]
const terms = weights.length

// Each harmonic is the product of a latitude factor and one of nine
// azimuth terms. Reduce each ring once before folding in the latitude.
const order = [0, 1, 2, 0, 0, 1, 2, 3, 4, 0, 1, 2, 3, 4, 5, 6, 7, 8]
const cosTerms = [0, 1, 1, 3, 4, 5, 5, 7, 7, 9, 10, 10, 12, 12, 14, 14, 16, 16]
const elevation = (j: number, height: number) => (Math.PI / 2) * (j / (height - 1)) ** 2

function check(field: FlashField) {
  const { width, height, rgba } = field
  if (!(
    Number.isInteger(width) &&
    width > 0 &&
    Number.isInteger(height) &&
    height >= 2 &&
    rgba.length === 4 * width * height
  ))
    throw new RangeError('Expected an angular grid with horizon and zenith rows')
}

function grid(width: number, height: number) {
  // Azimuth zero is north, increasing eastward. Polynomial longitude
  // is measured from east toward north.
  const azimuth = new Float64Array(width * 9)
  for (let i = 0; i < width; i++) {
    const phi = Math.PI / 2 - (2 * Math.PI * i) / width
    azimuth[9 * i] = 1
    for (let m = 1; m <= 4; m++) {
      azimuth[9 * i + 2 * m - 1] = Math.cos(m * phi)
      azimuth[9 * i + 2 * m] = Math.sin(m * phi)
    }
  }
  const latitude = new Float64Array(height * terms)
  for (let j = 0; j < height; j++) {
    const h = elevation(j, height)
    const p = basis({ x: Math.cos(h), y: 0, z: Math.sin(h) })
    // Integrate in z = sin(elevation). Each node gets half of each
    // adjacent z interval, including half-cells at the horizon and zenith.
    const lo = Math.sin(elevation(Math.max(0, j - 1), height))
    const hi = Math.sin(elevation(Math.min(j + 1, height - 1), height))
    const solidAngle = (Math.PI / width) * (hi - lo)
    for (let l = 0; l < terms; l++)
      latitude[j * terms + l] = solidAngle * weights[l]! * p[cosTerms[l]!]!
  }
  return { width, height, azimuth, latitude }
}

// Cache only geometry, never the mutable 4E field or a UTC-dependent result.
let geometry: ReturnType<typeof grid> | undefined

/** Returns independently owned, interleaved RGB and illuminance coefficients.
 * Physical inputs do not include the field's separate diagnostic gain. */
export function projectSky(field: FlashField) {
  check(field)
  const { width, height, rgba } = field
  if (geometry?.width !== width || geometry.height !== height) geometry = grid(width, height)
  const { azimuth, latitude } = geometry
  const output = new Float64Array(4 * terms)
  const ring = new Float64Array(4 * 9)
  let i = 0
  for (let j = 0; j < height; j++) {
    ring.fill(0)
    for (let x = 0; x < width; x++) {
      const r = rgba[i++]!,
        g = rgba[i++]!,
        b = rgba[i++]!,
        v = rgba[i++]!
      for (let m = 0; m < 9; m++) {
        const w = azimuth[x * 9 + m]!
        const l = 4 * m
        ring[l] = ring[l]! + r * w
        ring[l + 1] = ring[l + 1]! + g * w
        ring[l + 2] = ring[l + 2]! + b * w
        ring[l + 3] = ring[l + 3]! + v * w
      }
    }
    for (let t = 0; t < terms; t++) {
      const w = latitude[j * terms + t]!,
        l = 4 * order[t]!
      for (let c = 0; c < 4; c++) output[t * 4 + c] = output[t * 4 + c]! + ring[l + c]! * w
    }
  }
  return new Float32Array(output)
}

/** Diffuse lighting on an ENU unit normal in lux. Signed linear channels
 * are preserved until display. Reject a nonphysical negative scalar lobe. */
export function evaluateSky(coeffs: Float32Array, normal: Vec3): SurfaceColor {
  if (coeffs.length !== 4 * terms) throw new RangeError('Expected 18 RGBA sky coefficients')
  const p = basis(normal)
  let red = 0,
    green = 0,
    blue = 0,
    total = 0
  for (let i = 0; i < terms; i++) {
    red += coeffs[4 * i]! * p[i]!
    green += coeffs[4 * i + 1]! * p[i]!
    blue += coeffs[4 * i + 2]! * p[i]!
    total += coeffs[4 * i + 3]! * p[i]!
  }
  return total > 0 ? [red, green, blue, total] : [0, 0, 0, 0]
}

/** Reference quadrature. Integrate the true positive cosine at every sky
 * texel, independent of the harmonic approximation. No ground bounce. */
export function integrateSky(field: FlashField, normal: Vec3): SurfaceColor {
  check(field)
  const { rgba, width, height } = field
  const step = (2 * Math.PI) / width
  let r = 0,
    g = 0,
    b = 0,
    v = 0
  for (let j = 0; j < height; j++) {
    const h = elevation(j, height)
    const z = Math.sin(h),
      horizontal = Math.cos(h)
    const lower = j === 0 ? 0 : (z + Math.sin(elevation(j - 1, height))) / 2
    const upper = j === height - 1 ? 1 : (z + Math.sin(elevation(j + 1, height))) / 2
    for (let i = 0; i < width; i++) {
      const source = { x: horizontal * Math.sin(i * step), y: horizontal * Math.cos(i * step), z }
      const weight = Math.max(0, dot(normal, source)) * step * (upper - lower)
      const p = 4 * (j * width + i)
      r += weight * rgba[p]!
      g += weight * rgba[p + 1]!
      b += weight * rgba[p + 2]!
      v += weight * rgba[p + 3]!
    }
  }
  return [r, g, b, v]
}
