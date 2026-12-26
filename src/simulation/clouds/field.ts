import { fract, salt, map, mix, smooth, volume, type UVW } from './texture.ts'
import { formation, bankDensity, placedDensity, type ShapeFrame } from './formation.ts'
import { artisticBank, artisticFootprint, artisticFrame } from './artistic.ts'
export { fieldBytes } from './texture.ts'
import {
  active,
  altitude,
  displacement,
  movement,
  seconds,
  shell,
  validRay,
  families,
  type Ray,
  type Deck,
  type Layer,
  type Point,
  type Weather,
} from './weather.ts'

export interface RegionSample {
  ray: Ray
  shift: Point
  radius: number
  strength: number
  softness: number
  clearing: boolean
  seed: number
}
export interface DeckFrame {
  layer: Layer
  family: number
  enabled: boolean
  offsets: UVW[]
  regions: RegionSample[]
  radius: number
  front: number
  shape: ShapeFrame | undefined
}

// World positions are local. Wrap each octave's displacement in double
// precision before sending it to a shader even after long forward seeks.
export function deckFrame(w: Weather, d: Deck, utcMs: number): DeckFrame {
  const l = w[d],
    high = d === 'high',
    family = families.indexOf(l.family)
  const m = movement(l, seconds(w, utcMs))
  const east = -m.offset.x / l.scale,
    south = -m.offset.z / l.scale
  const x = family === 3 ? 0.68 * (0.8 * east - 0.6 * south) : east
  const z = family === 3 ? 1.65 * (0.6 * east + 0.8 * south) : south
  const e = m.evolution
  const offset = (index: number, f: number, dx = 0, dy = 0, dz = 0): UVW => {
    const key = (high ? 0x79b34f : 0x55980d) + index * 3
    return [
      fract(x * f + salt(w.seed, key) + e * dx),
      fract(z * f + salt(w.seed, key + 1) + e * dy),
      fract(salt(w.seed, key + 2) + e * dz),
    ]
  }
  const regions = w.regions
    .filter((r) => r.deck === d)
    .map((r) => ({
      ray: r.ray,
      seed: r.shapeSeed ?? r.id,
      shift: displacement(r, m),
      radius: r.radius,
      softness: r.softness,
      strength: r.strength,
      clearing: r.kind === 'clearing',
    }))
  const frame = {
    layer: l,
    family,
    regions,
    radius: w.radius,
    enabled: active(w, d),
    front: l.front ? m.offset.x - 3 : 0,
  }
  const shape = w.morphology && formation(w.morphology, d, w.seed, x, z, e)
  if (!high && w.artistic) {
    if (!shape || family >= 3) throw RangeError('Artistic clouds need low morphology')
    return { ...frame, ...artisticFrame(w.seed, x, z, e, shape, w.artistic === 'evolved') }
  }
  return {
    ...frame,
    shape,
    offsets: [
      offset(0, 0.019, 0.001, -0.001),
      offset(1, 0.074),
      offset(2, 0.221, 0.009, -0.006),
      offset(3, 0.19, 0, 0, 0.035),
      offset(4, 0.79, 0.021, -0.026, 0.083),
    ],
  }
}
export function cloudFrame(w: Weather, utcMs: number) {
  if (!Number.isFinite(utcMs) || w.revision !== 1)
    throw RangeError('Invalid weather time or revision')
  return { low: deckFrame(w, 'low', utcMs), high: deckFrame(w, 'high', utcMs) }
}
export type CloudFrame = ReturnType<typeof cloudFrame>

// Mirrors field.glsl. All distances are kilometres. h is fractional height
// through the layer. The high sheet has effective uniform vertical density.
export function densityAt(frame: DeckFrame, east: number, south: number, h: number) {
  if (!frame.enabled || h < 0 || h > 1) return 0
  const { layer: l, offsets: o, family: f } = frame
  let addition = 0,
    opening = 1
  for (const region of frame.regions) {
    // A gap cuts the whole sightline. A placed formation grows vertically
    // about the midpoint, with billows in its own local coordinates.
    const distance = shell(
      frame.radius,
      l.base + l.thickness * (region.clearing ? h : 0.5),
      region.ray.y,
    )
    const x = (east - region.shift.x - distance * region.ray.x) / region.radius
    const z = (south - region.shift.z - distance * region.ray.z) / region.radius
    let radial = Math.sqrt(x * x + z * z)
    if (radial > 1.5) continue
    if (!region.clearing && frame.shape) {
      // An extreme shear with a hard edge can push one lobe beyond
      // the fast rejection radius. Fade the last fringe before it.
      const fade = 1 - smooth(1.35, 1.5, radial)
      addition = Math.max(
        addition,
        fade *
          region.strength *
          placedDensity(frame.shape, f, region.seed, x, z, h, region.softness),
      )
      continue
    }
    if (!region.clearing) {
      const mass = volume(0.27 * x + 0.14, 0.27 * z + 0.65, h * 0.42 + 0.36) - 0.5
      const tufts = volume(0.81 * x + 0.15, 0.81 * z + 0.31, h * 0.73) - 0.5
      radial += 0.38 * (h - 0.32) ** 2 - 0.42 * mass - 0.18 * tufts
      radial = Math.max(radial, 0.8 * h - 0.24 - 0.47 * mass)
    }
    const strength = region.strength * (1 - smooth(1 - region.softness, 1, radial))
    if (region.clearing) opening *= 1 - strength
    else addition = Math.max(addition, strength)
  }
  if (opening <= 0 || (!addition && !l.coverage)) return 0
  if (frame.shape) {
    if (!l.coverage) return opening * addition
    const { leanX, leanZ } = frame.shape
    const level = f >= 3 ? 0 : h - 0.14
    const footprint = generatedFootprint(
      frame,
      east + level * leanX * l.scale,
      south + level * leanZ * l.scale,
    )
    if (frame.shape.model >= 4)
      return opening * Math.max(addition, artisticBank(frame.shape, o, footprint, h))
    // The common footprint is a regional target. Let high ice trail into
    // its margins rather than stamping the silhouette of the mask.
    if (f === 3) {
      const amount = l.coverage * 0.01
      const margin = smooth(0.66 - amount, 1.34 - amount, footprint.broad) * smooth(0, 0.08, amount)
      footprint.mask = mix(footprint.mask, margin, frame.shape.model === 3 ? 0.96 : 0.6)
    }
    return (
      opening *
      Math.max(addition, footprint.mask > 0 ? bankDensity(frame.shape, f, footprint, h) : 0)
    )
  }
  const { x, z, broad, fine, mask } = generatedFootprint(frame, east, south)
  const high = f >= 3
  const cover = Math.max(mask, addition)
  if (cover <= 0) return 0
  if (high)
    return (
      opening *
      cover *
      (f === 3 ? 0.19 + 0.8 * fine + 0.21 * broad : 0.68 + 0.22 * broad + 0.15 * fine)
    )
  const d = o[3]!,
    g = o[4]!
  const mass = volume(x * 0.19 + d[0], z * 0.19 + d[1], h * 0.235 + d[2]) - 0.5
  const detail = volume(x * 0.79 + g[0], z * 0.79 + g[1], h * 0.68 + g[2]) - 0.5
  const lobes = mass + 0.39 * detail
  const rough = f === 2 ? 0.18 : f === 1 ? 0.68 : 1
  const bottom = 0.055 + rough * lobes * 0.093
  const top =
    (f === 2 ? 0.94 : f === 1 ? 0.65 + 0.26 * cover : 0.32 + 0.56 * cover) +
    rough * (0.46 * lobes + 0.21 * (broad - 0.5))
  const profile = smooth(bottom, bottom + 0.098, h) * (1 - smooth(top - 0.245, Math.min(1, top), h))
  const shape = cover * profile
  return (
    opening *
    Math.max(0, shape + rough * (lobes * 0.98 + 0.32 * (fine - 0.5)) * Math.min(1, shape * 2.2)) *
    1.48
  )
}

export function interval(frame: DeckFrame, up: number, distance = Infinity) {
  const l = frame.layer
  const start = shell(frame.radius, l.base, up)
  const end = Math.min(distance, shell(frame.radius, l.base + l.thickness, up))
  return { start, end, mid: (start + end) * 0.5 }
}
export function opticalDepth(
  frame: DeckFrame,
  ray: Ray,
  distance = Infinity,
  steps = 64,
  sample = densityAt,
) {
  if (!frame.enabled) return 0
  const { start, end } = interval(frame, ray.y, distance)
  if (start >= end) return 0
  const l = frame.layer
  const n = frame.family >= 3 ? 1 : steps
  const ds = (end - start) / n
  let sum = 0
  for (let i = 0; i < n; i++) {
    const t = start + (i + 0.5) * ds
    const h = (altitude(frame.radius, ray.y, t) - l.base) / l.thickness
    sum += sample(frame, t * ray.x, t * ray.z, h)
  }
  return (sum * ds * l.depth) / l.thickness
}

export function cloudTransmission(frame: CloudFrame, ray: Ray, distance = Infinity, steps = 64) {
  if (!validRay(ray) || !(distance >= 0) || !Number.isInteger(steps) || steps <= 0)
    throw RangeError('Invalid cloud sightline')
  return Math.exp(
    -opticalDepth(frame.low, ray, distance, steps) - opticalDepth(frame.high, ray, distance, steps),
  )
}

// The average of this soft mask over horizontal area is the target of
// the coverage control. Optical depth, local regions and perspective enter later.
export function generatedFootprint(frame: DeckFrame, east: number, south: number) {
  if (frame.shape && frame.shape.model >= 4) return artisticFootprint(frame, east, south)
  const { layer: l, offsets: o, family: f } = frame
  let x = east / l.scale,
    z = south / l.scale
  if (f === 3) {
    const saved = x
    x = 0.68 * (0.8 * x - 0.6 * z)
    z = 1.65 * (0.6 * saved + 0.8 * z)
  }
  const a = o[0]!,
    b = o[1]!,
    c = o[2]!
  const u = x * 0.019 + a[0],
    v = z * 0.019 + a[1]
  const dx = map(u, v, 0) - 0.5,
    dz = map(u, v, 1) - 0.5
  const q = x * 0.074 + b[0] + dx * 0.029,
    r = z * 0.074 + b[1] + dz * 0.029
  const high = f >= 3
  const broad = map(q, r, high ? 1 : 0)
  const fine = map(x * 0.221 + c[0] + dx * 0.062, z * 0.221 + c[1] + dz * 0.062, 2)
  const amount = l.coverage * 0.01
  const edge = f === 2 || f === 4 ? 0.21 : f === 1 ? 0.135 : 0.105
  const rank = broad + 0.093 * (fine - 0.5)
  let cover =
    mix(smooth(1 - amount - edge, 1 - amount + edge, rank), 1, smooth(0.9, 1, amount)) *
    smooth(0, 0.08, amount)
  if (l.front) cover *= 1 - smooth(-3, 3, east - frame.front + 4 * dx)
  return { x, z, broad, fine, mask: cover }
}
