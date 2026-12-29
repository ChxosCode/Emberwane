import { cloudDirection } from '../../simulation/clouds/direct'
import { extinctionMag, transmission } from '../../simulation/visibility/atmosphere'
import type { Environment } from '../../simulation/visibility/environment'
import { DEG, enuToHorizontal, horizontalToEnu, type Horizontal } from '../frames'
import { dot, magnitude, type Vec3 } from '../vector'
import { activityAt, type CometActivity } from './activity'
import { dustInterval } from './dustGrid'
import { dustFrameBytes, dustSize, type DustFrame } from './dustProtocol'
import type { CometReading } from './index'

export interface CometMaps {
  readonly before: DustFrame
  readonly after: DustFrame
  readonly mix: number
}

type Blocked = (p: Horizontal) => boolean

// A conservative interaction threshold for the Integrated display, about
// eight code values on a dark sky. It is not a visual magnitude estimate.
const minimum = 0.021
function smooth(low: number, high: number, value: number) {
  const t = Math.min(1, Math.max(0, (value - low) / (high - low)))
  return t * t * (3 - 2 * t)
}

// Read the narrow component of the displayed dust. The softer mip envelope
// can extend past a plume, so it should not claim adjacent empty sky.
// Both knots are signed, head-centered maps with independent angular scales.
function grains(map: DustFrame, x: number, y: number, radius: number) {
  const extent = map.coverageDeg
  if (radius >= extent) return 0
  const scale = (dustSize * 0.48) / Math.sqrt(radius * extent)
  const u = (dustSize - 1) / 2 + scale * x
  const v = (dustSize - 1) / 2 + scale * y
  const col = Math.floor(u)
  const row = Math.floor(v)
  const a = u - col
  const b = v - row
  const offset = (col + row * dustSize) * 4
  const data = map.data
  function density(channel: number) {
    const lo = offset + channel
    const hi = lo + 4 * dustSize
    const code =
      (1 - b) * ((1 - a) * data[lo]! + a * data[lo + 4]!) +
      b * ((1 - a) * data[hi]! + a * data[hi + 4]!)
    return (2 ** (code / 9) - 1) / 8192
  }
  const taper = 1 - smooth(0.95, 1, radius / extent)
  const primary = density(2)
  if (map.id === 'mcnaught') return taper * (0.73 * primary + 0.77 * density(3))
  return taper * (map.id === 'neowise' ? 0.47 : 0.53) * primary
}

// Match the continuous ion spine and its diffuse skirt in refinedIon.
// Detached fine filaments alone remain a poor target for identification.
function plasma(activity: CometActivity, x: number, y: number, pixel: number) {
  const t = y / activity.plasmaLengthDeg
  if (t <= 0 || t >= 1.18) return 0
  const wave = 1.21 * y - activity.days * 24 * 1.9
  const axis =
    0.2 * Math.sin(0.57 * wave) + 0.18 * Math.sin(0.73 * wave + 1.9) + 0.12 * Math.sin(2.1 * wave)
  const width = 0.026 + 0.022 * y + 0.028 * t
  const d = x / width - axis
  const variance = 0.058 + ((0.48 * pixel) / width) ** 2
  const spine = (0.81 + 0.19 * Math.cos(wave)) * Math.exp((-0.5 * d * d) / variance)
  const profile = 0.33 * Math.exp(-0.5 * (0.62 * d) ** 2) + (0.23 * spine) / Math.sqrt(variance)
  const gap = (Math.sin(wave * 0.31) + 0.62) / 0.18
  const fade = 1 - 0.46 * smooth(0.065, 0.46, t) * Math.exp(-0.5 * gap * gap)
  const gain = activity.id === 'hale-bopp' ? 0.56 : activity.id === 'mcnaught' ? 0.06 : 0.094
  return (
    gain *
    activity.gasActivity *
    profile *
    fade *
    smooth(0, 0.05, t) *
    Math.exp(-1.25 * t) *
    (1 - smooth(0.58, 1.18, t))
  )
}

function validMaps(maps: CometMaps, head: CometReading, env: Environment) {
  const { before, after, mix } = maps
  const { site, utcMs } = env.sky
  // Guides can use the whole-second snapshot while the renderer interpolates
  // a fractional instant. A map from a previous seek or site is never valid.
  if (!(mix >= 0 && mix <= 1 && after.utcMs > before.utcMs)) return false
  const at = before.utcMs + mix * (after.utcMs - before.utcMs)
  if (!(Math.abs(at - head.utcMs) < 1000 && Math.abs(at - utcMs) < 1000)) return false
  const interval = dustInterval(head.id, at)
  if (!interval || interval.before !== before.utcMs || interval.after !== after.utcMs) return false
  for (const frame of [before, after]) {
    if (
      frame.id !== head.id ||
      !(frame.coverageDeg > 0 && frame.coverageDeg < 180) ||
      frame.data.length !== dustFrameBytes ||
      frame.site.latitudeDeg !== site.latitudeDeg ||
      frame.site.longitudeDeg !== site.longitudeDeg ||
      frame.site.elevationM !== site.elevationM
    )
      return false
  }
  return true
}

// A null pair means the renderer has no dust yet. Plasma uses the current
// apparition alone. Never accept an inconsistent sky or stale map pair.
function tail(
  maps: CometMaps | null,
  head: CometReading,
  env: Environment,
  blocked: Blocked,
  pixel = 0,
) {
  const { utcMs } = env.sky
  if (Math.abs(head.utcMs - utcMs) >= 1000 || (maps && !validMaps(maps, head, env))) return
  const activity = activityAt(head.id, head.utcMs)
  const up = head.antiSunEnu
  if (!activity || !up) return
  const axis = head.axisEnu
  const right = {
    x: axis.y * up.z - axis.z * up.y,
    y: axis.z * up.x - axis.x * up.z,
    z: axis.x * up.y - axis.y * up.x,
  }
  const moon = horizontalToEnu(env.moon)
  const sun = horizontalToEnu(env.sky.sun)
  const moonEdge = Math.cos(0.5 * env.moon.diameterDeg * DEG)
  const sunEdge = Math.cos(Math.asin(695700 / magnitude(env.sky.sunEciKm)))
  const time = env.clouds?.utcMs ?? utcMs
  const gain = head.id === 'mcnaught' ? 0.38 : head.id === 'neowise' ? 0.34 : 1.55
  const strength = (p: Horizontal, ray: Vec3, x: number, y: number, r: number, coarse = false) => {
    // Leave the bright inner concentration to normal point identification.
    if (r < activity.comaDiameterDeg * 0.72 || ray.z <= 0) return 0
    let power = maps
      ? gain *
        ((1 - maps.mix) * grains(maps.before, x, y, r) + maps.mix * grains(maps.after, x, y, r))
      : 0
    if (head.id === 'neowise') power *= 0.3 + 0.58 * smooth(0.004, 0.26, power)
    const ion = plasma(activity, x, y, pixel)
    if (power < 0.0003 && ion < minimum) return 0
    if (
      blocked(p) ||
      (env.conditions.sunlight && dot(sun, ray) >= sunEdge) ||
      (env.conditions.moonlight && dot(moon, ray) >= moonEdge)
    )
      return 0
    const catalog = coarse ? env.clouds?.catalog(p, time) : undefined
    const weather = catalog
      ? transmission(catalog.lossMag)
      : (env.clouds?.optics.ray(cloudDirection(ray), time) ?? 1)
    const beam = transmission(extinctionMag(p.altitudeDeg, env.conditions.extinction)) * weather
    const light = power * beam
    const dust = 0.34 * light ** 0.43 * smooth(0.0003, 0.005, light)
    const sky = catalog?.sky.skyMag ?? env.sample(p, time).skyMag
    const adaptation =
      2 **
      (-0.4 * Math.max(0, 20.4 - sky) - 0.85 * (1 - smooth(6, 12, sky)) * Math.max(0, 12 - sky))
    return adaptation * (dust / (1 + 1.13 * dust) + 0.65 * ion * Math.sqrt(beam))
  }
  const signal = (p: Horizontal) => {
    const ray = horizontalToEnu(p)
    const x = dot(ray, right),
      y = dot(ray, up)
    const v = Math.hypot(x, y)
    if (!v) return 0
    const r = Math.atan2(v, dot(ray, axis)) / DEG
    return strength(p, ray, (r * x) / v, (r * y) / v, r)
  }
  return { strength, right, up, axis, activity, signal }
}

/** Only use an exact tail sightline as a fallback after point hits. */
export function tailAt(
  maps: CometMaps | null,
  head: CometReading,
  env: Environment,
  blocked: Blocked,
  p: Horizontal,
  pixel = 0,
) {
  return p.altitudeDeg > 0 && (tail(maps, head, env, blocked, pixel)?.signal(p) ?? 0) >= minimum
}

/** Search the angular plane, with finer spacing near the head. Use catalog
 * cloud columns for the search and recheck only finalists at full precision.
 * Return stronger knots first for the label when the head itself is hidden. */
export function tailPoints(
  maps: CometMaps | null,
  head: CometReading,
  env: Environment,
  blocked: Blocked,
): Horizontal[] {
  const model = tail(maps, head, env, blocked)
  if (!model) return []
  const { axis, right, up, activity, signal } = model
  const points: { point: Horizontal; light: number }[] = []
  function collect(point: Horizontal) {
    const light = signal(point)
    if (light >= minimum) points.push({ point, light })
  }
  const dustExtent = maps ? Math.max(maps.before.coverageDeg, maps.after.coverageDeg) : 0
  const extent = Math.max(dustExtent, 1.18 * activity.plasmaLengthDeg)
  for (let r = Math.max(0.3, activity.comaDiameterDeg); r < extent; r *= 1.5) {
    const z = Math.cos(r * DEG),
      s = Math.sin(r * DEG)
    let best = minimum,
      point: Horizontal | undefined
    // Beyond the available dust, only the anti-solar spine needs a probe.
    const samples = r < dustExtent ? 64 : 1
    for (let i = 0; i < samples; i++) {
      const angle = (i * Math.PI) / 32
      const a = Math.sin(angle),
        b = Math.cos(angle)
      const ray = {
        x: axis.x * z + s * (right.x * a + up.x * b),
        y: axis.y * z + s * (right.y * a + up.y * b),
        z: axis.z * z + s * (right.z * a + up.z * b),
      }
      if (ray.z <= 0) continue
      const p = enuToHorizontal(ray)
      const value = model.strength(p, ray, r * a, r * b, r, true)
      // Preserve a narrow plasma spine independently of stronger dust at
      // the same angular radius, especially for Hale-Bopp.
      if (value >= minimum && i === 0) collect(p)
      else if (value > best) {
        best = value
        point = p
      }
    }
    if (point) collect(point)
  }
  return points.sort((a, b) => b.light - a.light).map(({ point }) => point)
}
