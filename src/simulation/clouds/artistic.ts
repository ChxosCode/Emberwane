// Phase A's B field, also used as the starting point for Evolved.
// Keep these equations paired with artisticBank in renderer/clouds/field.glsl.
import { fract, map, smooth, volume, type UVW } from './texture.ts'
import type { ShapeFrame } from './formation.ts'
import type { DeckFrame } from './field.ts'

// The archived B shader sampled ordinary 8-bit textures. The shared scientific
// field represents the same bytes in exact units of 1/256 instead of 1/255.
const gain = 256 / 255

export function artisticFrame(
  seed: number,
  x: number,
  z: number,
  evolution: number,
  shape: ShapeFrame,
  evolved: boolean,
) {
  // Match the legacy salt and 0.012 turns per second before adapting them
  // to the shared clock (0.01) and its anchored wind displacements.
  let n = Math.imul(seed + 113, 0x9e3779b1)
  n = Math.imul(n ^ (n >>> 16), 0x85ebca6b)
  n ^= n >>> 13
  const a = (n & 65535) / 65536,
    b = (n >>> 16) / 65536
  const u = x / 12 + a,
    v = z / 12 + b,
    e = 1.2 * evolution
  // Wrap AFTER the octave multipliers. Multiplying a wrapped vector by
  // a noninteger frequency would cause a seam as the wind blows.
  const body = (f: number, motion: number): UVW => [
    fract(f * (x * 0.47 + a) + motion * e),
    fract(f * (z * 0.47 + b) + motion * e),
    fract(e * (f * 0.018 + motion)),
  ]
  const offsets: UVW[] = [
    [fract(u * 0.43 + 0.157), fract(v * 0.43 + 0.079), 0],
    [fract(u), fract(v), 0],
    [fract(2.7 * u + 0.003 * e), fract(2.7 * v - 0.007 * e), 0],
    body(1, 0),
    body(3.81, 0.06),
  ]
  const lean = evolved ? 0.5 : 0
  return {
    offsets,
    shape: {
      ...shape,
      model: evolved ? 5 : 4,
      leanX: shape.leanX * lean,
      leanZ: shape.leanZ * lean,
      body: body(12.5, -0.03),
    },
  }
}

export function artisticFootprint(frame: DeckFrame, east: number, south: number) {
  const { offsets: o, layer } = frame
  const x = east / layer.scale,
    z = south / layer.scale
  const u = x * (0.43 / 12) + o[0]![0],
    v = z * (0.43 / 12) + o[0]![1]
  const dx = map(u, v, 0) * gain - 0.5,
    dz = map(u, v, 1) * gain - 0.5
  const q = x / 12 + 0.024 * dx + o[1]![0],
    r = z / 12 + 0.024 * dz + o[1]![1]
  const broad = map(q, r, 0) * gain
  const fine = map(x * 0.225 + 0.0648 * dx + o[2]![0], z * 0.225 + 0.0648 * dz + o[2]![1], 2) * gain
  const rank = broad + 0.115 * (fine - 0.5) + 0.055 * (map(q, r, 3) * gain - 0.5)
  const amount = 0.01 * layer.coverage
  const mask = smooth(1 - amount - 0.1364, 1 - amount + 0.31, rank)
  const front = layer.front ? 1 - smooth(-3, 3, east - frame.front + 4 * dx) : 1
  const cover =
    (mask + (1 - mask) * smooth(0.88, 1, amount)) *
    (0.64 + 0.36 * map(q, r, 2) * gain) *
    smooth(0, 0.1, amount) *
    front
  return { x, z, broad, fine, mask: cover }
}

export function artisticBank(
  shape: ShapeFrame,
  offsets: UVW[],
  p: ReturnType<typeof artisticFootprint>,
  h: number,
) {
  const { x, z, mask } = p
  if (mask <= 0.001) return 0
  const billow = (shift: UVW, f: number) => {
    return volume(x * f + shift[0], z * f + shift[1], h * 0.56 * f + shift[2]) * gain - 0.5
  }
  const body = billow(offsets[3]!, 0.47),
    tuft = billow(offsets[4]!, 0.47 * 3.81)
  if (shape.model === 4) {
    const mass = body + 0.52 * tuft
    const bottom = 0.2 * mass
    const cap = 0.25 + 0.86 * mask + 0.27 * mass
    const column = mask * smooth(bottom, bottom + 0.12, h) * (1 - smooth(cap - 0.29, cap, h))
    const erosion = (mass - 0.06) * 0.96 + (billow(shape.body, 0.47 * 12.5) - 0.03) * 0.27
    return Math.max(0, column + erosion * Math.min(1, column * 2.15)) * 1.46
  }

  // Keep broad contiguous masses. Low frequencies carry the weight of
  // the underside, with smaller folds near its soft condensation boundary.
  const c = shape.cfg
  const undulation = p.fine - 0.5
  const base = Math.max(0, 0.085 - 0.2 * body - 0.077 * tuft + 0.065 * undulation)
  const age = smooth(0.06, 0.9, 1 - Math.abs(2 * fract(shape.age + p.broad) - 1)) - 0.5
  const cap =
    0.21 +
    (0.7 + 0.39 * c.development) * mask +
    (0.29 + 0.23 * c.variation) * body +
    0.13 * tuft +
    0.13 * c.lifecycle * age
  const profile =
    smooth(base, base + 0.115, h) * (1 - smooth(cap - 0.23, cap, h)) * (1 - smooth(0.91, 1, h))
  if (profile === 0) return 0
  const column = mask * profile
  const margin = 1 - smooth(0.14, 0.58, column)
  const lace = margin > 0 ? margin * (billow(shape.body, 0.47 * 12.5) - 0.055) : 0
  const detail = 0.77 * body + 0.35 * tuft + c.erosion * (0.39 * lace + 0.13 * undulation - 0.091)
  return Math.max(0, column + detail * Math.min(1, column * 2.4)) * 1.54
}
