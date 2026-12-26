// Experimental shape laws mirrored in renderer/clouds/field.glsl. The
// regional weather and optics are shared with the Phase C control.
import { fract, map, mix, salt, smooth, volume, fieldBytes, type UVW } from './texture.ts'
import { mapSize } from './noise.ts'
import type { Morphology } from './morphology.ts'
import type { Deck } from './weather.ts'

type Pair = [number, number]
export function formation(
  m: Morphology,
  deck: Deck,
  seed: number,
  x: number,
  z: number,
  e: number,
) {
  const cfg = m[deck]
  const low = deck === 'low'
  const cellScale = 3.9 - 2.2 * cfg.billow
  const fineScale = 1.24 - 0.69 * cfg.billow
  const iceScale = 0.178 - 0.152 * cfg.length
  const bend = 0.32 + 0.23 * Math.sin(0.21 * e)
  // The shear axis is structural. A wind edit translates the current
  // formation, and never rotates the field or resets its evolution clock.
  const axis = 2 * Math.PI * salt(seed, 195)
  const lean = cfg.shear * bend
  const origin = (i: number, dx: number, dz: number, dy = 0): UVW => [
    fract(x * dx + salt(seed, i)),
    fract(z * dz + salt(seed, i + 1)),
    fract(salt(seed, i + 2) + dy * e),
  ]
  const cells: Pair = [
    32 * fract((x * cellScale) / 32 + salt(seed, 820)),
    32 * fract((z * cellScale) / 32 + salt(seed, 821)),
  ]
  return {
    cfg,
    model: m.generator === 'sculpted' ? 1 : m.generator === 'cellular' ? 2 : 3,
    leanX: lean * Math.cos(axis),
    leanZ: lean * Math.sin(axis),
    cells,
    cellScale,
    fineScale,
    iceScale,
    rollX: fract(0.04 * (x * 1.08 + z * 0.54) + salt(seed, 371)),
    rollZ: fract(0.235 * (z - 0.5 * x) + salt(seed, 372)),
    // A primary crown changes slowly. Its smaller lobes change faster.
    age: fract(e * 0.086),
    youth: fract(e * 0.157),
    body: low ? origin(200, 0.325, 0.325, -0.011) : origin(210, iceScale, 0.36),
    detail: low ? origin(300, fineScale, fineScale, -0.039) : origin(310, 0.039, 0.011),
  }
}
export type ShapeFrame = ReturnType<typeof formation>

// Smooth age envelopes overlap across neighboring cells. The discontinuity
// of fract lies in the flat interval between two episodes of growth.
function pulse(t: number) {
  return smooth(0.06, 0.9, 1 - Math.abs(2 * fract(t) - 1))
}
function crown(x: number, z: number, s: ShapeFrame) {
  const i = Math.floor(x),
    j = Math.floor(z),
    bytes = fieldBytes().map
  let height = 0
  // Only the four corners of this moving lattice can contribute. Even a
  // secondary crown fades before its parent leaves the neighborhood.
  for (let a = 0; a < 4; a++) {
    const u = i + (a & 1),
      v = j + (a >> 1)
    const index =
      4 * ((((v * 47 - u * 13) & 31) * 15 + 2) * mapSize + ((u * 7 + v * 16) & 31) * 15 + 3)
    const dx = bytes[index]! / 256 - 0.5,
      dz = bytes[index + 1]! / 256 - 0.5
    const id = bytes[index + 2]! / 256,
      mass = bytes[index + 3]! / 256
    const rx = x - u - dx * 0.36,
      rz = z - v - dz * 0.36
    const life = mix(1, pulse(s.age + id), s.cfg.lifecycle)
    const radius = 0.47 + 0.18 * s.cfg.clustering + 0.11 * mass
    const size = radius * (0.84 + 0.16 * life)
    const main = Math.max(0, 1 - (rx * rx + rz * rz) / (size * size))
    const tx = rx + 0.64 * dz,
      tz = rz - 0.64 * dx
    const bud = Math.max(0, 1 - 8 * (tx * tx + tz * tz))
    const growth = life * (1 + s.cfg.variation * (mass - 0.5) * 0.95)
    const branch = 0.51 + 0.37 * pulse(s.youth + mass)
    height = Math.max(
      height,
      growth * Math.max(main * (1.75 - 0.75 * main), branch * bud * (1.7 - 0.7 * bud)),
    )
  }
  return height
}

function ice(
  s: ShapeFrame,
  f: number,
  u: number,
  v: number,
  bendU: number,
  bendV: number,
  fine: number,
) {
  const c = s.cfg,
    veil = f === 4
  const curve = map(bendU, bendV, 3) - 0.5
  // Each bundle has a different bend and a separate taper. Small
  // variations dominate at natural settings. Reserve deep bows for the
  // high end of curvature. Integer harmonics keep the texture periodic.
  const bundle = map(2 * bendU, 5 * bendV, 0) - 0.5
  const local = Math.sin(
    2 * Math.PI * (5 * bendU + 7 * bendV + s.age + 0.38 * c.variation * bundle),
  )
  const sweep =
    (0.018 + 0.049 * c.curvature + 0.036 * c.shear) * curve +
    (0.005 + 0.081 * c.curvature * c.curvature + 0.02 * c.shear) *
      local *
      (0.67 + 1.2 * c.variation * bundle)
  const wave = (0.15 + 0.85 * c.variation) * c.lifecycle * (pulse(s.age + fine) - 0.5)
  const a = v + sweep + wave * 0.006
  const trail = map(u, a, 0)
  const strand = map(u + 0.135, a * 2 + trail * 0.009, 1)
  const hook = s.model === 3 ? c.curvature * (sweep * 0.48 + 0.013 * (strand - 0.5)) : 0
  const fibre = map(u, 2 * (v + sweep + hook) + wave * 0.012, 2)
  const shape = smooth(
    0.18,
    0.85,
    0.49 * trail + 0.26 * strand + 0.16 * fibre + 0.09 * fine + 0.22 * c.variation * bundle,
  )
  const contrast = (0.64 + 0.72 * c.definition) * (0.92 + 0.16 * c.variation)
  const lace = mix(0.7, 1.65 * shape + 0.33 * (fibre - 0.5) - 0.025, contrast)
  return veil
    ? 0.64 + 0.25 * lace + 0.14 * fine + (s.model === 3 ? 0.12 * curve : 0)
    : Math.max(0, lace + 0.18 * wave)
}

export function bankDensity(
  s: ShapeFrame,
  f: number,
  p: { x: number; z: number; mask: number; broad: number; fine: number },
  h: number,
) {
  const c = s.cfg,
    { x, z, mask, broad, fine } = p
  const b = s.body,
    d = s.detail
  if (f >= 3) {
    const u = x * s.iceScale + b[0],
      v = z * 0.36 + b[1]
    const plumes = ice(s, f, u, v, x * 0.039 + d[0], z * 0.011 + d[1], fine)
    return f === 3 ? mask * Math.max(0, plumes - 0.61 * (1 - mask)) : mask * plumes
  }
  const body = volume(x * 0.325 + b[0], z * 0.325 + b[1], h * 0.295 + b[2]) - 0.5
  const small = volume(x * s.fineScale + d[0], z * s.fineScale + d[1], h * 0.79 + d[2]) - 0.5
  const edge = 0.58 * small + 0.42 * (fine - 0.5)
  const cycle = pulse(s.age + broad) - 0.5
  const variation = (0.2 + 0.8 * c.variation) * (body + 0.25 * cycle * c.lifecycle)
  const rough = f === 2 ? 0.15 : f === 1 ? 0.65 : 1
  const base = 0.062 + rough * (0.04 * body + 0.025 * small)
  const floor = smooth(base, base + 0.078, h)
  const erosion = c.erosion * rough * (0.23 * edge - 0.046)
  const knead = (0.22 + 0.52 * c.clustering) * variation + 0.055 * edge
  const taper = smooth(0.01, 1, mask + erosion)
  let top
  if (f === 0 && s.model > 1) {
    const cells = crown(x * s.cellScale + s.cells[0], z * s.cellScale + s.cells[1], s)
    top =
      0.115 +
      taper * (0.225 + (0.26 + 0.54 * c.development) * cells + 0.12 * c.development + knead * 0.52)
  } else if (f === 1 && s.model === 3) {
    const rolls = map(0.04 * (x * 1.08 + z * 0.54) + s.rollX, 0.235 * (z - 0.5 * x) + s.rollZ, 0)
    top = 0.19 + taper * (0.25 + 0.27 * c.development + 0.27 * rolls + knead * 0.52)
  } else if (f === 2) {
    top = 0.34 + taper * (0.35 + 0.32 * c.development + knead * (s.model === 3 ? 0.19 : 0.36))
  } else {
    top = 0.118 + taper * ((f === 0 ? 0.38 : 0.41) + 0.43 * c.development + rough * knead)
  }
  const ceiling =
    1 - smooth(Math.max(0.018, top - 0.17 + erosion), Math.max(0.025, top + erosion), h)
  const end = 1 - smooth(0.91, 1, h)
  const profile = floor * ceiling * end
  // Normalize the shorter, tapered column. Keep the prescribed depth
  // comparable across models at their default shape settings.
  const column = f === 0 ? (s.model > 1 ? 2.34 : 2.16) : f === 1 ? 1.94 : 1.56
  const mass = (column + rough * (0.86 * variation + 0.36 * edge)) * mask
  return profile * Math.max(0, mass + erosion)
}

export function localShape(seed: number): UVW {
  return [salt(seed, 401), salt(seed, 402), salt(seed, 403)]
}
export function placedDensity(
  s: ShapeFrame,
  f: number,
  seed: number,
  x: number,
  z: number,
  h: number,
  soft: number,
) {
  const [a, b, d] = localShape(seed),
    c = s.cfg
  if (f >= 3) {
    const v = z + x * (d - 0.5) * 0.7
    const shape = Math.hypot(x, v * (f === 3 ? 1 + c.length * 1.2 : 1))
    const value = ice(s, f, x * s.iceScale + a, v * 0.28 + b, 0.07 * x + d, 0.035 * z + a, d)
    return (1 - smooth(1 - soft, 1, shape)) * (0.27 + 0.82 * value)
  }
  const tilt = (h - 0.24) * c.shear
  const u = x + tilt * (a - 0.5),
    v = z + tilt * (b - 0.5) + x * (d - 0.5) * 0.83
  const body = volume(0.28 * u + a, 0.28 * v + b, h * 0.31 + d) - 0.5
  const tuft = volume(s.fineScale * u + b, s.fineScale * v + d, h * 0.69 + a) - 0.5
  const t = pulse(s.age + d) - 0.5
  const radial =
    Math.hypot(u * (0.85 + 0.41 * a), v * (0.91 + 0.42 * b)) +
    0.12 * (h - 0.32) * (h - 0.32) -
    0.48 * body -
    0.26 * c.erosion * tuft
  const envelope = 1 - smooth(1 - soft, 1, radial)
  const billows =
    s.model > 1 && f !== 2
      ? crown(u * s.cellScale * 0.56 + 4 * a, v * s.cellScale * 0.56 + 4 * b, s)
      : 0.47 + body
  const height =
    (f === 2 ? 0.62 : 0.27) +
    0.32 * c.development +
    0.17 * body +
    (f === 2 ? 0.025 : 0.13) * c.lifecycle * t +
    (0.36 + 0.34 * c.variation) * billows
  const peak = height * (1 - 0.72 * radial * radial) + 0.13 * c.erosion * tuft
  const base = 0.06 + 0.033 * body
  return (
    1.55 *
    envelope *
    smooth(base, base + 0.088, h) *
    (1 - smooth(peak - 0.13, peak + 0.04, h)) *
    (1 - smooth(0.92, 1, h))
  )
}
