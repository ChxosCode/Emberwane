// Single low deck. A bright source can illuminate the cloud even when its
// direct path to the observer is blocked. The camera never enters this model.
import { horizontalToEnu, type Horizontal } from '../../astronomy/frames'
import { dot, type Vec3 } from '../../astronomy/vector'
import { cloudFrame, densityAt, interval, opticalDepth, type DeckFrame } from '../clouds/field'
import { altitude, type Weather } from '../clouds/weather'
import type { FlashSource, FlashField } from './types'
import { fieldChannel } from './field'
import { flashPatches } from './flashPatches'

// The cloud term is a bounded single-scatter estimate with a broad
// multiple-scattering lobe. Sample the incoming path (cloud to meteor)
// separately from the viewing leg. Kilometres in local east, north, up.
function incident(deck: DeckFrame, p: Vec3, h0: number, eye: Vec3, source: FlashSource, k: number) {
  const dx = source.enu.x - p.x,
    dy = source.enu.y - p.y,
    dz = source.enu.z - p.z
  const distance = Math.hypot(dx, dy, dz)
  if (!distance || !source.lux100) return 0
  const l = deck.layer
  const x = dx / distance,
    y = dy / distance,
    z = dz / distance
  const r = deck.radius
  const b = p.x * x + p.y * y + (r + p.z) * z
  // Emitters are above the low deck. Reject an Earth crossing, even if
  // the emitter itself is visible from a higher observer.
  if (b < 0 && -b < distance && b * b > h0 * (2 * r + h0)) return 0
  const top = l.base + l.thickness
  const c = (top - h0) * (2 * r + top + h0)
  const travel = Math.min(distance, Math.sqrt(Math.max(0, b * b + c)) - b)
  let sum = 0
  const steps = 4
  for (let j = 0; j < steps; j++) {
    const s = (travel * (j + 0.5)) / steps
    const h = Math.sqrt((r + h0) ** 2 + s * (2 * b + s)) - r
    sum += densityAt(deck, p.x + x * s, -p.y - y * s, (h - l.base) / l.thickness)
  }
  const tau = (sum * l.depth * travel) / (steps * l.thickness)
  // Approximate the clear air above the bank with a single 6 km scale
  // height. Near the horizon cap the slant path; ignition is finite.
  const above = Math.exp(-h0 / 6)
  const loss = Math.exp((-0.4 * Math.LN10 * k * above) / Math.max(0.07, b / (r + h0)))
  const cosine = Math.max(-1, Math.min(1, x * eye.x + y * eye.y + z * eye.z))
  const g = 0.65
  const forward = (1 - g * g) / Math.pow(1 + g * g - 2 * g * cosine, 1.5)
  // Blend a forward lobe with a broad, more slowly attenuated residual.
  // Lux at a finite range times a phase density in sr⁻¹ gives cd/m².
  const phase = (0.72 * forward * Math.exp(-tau) + 0.28 * Math.exp(-0.18 * tau)) / (4 * Math.PI)
  return ((source.lux100 * 10000) / Math.max(9, distance * distance)) * loss * phase
}

interface RayLight {
  r: number
  g: number
  b: number
  luminance: number
}

function opacity(deck: DeckFrame, eye: Vec3, steps: number) {
  const ray = { x: eye.x, y: eye.z, z: -eye.y }
  return -Math.expm1(-opticalDepth(deck, ray, Infinity, steps))
}

function radiance(
  deck: DeckFrame,
  sources: readonly FlashSource[],
  eye: Vec3,
  k: number,
): RayLight {
  const { mid } = interval(deck, eye.z)
  const p = { x: mid * eye.x, y: mid * eye.y, z: mid * eye.z }
  let r = 0,
    g = 0,
    b = 0,
    luminance = 0
  const h = altitude(deck.radius, eye.z, mid)
  const lower = Math.exp((-0.4 * Math.LN10 * k * (1 - Math.exp(-h / 6))) / Math.max(0.04, eye.z))
  // A midpoint estimate of incident light for each line through the
  // layer. Return per-opacity light for the shader, which integrates the
  // actual silhouette at full volume resolution.
  for (const src of sources) {
    const value = incident(deck, p, h, eye, src, k) * lower
    r += value * src.color[0]
    g += value * src.color[1]
    b += value * src.color[2]
    luminance += value
  }
  return { r, g, b, luminance }
}

// A bounded fraction of the regular atmosphere lies in front of the bank.
// The remaining clear-air contribution passes through the viewing column.
const rearAir = 0.8
const airFraction = (opacity: number) => 1 - rearAir * opacity

export function cloudFlashScatter(
  sources: readonly FlashSource[],
  weather: Weather,
  utcMs: number,
  direction: Horizontal,
  extinction: number,
) {
  const deck = cloudFrame(weather, utcMs).low
  if (!deck.enabled || !sources.length || direction.altitudeDeg < 0)
    return { extraCdM2: 0, airPass: 1 }
  const eye = horizontalToEnu(direction)
  const column = opacity(deck, eye, 32)
  const v = radiance(deck, sources, eye, extinction)
  return { extraCdM2: v.luminance * column, airPass: airFraction(column) }
}

const rays = Array.from({ length: 48 }, (_, i) => {
  const z = (i + 0.5) / 48,
    r = Math.sqrt(1 - z * z),
    angle = i * 2.39996323
  return { x: r * Math.sin(angle), y: r * Math.cos(angle), z }
})

export function cloudFlashLux(
  sources: readonly FlashSource[],
  weather: Weather,
  utcMs: number,
  normal: Vec3,
  extinction: number,
) {
  const deck = cloudFrame(weather, utcMs).low
  if (!deck.enabled || !sources.length) return { extraLux: 0, airPass: 1 }
  const patches = flashPatches(deck)
  let lux = 0,
    air = 0,
    total = 0
  for (const ray of rays) {
    const incidence = dot(normal, ray)
    if (incidence <= 0) continue
    const column = opacity(patches?.background ?? deck, ray, 10)
    if (column) lux += incidence * column * radiance(deck, sources, ray, extinction).luminance
    air += incidence * airFraction(column)
    total += incidence
  }
  const weight = (2 * Math.PI) / rays.length
  let extraLux = (lux * 2 * Math.PI) / rays.length
  patches?.integrate((eye, _, opacitySr) => {
    const area = opacitySr * dot(normal, eye)
    if (area <= 0) return
    extraLux += area * radiance(deck, sources, eye, extinction).luminance
    air -= (rearAir * area) / weight
  })
  return { extraLux, airPass: total ? Math.max(airFraction(1), air / total) : 1 }
}

const width = 32,
  height = 17
const directions = Array.from({ length: width * height }, (_, i) => {
  const dir = {
    azimuthDeg: ((i % width) * 360) / width,
    altitudeDeg: 90 * (Math.floor(i / width) / (height - 1)) ** 2,
  }
  return { dir, ray: horizontalToEnu(dir) }
})

// Use the same solid angles as the surface harmonics. Linear deposition
// in sin(elevation) preserves both total flux and horizontal illuminance.
const up = (i: number) => directions[i * width]!.ray.z
const areas = Array.from(
  { length: height },
  (_, i) => (Math.PI / width) * (up(Math.min(i + 1, height - 1)) - up(Math.max(0, i - 1))),
)

function deposit(az: number, z: number, place: (index: number, weight: number) => void) {
  const x = width * (1 + az / (2 * Math.PI))
  const left = Math.floor(x)
  const fx = x - left
  let row = 0
  while (row < height - 2 && up(row + 1) < z) row++
  const fy = (z - up(row)) / (up(row + 1) - up(row))
  function line(i: number, share: number) {
    const weight = share / areas[i]!
    place(i * width + (left % width), weight * (1 - fx))
    place(i * width + ((left + 1) % width), weight * fx)
  }
  line(row, 1 - fy)
  line(row + 1, fy)
}

export function createCloudFlashField() {
  const cloud = new Float32Array(width * height * 4)
  const columns = new Float64Array(width * height)
  const combined = new Float32Array(width * height * 4)
  const emergent = new Float32Array(width * height * 4)
  return (
    sources: readonly FlashSource[],
    weather: Weather,
    utcMs: number,
    extinction: number,
    air: FlashField | null,
  ) => {
    const deck = cloudFrame(weather, utcMs).low
    const patches = flashPatches(deck)
    for (const [i, { ray }] of directions.entries()) {
      const v = radiance(deck, sources, ray, extinction)
      const column = opacity(patches?.background ?? deck, ray, 10)
      columns[i] = column
      const j = 4 * i
      cloud[j] = v.r
      cloud[j + 1] = v.g
      cloud[j + 2] = v.b
      cloud[j + 3] = v.luminance
      for (let c = 0; c < 4; c++) {
        emergent[j + c] = cloud[j + c]! * column
      }
    }
    patches?.integrate((eye, az, opacitySr) => {
      const v = radiance(deck, sources, eye, extinction)
      deposit(az, eye.z, (i, weight) => {
        const area = weight * opacitySr
        columns[i] = columns[i]! + area
        const j = 4 * i
        emergent[j] = emergent[j]! + area * v.r
        emergent[j + 1] = emergent[j + 1]! + area * v.g
        emergent[j + 2] = emergent[j + 2]! + area * v.b
        emergent[j + 3] = emergent[j + 3]! + area * v.luminance
      })
    })
    for (const [i, { dir }] of directions.entries()) {
      const airWeight = airFraction(Math.min(1, columns[i]!))
      for (let c = 0; c < 4; c++) {
        const j = 4 * i + c
        combined[j] = emergent[j]! + (air ? fieldChannel(air, dir, c) * airWeight : 0)
      }
    }
    return {
      cloud: { width, height, rgba: cloud, gain: 1 },
      combined: { width, height, rgba: combined, gain: 1 },
      emergent: { width, height, rgba: emergent, gain: 1 },
    }
  }
}
