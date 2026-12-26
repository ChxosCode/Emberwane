import type { AirProfile } from '../optics/profile'
import type { Morphology } from './morphology'

// Coordinates follow the sky renderer: east, up, south. Distances above
// the site are in km. Positive headings turn clockwise from north.
export type Point = { x: number; z: number }
export type Ray = Point & { y: number }
export type Deck = 'low' | 'high'
export const families = ['Cumulus', 'Stratocumulus', 'Stratus', 'Cirrus', 'Cirrostratus'] as const
export type Family = (typeof families)[number]
export type Movement = { at: number; offset: Point; evolution: number }
export interface Layer {
  family: Family
  coverage: number // target area in percent
  depth: number // nominal vertical optical depth
  base: number
  thickness: number
  scale: number
  speed: number // metres per second
  heading: number
  evolution: number
  phase: Movement
  front: boolean
}
export type Parameter = Exclude<keyof Layer, 'family' | 'phase' | 'front'>
export const regionLimit = 8
export interface Region {
  id: number
  shapeSeed?: number
  deck: Deck
  kind: 'cloud' | 'clearing'
  ray: Ray
  at: number
  origin: Point
  pin: Point
  radius: number
  strength: number
  softness: number
  drift: boolean
}
export interface Weather {
  revision: 1
  morphology?: Morphology
  /** D.1.5 study only. Uses the low structure and the Phase A billow field. */
  artistic?: 'revived' | 'evolved'
  epochMs: number
  radius: number
  seed: number
  low: Layer
  high: Layer
  regions: readonly Region[]
  nextId: number
}

export const patterns = {
  clear: 'Clear',
  wisps: 'High wisps',
  veil: 'Thin veil',
  fair: 'Fair weather',
  broken: 'Broken clouds',
  banks: 'Rolling banks',
  layered: 'Layered sky',
  front: 'Approaching front',
  overcast: 'Overcast',
  storm: 'Storm clouds',
} as const
export type Pattern = keyof typeof patterns
export function layers(pattern: Pattern) {
  const low: Layer = {
    family: 'Cumulus',
    coverage: 0,
    depth: 6.8,
    base: 1.45,
    thickness: 1.15,
    scale: 3.4,
    speed: 10,
    heading: 74,
    evolution: 1,
    front: false,
    phase: { at: 0, offset: { x: 0, z: 0 }, evolution: 0 },
  }
  const high: Layer = {
    ...low,
    family: 'Cirrus',
    depth: 0.72,
    base: 8,
    thickness: 0.7,
    scale: 5,
    speed: 31,
    heading: 125,
    evolution: 0.65,
  }
  switch (pattern) {
    case 'clear':
      break
    case 'wisps':
      high.coverage = 44
      break
    case 'veil':
      Object.assign(high, { family: 'Cirrostratus', coverage: 89, depth: 0.39, scale: 7 })
      break
    case 'fair':
      low.coverage = 31
      break
    case 'broken':
      low.coverage = 47
      high.coverage = 23
      break
    case 'banks':
      Object.assign(low, {
        family: 'Stratocumulus',
        coverage: 69,
        depth: 5.4,
        scale: 4.6,
        thickness: 0.82,
      })
      break
    case 'layered':
      low.coverage = 41
      Object.assign(high, { coverage: 52, heading: 302, depth: 0.94 })
      break
    case 'front':
      Object.assign(low, {
        front: true,
        family: 'Stratocumulus',
        coverage: 91,
        depth: 12,
        base: 1,
        scale: 4.6,
        speed: 20,
        heading: 90,
        thickness: 1.95,
      })
      high.coverage = 30
      break
    case 'overcast':
      Object.assign(low, {
        family: 'Stratus',
        coverage: 100,
        depth: 13,
        base: 0.85,
        thickness: 0.55,
        scale: 3.2,
        evolution: 0.3,
      })
      break
    case 'storm':
      Object.assign(low, {
        family: 'Cumulus',
        coverage: 83,
        depth: 21,
        base: 0.75,
        thickness: 2.9,
        scale: 5.3,
        speed: 24,
        evolution: 1.45,
      })
      Object.assign(high, { coverage: 75, depth: 1.65, family: 'Cirrostratus' })
      break
  }
  return { low, high }
}

export function weather(
  pattern: Pattern,
  seed: number,
  epochMs: number,
  air: Pick<AirProfile, 'radius'>,
): Weather {
  if (
    !Number.isSafeInteger(seed) ||
    seed < 0 ||
    seed > 999999 ||
    !Number.isFinite(epochMs) ||
    !(air.radius > 0)
  )
    throw RangeError('Invalid cloud field')
  return {
    revision: 1,
    epochMs,
    radius: air.radius,
    seed,
    ...layers(pattern),
    regions: [],
    nextId: 1,
  }
}

// Changing velocity anchors the entire analytic sequence at the edit.
// The phase is relative to the scene epoch, never a frame counter.
export function movement(layer: Layer, at: number): Movement {
  const t = at - layer.phase.at,
    a = (layer.heading * Math.PI) / 180,
    d = t * layer.speed * 0.001
  return {
    at,
    offset: {
      x: layer.phase.offset.x + d * Math.sin(a),
      z: layer.phase.offset.z - d * Math.cos(a),
    },
    evolution: layer.phase.evolution + t * layer.evolution * 0.01,
  }
}
export const seconds = (w: Weather, utcMs: number) => (utcMs - w.epochMs) * 0.001
export function editLayer(
  w: Weather,
  d: Deck,
  patch: Partial<Omit<Layer, 'phase'>>,
  utcMs: number,
): Weather {
  const l = w[d]
  const anchor =
    patch.speed !== undefined || patch.heading !== undefined || patch.evolution !== undefined
  return { ...w, [d]: { ...l, ...patch, phase: anchor ? movement(l, seconds(w, utcMs)) : l.phase } }
}

export function applyPattern(w: Weather, preset: Pattern): Weather {
  const next = layers(preset)
  // A preset has its own velocity and epoch. Rebuild each wind anchor
  // so returning to a preset repeats the originally composed shot.
  return {
    ...w,
    ...next,
    regions: w.regions.map((r) => ({ ...r, origin: movement(next[r.deck], r.at).offset })),
  }
}

// Unlike the archive, change the wind at the current instant. Carry
// evolution through a preset swap even if the new layer is transparent.
export function applyWeatherPreset(
  w: Weather,
  preset: Pattern | Pick<Weather, 'low' | 'high'>,
  utcMs: number,
): Weather {
  const next =
    typeof preset === 'string'
      ? layers(preset)
      : { low: { ...preset.low }, high: { ...preset.high } }
  const at = seconds(w, utcMs)
  for (const deck of ['low', 'high'] as const) next[deck].phase = movement(w[deck], at)
  const regions = w.regions.map((r) => {
    const before = w[r.deck],
      after = next[r.deck]
    const height = before.base + before.thickness / 2
    if (height === after.base + after.thickness / 2) return r
    // Re-aim a drifted center through the new shell. Otherwise the same
    // kilometre offset would jump on screen when the preset changes height.
    const delta = displacement(r, after.phase)
    if (delta.x === 0 && delta.z === 0) return r
    const position = regionPosition(w.radius, height, r.ray, delta)
    if (!position || position.ray.y === 0) return r // Keep the world displacement beyond the horizon.
    return {
      ...r,
      ray: position.ray,
      at,
      origin: after.phase.offset,
      pin: { x: 0, z: 0 },
    }
  })
  return { ...w, ...next, regions }
}

export function placeRegion(
  w: Weather,
  deck: Deck,
  kind: Region['kind'],
  ray: Ray,
  utcMs: number,
  id?: number,
): Weather {
  if (!validRay(ray)) return w
  const at = seconds(w, utcMs),
    origin = movement(w[deck], at).offset
  if (id !== undefined)
    return {
      ...w,
      regions: w.regions.map((r) =>
        r.id === id ? { ...r, ray, at, origin, pin: { x: 0, z: 0 } } : r,
      ),
    }
  if (w.regions.length >= regionLimit) return w
  const region: Region = {
    id: w.nextId,
    shapeSeed: (w.seed ^ Math.imul(w.nextId, 0x9e3779b1)) >>> 0,
    deck,
    kind,
    ray,
    at,
    origin,
    pin: { x: 0, z: 0 },
    radius: deck === 'high' ? 1.7 : 0.8,
    strength: 1,
    softness: 0.35,
    drift: true,
  }
  return { ...w, nextId: w.nextId + 1, regions: [...w.regions, region] }
}
export function validRay(d: Ray) {
  return d.y >= 0 && d.y <= 1 && Math.abs(d.x * d.x + d.y * d.y + d.z * d.z - 1) < 1e-5
}
export function displacement(r: Region, m: Movement): Point {
  return r.drift
    ? { x: r.pin.x + (m.offset.x - r.origin.x), z: r.pin.z + (m.offset.z - r.origin.z) }
    : r.pin
}

/** Project the moving center back onto the layer's midpoint shell. A
 * region beyond the local horizon can reappear after a rewind. */
export function regionPosition(radius: number, height: number, ray: Ray, delta: Point) {
  const t = shell(radius, height, ray.y)
  const x = ray.x * t + delta.x
  const z = ray.z * t + delta.z
  if (delta.x === 0 && delta.z === 0) return { x, z, distance: t, ray }
  const y2 = height * (2 * radius + height) - x * x - z * z
  if (y2 < 0) return null
  const y = y2 / (Math.sqrt(radius * radius + y2) + radius)
  const d = Math.hypot(x, y, z)
  return { x, z, distance: d, ray: { x: x / d, y: y / d, z: z / d } }
}
export function editRegion(
  w: Weather,
  id: number,
  patch: Partial<Pick<Region, 'strength' | 'radius' | 'softness' | 'drift'>>,
  utcMs: number,
): Weather {
  return {
    ...w,
    regions: w.regions.map((r) => {
      if (r.id !== id) return r
      if (patch.drift === undefined || patch.drift === r.drift) return { ...r, ...patch }
      // Retain the current position when pinning or releasing a region.
      const at = seconds(w, utcMs),
        now = movement(w[r.deck], at),
        delta = displacement(r, now)
      return { ...r, ...patch, at, pin: delta, origin: now.offset }
    }),
  }
}
export function active(w: Weather, d: Deck) {
  if (d === 'high' && w.artistic) return false
  return (
    w[d].depth > 0 &&
    (w[d].coverage > 0 ||
      w.regions.some((r) => r.deck === d && r.kind === 'cloud' && r.strength > 0))
  )
}
export function shell(radius: number, h: number, up: number) {
  const s = h * (2 * radius + h),
    b = radius * up
  return s / (Math.sqrt(b * b + s) + b)
}
export function altitude(radius: number, y: number, distance: number) {
  const q = distance * (distance + 2 * radius * y)
  return q / (Math.sqrt(radius * radius + q) + radius)
}
