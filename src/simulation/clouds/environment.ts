// Time-resolved optics. No camera, field of view, exposure, display
// resolution or random draw belongs in a weather measurement.
import { DEG, horizontalToEnu, type Horizontal } from '../../astronomy/frames'
import { illuminationAt, moonKm, shadowFor } from '../../astronomy/lunarEclipse'
import { dot, magnitude } from '../../astronomy/vector'
import { cloudFlashLux, cloudFlashScatter } from '../illumination/cloudFlash'
import { surfaceDisks } from '../surfaces/lighting'
import { luminance, stellarLimit, type Environment, type SkyLight } from '../visibility/environment'
import { cloudDirection, cloudExtinctionMag, createCloudOptics, type CloudOptics } from './direct'
import { active, type Ray, type Weather } from './weather'

interface Fractions {
  /** Weather-only readings, before the local terrain mask. */
  sun: number
  moon: number
  /** Weather transmission weighted by the actual lunar emission pattern. */
  moonBeam: number
}

export interface CloudContext extends Fractions {
  readonly base: Environment
  readonly utcMs: number
  readonly mode: 'direct' | 'integrated'
  readonly weather: Weather
  readonly optics: CloudOptics
  /** Reuse the 32-step sky column for broad directional searches and
   * catalog estimates. Selected objects keep the full direct solution. */
  readonly skyOptics: CloudOptics
  readonly catalog: (direction: Horizontal, utcMs: number) => { sky: SkyLight; lossMag: number }
  readonly scatter: typeof cloudFlashScatter
  readonly flashLux: typeof cloudFlashLux
}

interface Sources {
  sun: Ray
  moon: Ray
  incidentSun: number
  incidentMoon: number
  sunRadius: number
  moonRadius: number
  lunarSun: Ray
  illumination: ((normal: Ray) => number) | null
  cityReturn: number
  solarFill: number
  lunarFill: number
}

// The normal points from the physical Moon's center to its visible surface.
// Project that displacement into the same shadow plane as the lunar shader.
function lunarWeights({ sky, eclipse }: Environment) {
  if (!eclipse) return null
  const { axis, offset } = shadowFor(sky, eclipse)
  return (normal: Ray) => {
    const along = dot(normal, axis)
    const km = Math.hypot(
      offset.x + moonKm * (normal.x - along * axis.x),
      offset.y + moonKm * (normal.y - along * axis.y),
      offset.z + moonKm * (normal.z - along * axis.z),
    )
    return illuminationAt(km, eclipse.umbraKm, eclipse.penumbraKm)
  }
}

function sources(env: Environment, weather: Weather | null): Sources {
  const { sky, moon, conditions } = env
  const daylight = conditions.sunlight && sky.sun.altitudeDeg > 0
  const moonlit = conditions.moonlight && moon.altitudeDeg > 0
  const disks = surfaceDisks(env)
  const sun = cloudDirection(horizontalToEnu(sky.sun))
  const lunar = cloudDirection(horizontalToEnu(moon))
  const incidentSun = daylight ? disks[0]!.normalLux * sun.y : 0
  const incidentMoon = moonlit ? disks[daylight ? 1 : 0]!.normalLux * lunar.y : 0
  // Only the artificial part of the sky can return as skyglow. A low
  // ceiling intercepts more nearby light. The study has no city map.
  const urban = Math.max(0, Math.min(1, (22 - conditions.skyMag) / 3))
  const height = weather?.low.base ?? 0
  const cityReturn = weather ? (4.4 * urban) / (1 + 0.5 * height) : 0
  // Bounded broadband approximation: a fraction of clear horizontal
  // illuminance can return from a diffuse bank. Divide by pi for radiance.
  const solarFill = weather ? (0.11 * incidentSun) / Math.PI : 0
  const lunarFill = weather ? (0.085 * incidentMoon) / Math.PI : 0
  return {
    sun,
    moon: lunar,
    incidentSun,
    incidentMoon,
    cityReturn,
    solarFill,
    lunarFill,
    sunRadius: Math.asin(695700 / magnitude(sky.sunEciKm)),
    moonRadius: moon.diameterDeg * DEG * 0.5,
    lunarSun: cloudDirection(moon.sunDirectionEnu),
    illumination: weather && moonlit ? lunarWeights(env) : null,
  }
}

function fractions(
  s: Sources,
  optics: CloudOptics | null,
  utcMs: number,
  samples: number,
  grazing: CloudOptics | null = null,
): Fractions {
  // Near the horizon the column can be tens of kilometres long. Reserve
  // denser integration for that source, independent of the camera.
  const sun = s.sun.y < 0.08 && grazing ? grazing : optics
  const moon = s.moon.y < 0.08 && grazing ? grazing : optics
  const lunar =
    s.incidentMoon && moon
      ? moon.disk(s.moon, utcMs, s.moonRadius, {
          samples: moon === grazing ? 129 : samples,
          sun: s.lunarSun,
          ...(s.illumination && { illumination: s.illumination }),
        })
      : null
  return {
    sun:
      s.incidentSun && sun
        ? sun.disk(s.sun, utcMs, s.sunRadius, { samples: sun === grazing ? 129 : samples }).mean
        : 1,
    moon: lunar?.mean ?? 1,
    moonBeam: lunar?.beam ?? 1,
  }
}

interface Components {
  natural: number
  urban: number
  moon: number
  sun: number
  aurora: number
}

// These transfer factors are empirical bounds for the study, not a
// fitted cloud phase function. Keep the clear background linear until
// every contribution is accounted for. Match renderer/clouds/environment.glsl.
function skyComponents(
  b: SkyLight,
  src: Sources,
  visible: Pick<Fractions, 'sun' | 'moonBeam'>,
  up: number,
  T: number,
): Components {
  const base = luminance(b.skyMag)
  const q = Math.sqrt(Math.sqrt(T))
  const cover = 1 - T
  // Scatter through the cloud declines more slowly than the direct beam.
  // The short path in front contributes more near the horizon.
  const scattered = T + cover * (0.35 + 0.45 * q)
  const foreground = 0.28 * (1 - Math.max(0, up))
  const lunar = 0.56 + foreground
  const solar = 0.72 + foreground
  const fill = cover * (0.2 + 0.8 * q)
  const natural = Math.max(
    0,
    1 - b.moonFraction - b.sunFraction - b.artificialFraction - b.auroraFraction,
  )
  return {
    natural: base * natural * (T + cover * (0.45 + 0.32 * q)),
    urban: base * b.artificialFraction * (1 + src.cityReturn * cover),
    moon:
      base * b.moonFraction * scattered * (lunar + (1 - lunar) * visible.moonBeam) +
      src.lunarFill * fill,
    sun:
      base * b.sunFraction * scattered * (solar + (1 - solar) * visible.sun) + src.solarFill * fill,
    aurora: base * b.auroraFraction * (T + cover * (0.08 + 0.18 * q)),
  }
}

function sum(c: Components) {
  return c.natural + c.urban + c.moon + c.sun + c.aurora
}

const zenith = { azimuthDeg: 0, altitudeDeg: 90 }

function occupied(weather: Weather | null): weather is Weather {
  return !!weather && (active(weather, 'low') || active(weather, 'high'))
}

/** The astronomical snapshot fixes the disk geometry. The weather and
 * aurora are sampled on the simulation clock, including fractional UTC.
 * Full disk means are used for direct beams. The wider background lobe
 * uses short, UTC-anchored knots; these never smooth the target path. */
export function cloudEnvironment(
  base: Environment,
  weather: Weather | null,
  utcMs = base.sky.utcMs,
  mode: CloudContext['mode'] = 'integrated',
): Environment {
  base = base.clouds?.base ?? base
  if (!occupied(weather)) return base
  if (!Number.isFinite(utcMs)) throw RangeError('Invalid environmental instant')
  const zero = luminance(0)
  const optics = createCloudOptics(weather)
  const src = sources(base, weather)
  const skyOptics = createCloudOptics(weather, 32)
  let disks: Fractions | undefined
  const knots = new Map<number, Fractions>()
  function at(t: number) {
    let f = knots.get(t)
    if (!f) {
      f = fractions(src, skyOptics, t, 37, optics)
      if (knots.size >= 8) knots.delete(knots.keys().next().value!)
      knots.set(t, f)
    }
    return f
  }
  function through(direction: Horizontal, time: number, up: number, T: number): SkyLight {
    const b = base.sample(direction, time)
    if (mode === 'direct' || direction.altitudeDeg < 0) return b
    const t = Math.floor(time / 250) * 250
    const a = at(t),
      d = at(t + 250),
      k = (time - t) / 250
    const visible = {
      sun: a.sun + (d.sun - a.sun) * k,
      moonBeam: a.moonBeam + (d.moonBeam - a.moonBeam) * k,
    }
    if (T === 1 && visible.sun === 1 && visible.moonBeam === 1) return b
    const c = skyComponents(b, src, visible, up, T)
    const total = sum(c)
    const { limit, extinction, sensitivity } = base.conditions
    return {
      skyMag: -2.5 * Math.log10(total / zero),
      limit: limit ?? stellarLimit(total) + 0.2 - extinction + sensitivity,
      moonFraction: c.moon / total,
      sunFraction: c.sun / total,
      artificialFraction: c.urban / total,
      auroraFraction: c.aurora / total,
    }
  }
  function sample(direction: Horizontal, time = utcMs) {
    if (mode === 'direct' || direction.altitudeDeg < 0) return base.sample(direction, time)
    const ray = cloudDirection(horizontalToEnu(direction))
    return through(direction, time, ray.y, skyOptics.ray(ray, time))
  }
  function catalog(direction: Horizontal, time: number) {
    const ray = cloudDirection(horizontalToEnu(direction))
    const depth = skyOptics.depth(ray, time)
    return {
      sky: through(direction, time, ray.y, Math.exp(-depth)),
      lossMag: cloudExtinctionMag(depth),
    }
  }
  return {
    ...base,
    conditions:
      mode === 'integrated' ? Object.freeze({ ...base.conditions, weather }) : base.conditions,
    altitudeOnly: false,
    sample,
    get zenith() {
      return sample(zenith)
    },
    clouds: {
      base,
      weather,
      utcMs,
      mode,
      optics,
      skyOptics,
      catalog,
      scatter: cloudFlashScatter,
      flashLux: cloudFlashLux,
      get sun() {
        return (disks ??= fractions(src, optics, utcMs, 129)).sun
      },
      get moon() {
        return (disks ??= fractions(src, optics, utcMs, 129)).moon
      },
      get moonBeam() {
        return (disks ??= fractions(src, optics, utcMs, 129)).moonBeam
      },
    },
  }
}

export interface CloudLighting extends Fractions {
  /** Fraction of each local direct beam removed by weather. An unavailable
   * or terrain-blocked beam cannot lose any more light at the ground. */
  sunLoss: number
  moonLoss: number
  /** Ratios over visible directions relative to the same sky without weather. */
  direct: number
  diffuse: number
  diffuseWithoutAurora: number
  aurora: number
  cityReturn: number
  diskFill: number
  /** Horizontal illuminances in lux. Ambient includes the aurora. */
  directLux: number
  ambientLux: number
  auroraLux: number
  baselineLux: number
  clearLux: number
}

type Horizon = (direction: Horizontal) => boolean
const skyRays = Array.from({ length: 96 }, (_, i) => {
  // A fixed cosine-weighted hemisphere integrates a uniform sky to pi.
  const direction = {
    azimuthDeg: (i * 137.50776405) % 360,
    altitudeDeg: Math.asin(Math.sqrt((i + 0.5) / 96)) / DEG,
  }
  return { direction, ray: cloudDirection(horizontalToEnu(direction)) }
})

function groundKnot(
  base: Environment,
  src: Sources,
  optics: CloudOptics | null,
  t: number,
  blocked?: Horizon,
) {
  const f = fractions(src, optics, t, 17)
  let clear = 0,
    ambient = 0,
    aurora = 0,
    clearAurora = 0
  const scale = Math.PI / skyRays.length
  for (const { direction, ray } of skyRays) {
    if (blocked?.(direction)) continue
    const b = base.sample(direction, t)
    const l = luminance(b.skyMag) * scale
    clear += l
    clearAurora += l * b.auroraFraction
    if (!optics) continue
    const c = skyComponents(b, src, f, ray.y, optics.ray(ray, t))
    ambient += sum(c) * scale
    aurora += c.aurora * scale
  }
  return {
    clear,
    clearAurora,
    ambient: optics ? ambient : clear,
    aurora: optics ? aurora : clearAurora,
  }
}

function ratio(received: number, clear: number) {
  return clear > 0 ? Math.max(0, received / clear) : 1
}

/** Real-time quadrature, separate from the full observer and direct-disk
 * readings. Cache fixed simulation-time knots for diffuse illumination.
 * Disk crossings use the current instant, including while paused. */
export function createCloudLighting() {
  let previous: Environment | undefined,
    field: Weather | null = null,
    horizon: Horizon | undefined
  let src: Sources
  let grazing: CloudOptics | null = null,
    disks: CloudOptics | null = null,
    sky: CloudOptics | null = null
  let instant = NaN
  let last: CloudLighting | undefined
  const knots = new Map<number, ReturnType<typeof groundKnot>>()
  function sample(
    base: Environment,
    w: Weather | null,
    utcMs: number,
    blocked?: Horizon,
  ): CloudLighting {
    if (!Number.isFinite(utcMs)) throw RangeError('Invalid lighting instant')
    base = base.clouds?.base ?? base
    const weather = occupied(w) ? w : null
    if (
      base !== previous ||
      horizon !== blocked ||
      weather?.low !== field?.low ||
      weather?.high !== field?.high ||
      weather?.regions !== field?.regions ||
      weather?.seed !== field?.seed ||
      weather?.artistic !== field?.artistic ||
      weather?.morphology?.low !== field?.morphology?.low ||
      weather?.morphology?.high !== field?.morphology?.high ||
      weather?.morphology?.generator !== field?.morphology?.generator ||
      weather?.epochMs !== field?.epochMs ||
      weather?.radius !== field?.radius
    ) {
      previous = base
      horizon = blocked
      field = weather
      src = sources(base, field)
      grazing = field ? createCloudOptics(field, 160) : null
      disks = field ? createCloudOptics(field, 32) : null
      sky = field ? createCloudOptics(field, 12) : null
      last = undefined
      knots.clear()
    }
    // A camera move, a quality switch or a paused redraw needs no new rays.
    if (last && instant === utcMs) return last
    function at(t: number) {
      let v = knots.get(t)
      if (!v) {
        v = groundKnot(base, src, sky, t, blocked)
        if (knots.size >= 4) knots.delete(knots.keys().next().value!)
        knots.set(t, v)
      }
      return v
    }
    const t = Math.floor(utcMs / 500) * 500
    const a = at(t),
      b = at(t + 500),
      k = (utcMs - t) / 500
    const ambientLux = a.ambient + (b.ambient - a.ambient) * k
    const auroraLux = a.aurora + (b.aurora - a.aurora) * k
    const clear = a.clear + (b.clear - a.clear) * k
    const clearAurora = a.clearAurora + (b.clearAurora - a.clearAurora) * k
    const f = fractions(src, disks, utcMs, 37, grazing)
    const sun = src.incidentSun && blocked?.(base.sky.sun) ? 0 : src.incidentSun
    const moon = src.incidentMoon && blocked?.(base.moon) ? 0 : src.incidentMoon
    const directLux = sun * f.sun + moon * f.moonBeam
    instant = utcMs
    last = Object.freeze({
      ...f,
      sunLoss: sun > 0 ? 1 - f.sun : 0,
      moonLoss: moon > 0 ? 1 - f.moonBeam : 0,
      cityReturn: src.cityReturn,
      diskFill: src.solarFill + src.lunarFill,
      direct: ratio(directLux, sun + moon),
      diffuse: ratio(ambientLux, clear),
      diffuseWithoutAurora: ratio(ambientLux - auroraLux, clear - clearAurora),
      aurora: ratio(auroraLux, clearAurora),
      ambientLux,
      auroraLux,
      directLux,
      baselineLux: ambientLux + directLux,
      clearLux: clear + sun + moon,
    })
    return last
  }
  return sample
}
