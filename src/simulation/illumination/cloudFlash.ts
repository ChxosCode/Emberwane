// Single low deck. A bright source can illuminate the cloud even when its
// direct path to the observer is blocked. The camera never enters this model.
import { horizontalToEnu, type Horizontal } from '../../astronomy/frames'
import { dot, type Vec3 } from '../../astronomy/vector'
import { cloudFrame, densityAt, interval, opticalDepth, type DeckFrame } from '../clouds/field'
import { altitude, type Weather } from '../clouds/weather'
import type { FlashSource, FlashField } from './types'
import { fieldChannel } from './field'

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
  opacity: number
}

function radiance(
  deck: DeckFrame,
  sources: readonly FlashSource[],
  eye: Vec3,
  k: number,
  steps: number,
): RayLight {
  const ray = { x: eye.x, y: eye.z, z: -eye.y }
  const { mid } = interval(deck, eye.z)
  const p = { x: mid * eye.x, y: mid * eye.y, z: mid * eye.z }
  const opacity = -Math.expm1(-opticalDepth(deck, ray, Infinity, steps))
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
  return { r, g, b, luminance, opacity }
}

// A bounded fraction of the regular atmosphere lies in front of the bank.
// The remaining clear-air contribution passes through the viewing column.
const airFraction = (opacity: number) => 1 - 0.8 * opacity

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
  const v = radiance(deck, sources, horizontalToEnu(direction), extinction, 32)
  return { extraCdM2: v.luminance * v.opacity, airPass: airFraction(v.opacity) }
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
  let lux = 0,
    air = 0,
    total = 0
  for (const ray of rays) {
    const incidence = dot(normal, ray)
    if (incidence <= 0) continue
    const v = radiance(deck, sources, ray, extinction, 10)
    lux += incidence * v.opacity * v.luminance
    air += incidence * airFraction(v.opacity)
    total += incidence
  }
  return { extraLux: (lux * 2 * Math.PI) / rays.length, airPass: total ? air / total : 1 }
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

export function createCloudFlashField() {
  const cloud = new Float32Array(width * height * 4)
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
    for (const [i, { dir, ray }] of directions.entries()) {
      const v = radiance(deck, sources, ray, extinction, 10)
      const airWeight = airFraction(v.opacity)
      const j = 4 * i
      cloud[j] = v.r
      cloud[j + 1] = v.g
      cloud[j + 2] = v.b
      cloud[j + 3] = v.luminance
      for (let c = 0; c < 4; c++) {
        emergent[j + c] = cloud[j + c]! * v.opacity
        combined[j + c] = emergent[j + c]! + (air ? fieldChannel(air, dir, c) * airWeight : 0)
      }
    }
    return {
      cloud: { width, height, rgba: cloud, gain: 1 },
      combined: { width, height, rgba: combined, gain: 1 },
      emergent: { width, height, rgba: emergent, gain: 1 },
    }
  }
}
