import type { AirProfile, Bands } from './profile'

export const ceilingKm = 100
export const columnWidth = 256,
  columnHeight = 64
export interface PathLight {
  readonly transmission: Bands
  readonly added: Bands
}
export function bands(fn: (i: 0 | 1 | 2) => number): Bands {
  return [fn(0), fn(1), fn(2)]
}

export function compose(near: PathLight, far: PathLight): PathLight {
  return {
    transmission: bands((i) => near.transmission[i] * far.transmission[i]),
    added: bands((i) => near.added[i] + near.transmission[i] * far.added[i]),
  }
}

// Ground occlusion belongs to the finite chord. A ray which would hit
// Earth after reaching a nearby emitter still receives its light.
export function pathColumns(
  radius: number,
  h: number,
  mu: number,
  distance = Infinity,
  steps = 80,
  aerosolHeight = 1.2,
): readonly [number, number, number, number] {
  if (!(
    h >= 0 &&
    Number.isFinite(h) &&
    Math.abs(mu) <= 1 &&
    distance >= 0 &&
    Number.isInteger(steps) &&
    steps > 0
  ))
    throw RangeError('Invalid atmospheric ray')
  const r = radius + h,
    b = r * mu
  const tangent = b * b - h * (2 * radius + h)
  if (b < 0 && tangent >= 0 && distance > -b - Math.sqrt(tangent)) return [0, 0, 0, 0]
  const root = Math.sqrt(Math.max(0, b * b + (ceilingKm - h) * (2 * radius + ceilingKm + h)))
  const start = Math.max(0, -b - root),
    end = Math.min(distance, root - b)
  if (start >= end) return [0, 0, 0, 1]
  let m = 0,
    a = 0,
    o = 0
  // Integrate towards each endpoint from the closest approach. Quadratic
  // spacing resolves the thin boundary layer even on very long rays.
  const middle = Math.max(start, Math.min(end, -b))
  function half(edge: number) {
    if (edge === middle) return
    let last = middle
    for (let n = 1; n <= steps; n++) {
      const s = middle + (edge - middle) * (n / steps) ** 2
      const t = (last + s) * 0.5,
        ds = Math.abs(s - last)
      const y = Math.max(0, Math.sqrt(r * r + t * (2 * b + t)) - radius)
      m += ds * Math.exp(-y / 8)
      a += ds * Math.exp(-y / aerosolHeight)
      o += ds * Math.max(0, 1 - Math.abs(y - 25) / 15)
      last = s
    }
  }
  half(start)
  half(end)
  return [m, a, o, 1]
}
export function columns(radius: number, aerosolHeight: number) {
  const data = new Float32Array(columnWidth * columnHeight * 4)
  for (let y = 0; y < columnHeight; y++)
    for (let x = 0; x < columnWidth; x++) {
      const q = (x / (columnWidth - 1)) * 2 - 1
      data.set(
        pathColumns(
          radius,
          ceilingKm * (y / (columnHeight - 1)) ** 2,
          q * Math.abs(q),
          Infinity,
          64,
          aerosolHeight,
        ),
        (y * columnWidth + x) * 4,
      )
    }
  return data
}

export function direct(air: AirProfile, h: number, mu: number, distance = Infinity): Bands {
  const [m, a, o, lit] = pathColumns(air.radius, h, mu, distance, 128, air.aerosolHeight)
  return bands(
    (i) => lit * Math.exp(-m * air.molecularRGB[i] - a * air.aerosolRGB[i] - o * air.ozoneRGB[i]),
  )
}

/** Slow single-scattering probe. Unit incident irradiance. Directions use
 * local elevation sines and relative azimuth in radians. No display mapping.
 * Integrate only in front of a finite emitter. */
export function probe(
  air: AirProfile,
  up: number,
  sunUp: number,
  az: number,
  distance = Infinity,
  steps = 128,
): PathLight {
  if (!(
    up >= 0 &&
    up <= 1 &&
    Math.abs(sunUp) <= 1 &&
    Number.isFinite(az) &&
    distance >= 0 &&
    Number.isInteger(steps) &&
    steps > 0
  ))
    throw RangeError('Invalid probe')
  const r = air.radius,
    b = r * up
  const length = Math.min(distance, Math.sqrt(b * b + ceilingKm * (2 * r + ceilingKm)) - b)
  const c = up * sunUp + Math.sqrt((1 - up * up) * (1 - sunUp * sunUp)) * Math.cos(az)
  const g = air.directionality
  const rayleigh = (0.75 * (1 + c * c)) / (4 * Math.PI)
  const mie = (1 - g * g) / (4 * Math.PI * (1 + g * g - 2 * g * c) ** 1.5)
  let added: Bands = [0, 0, 0],
    last = 0
  for (let n = 1; n <= steps; n++) {
    const end = length * (n / steps) ** 2,
      t = 0.5 * (last + end)
    const h = Math.sqrt(r * r + t * (2 * b + t)) - r
    const source = direct(air, h, (r * sunUp + t * c) / (r + h))
    const eye = direct(air, 0, up, t)
    added = bands(
      (i) =>
        added[i] +
        (end - last) *
          source[i] *
          eye[i] *
          (air.molecularRGB[i] * Math.exp(-h / 8) * rayleigh +
            air.aerosolRGB[i] * Math.exp(-h / air.aerosolHeight) * air.albedo * mie),
    )
    last = end
  }
  return { added, transmission: direct(air, 0, up, distance) }
}

export function groundLight(air: AirProfile, sunUp: number, samples = 8) {
  let diffuse: Bands = [0, 0, 0]
  for (let i = 0; i < samples; i++)
    for (let j = 0; j < samples * 2; j++) {
      const up = (i + 0.5) / samples
      const view = probe(air, up, sunUp, (Math.PI * (j + 0.5)) / samples, Infinity, 48)
      diffuse = bands((b) => diffuse[b] + (view.added[b] * up * Math.PI) / (samples * samples))
    }
  const beam = direct(air, 0, sunUp)
  return { diffuse, direct: bands((i) => Math.max(sunUp, 0) * beam[i]) }
}
