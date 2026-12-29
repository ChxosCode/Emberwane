import { DEG } from '../../../src/astronomy/frames'
import { MS_PER_DAY } from '../../../src/astronomy/time'
import { emitDust, projection, type Grain } from './dustDynamics'
import {
  dustFrameBytes,
  dustSize as size,
  historyDays,
  type DustRequest,
  type DustFrame,
} from './dustProtocol'

const radius = size * 0.48
const center = (size - 1) * 0.5
const pixels = size * size
type Point = { x: number; y: number; r: number }

// Equidistant sky projection with square-root radial sampling. Both signed
// axes get equal support. Origin is exactly between the central four texels.
export function coordinates(p: Point, coverage: number) {
  const k = radius / Math.sqrt(Math.max(p.r, 1e-14) * coverage)
  return { x: center + p.x * k, y: center + p.y * k }
}
export function texelArea(x: number, y: number, coverage: number) {
  const k = coverage / (radius * radius)
  const r = ((x - center) ** 2 + (y - center) ** 2) * k
  return (2 * k * Math.sin(DEG * r)) / DEG
}

// Deposit a flux and its first age moment using the same normalized footprint.
// The projected ejection dispersion has a minimum reconstruction bandwidth.
function splatter(
  light: Float32Array,
  age: Float32Array,
  primary: Float32Array,
  fragments: Float32Array,
) {
  const kernel = new Float64Array(128)
  return (x: number, y: number, width: number, grain: Grain, weight: number) => {
    const { flux: value, ageDays: days } = grain
    const layer = grain.daughter ? fragments : primary
    const sigma = Math.max(1.06, Math.min(19, width))
    const half = Math.ceil(3.1 * sigma)
    const x0 = Math.round(x) - half,
      y0 = Math.round(y) - half
    const factor = -0.5 / (sigma * sigma)
    const peak = value / (2 * Math.PI * sigma * sigma)
    for (let i = 0; i <= 2 * half; i++) kernel[i] = Math.exp(factor * (x0 + i - x) ** 2)
    for (let row = Math.max(0, y0); row <= Math.min(size - 1, y0 + 2 * half); row++) {
      const v = peak * Math.exp(factor * (row - y) ** 2)
      for (
        let i = Math.max(0, -x0), k = row * size + x0;
        i <= Math.min(2 * half, size - 1 - x0);
        i++
      ) {
        const w = v * kernel[i]!
        light[k + i] = light[k + i]! + w
        age[k + i] = age[k + i]! + days * w
        layer[k + i] = layer[k + i]! + weight * w
      }
    }
  }
}

// Release age and line guides are mutually exclusive. Prepare just the
// requested family in a private copy of G on texture upload. The cached
// light, age and two candidate channels remain intact across comparisons.
export function withGuide(map: DustFrame, guide: 'synchrones' | 'syndynes') {
  const frame = projection(map)
  const coverage = map.coverageDeg
  const data = map.data.slice()
  for (let i = 1; i < data.length; i += 4) data[i] = 0
  // Zero ejection speed reference curves. They never feed the light integral.
  function trace(point: (t: number) => Point) {
    let a = coordinates(point(0), coverage)
    for (let n = 1; n <= 128; n++) {
      const b = coordinates(point(n / 128), coverage)
      const steps = Math.max(1, Math.ceil(Math.hypot(a.x - b.x, a.y - b.y) * 2))
      for (let j = 0; j < steps; j++) {
        const u = a.x + ((b.x - a.x) * j) / steps,
          v = a.y + ((b.y - a.y) * j) / steps
        if (u < 2 || v < 2 || u >= size - 2 || v >= size - 2) continue
        for (let y = Math.floor(v) - 1; y <= Math.floor(v) + 2; y++) {
          for (let x = Math.floor(u) - 1; x <= Math.floor(u) + 2; x++) {
            const index = (x + y * size) * 4 + 1
            const value = 255 * Math.max(0, 1 - 0.44 * ((x - u) ** 2 + (y - v) ** 2))
            if (value > data[index]!) data[index] = value
          }
        }
      }
      a = b
    }
  }
  if (guide === 'synchrones') {
    for (const age of [1, 3, 7, 14, 28, 56]) trace((t) => frame.guide(age, 2.35 * t * t))
  } else {
    for (const beta of [0.1, 0.42, 0.7, 1, 1.3, 1.63])
      trace((t) => frame.guide(historyDays[frame.id] * t * t, beta))
  }
  return data
}

// Display weights only. The ridge follows the changing curves of the
// modeled releases as the orbital geometry evolves.
export function characterWeight(
  id: DustRequest['id'],
  { beta, ageDays, daughter }: Pick<Grain, 'beta' | 'ageDays' | 'daughter'>,
) {
  const band = (center: number, width: number) => Math.exp(-0.5 * ((beta - center) / width) ** 2)
  if (id === 'mcnaught') {
    if (daughter) return 1.24
    return 0.58 + 5.2 * band(1.31, 0.155) + 0.67 * band(0.72, 0.22)
  }
  if (id === 'hale-bopp') {
    const inner = Math.exp(-0.5 * (ageDays / 53) ** 2)
    return 0.16 + inner * (0.46 + 2.32 * band(0.88, 0.24))
  }
  // Keep both NEOWISE populations, letting older faint material dissolve.
  return (0.68 + 0.32 * band(0.45, 0.28)) * Math.exp(-0.5 * (ageDays / 14) ** 2)
}

function encode(radiance: number) {
  return Math.min(255, Math.round(Math.log2(1 + 8192 * radiance) * 9))
}

export function reconstructDust(request: DustRequest): DustFrame {
  const frame = projection(request)
  const { id } = request
  // Spend the resolution on the inner fan at maximum. The old material
  // extends much farther in projection several weeks after perihelion.
  const days = (request.utcMs - frame.apparition.perihelionUtcMs) / MS_PER_DAY
  const coverageDeg =
    id === 'mcnaught'
      ? 72 + 54 * Math.min(1, Math.max(0, (days - 7) / 12))
      : id === 'neowise'
        ? 54 + 60 * Math.min(1, Math.max(0, (days - 12) / 14))
        : 56
  const light = new Float32Array(pixels)
  const ages = new Float32Array(pixels)
  const primary = new Float32Array(pixels)
  const fragments = new Float32Array(pixels)
  const deposit = splatter(light, ages, primary, fragments)
  let particles = 0,
    total = 0,
    clipped = 0
  emitDust(frame, (g) => {
    particles++
    total += g.flux
    if (g.r >= coverageDeg) {
      clipped += g.flux
      return
    }
    const { x, y } = coordinates(g, coverageDeg)
    const scale = radius / Math.sqrt(coverageDeg * Math.max(0.001, g.r))
    deposit(x, y, 0.74 * g.widthDeg * scale, g, characterWeight(id, g))
  })
  const data = new Uint8Array(dustFrameBytes)
  for (let i = 0; i < pixels; i++) {
    const signal = light[i]!
    if (!signal) continue
    if (((i % size) - center) ** 2 + (Math.floor(i / size) - center) ** 2 >= radius * radius)
      continue
    const area = texelArea(i % size, Math.floor(i / size), coverageDeg)
    // Fixed log encoding (no frame normalization), decoded before interpolation.
    data[4 * i] = encode(signal / area)
    data[4 * i + 1] = Math.round((255 * ages[i]!) / (signal * historyDays[id]))
    data[4 * i + 2] = encode(primary[i]! / area)
    data[4 * i + 3] = encode(fragments[i]! / area)
  }
  return {
    ...request,
    data,
    particles,
    clippedFraction: total > 0 ? clipped / total : 0,
    coverageDeg,
  }
}
