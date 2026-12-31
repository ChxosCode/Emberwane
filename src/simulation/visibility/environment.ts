import { DEG, horizontalToEnu, type Horizontal } from '../../astronomy/frames'
import { lunarAt } from '../../astronomy/lunar'
import { eclipseFor } from '../../astronomy/lunarEclipse'
import type { SkySnapshot } from '../../astronomy/observation'
import { dot, type Vec3 } from '../../astronomy/vector'
import { auroraPair, auroralLuminance } from '../aurora/field'
import type { AuroraSettings } from '../aurora/types'
import { cloudEnvironment, type CloudContext } from '../clouds/environment'
import type { Weather } from '../clouds/weather'
import { airProfile } from '../optics/profile'
import { transmission } from './atmosphere'

export interface Conditions {
  /** Moonless night at zenith in V mag/arcsec², including artificial light. */
  skyMag: number
  /** Local V extinction in magnitudes per air mass. */
  extinction: number
  moonlight: boolean
  sunlight: boolean
  /** Additive magnitude adjustment in automatic mode. */
  sensitivity: number
  /** A manual catalog magnitude replaces the automatic limit everywhere. */
  limit: number | null
  azimuthDeg: number
  observerSeed: number
}

export const defaultConditions: Conditions = Object.freeze({
  skyMag: 21.7,
  extinction: 0.2,
  moonlight: true,
  sunlight: true,
  sensitivity: 0,
  limit: null,
  azimuthDeg: 0,
  observerSeed: 1,
})

/** Derived observation inputs only. A camera, a device or a palette change
 * never changes the source of a visibility report. */
export type ObservingConditions = Conditions & {
  readonly atmosphere?: 2
  readonly lunarEclipses?: 1
  readonly aurora?: AuroraSettings
  readonly weather?: Weather
}

export function observingConditions(
  sky: { conditions: Conditions; atmosphere?: 2; lunarEclipses?: 1 },
  aurora?: AuroraSettings | null,
  weather?: Weather | null,
): ObservingConditions {
  if (!sky.atmosphere && !sky.lunarEclipses && !aurora && !weather) return sky.conditions
  return {
    ...sky.conditions,
    ...(sky.atmosphere && { atmosphere: sky.atmosphere }),
    ...(sky.lunarEclipses && { lunarEclipses: sky.lunarEclipses }),
    ...(aurora && { aurora }),
    ...(weather && { weather }),
  }
}

export interface SkyLight {
  skyMag: number
  /** Zenith-equivalent stellar limit on this background. Compare against
   * range-corrected meteor magnitude plus differential loss k(X−1). */
  limit: number
  moonFraction: number
  sunFraction: number
  artificialFraction: number
  auroraFraction: number
}

// V zero point in lux and equivalent surface brightness in cd/m².
export const ZERO_LUX = 2.54e-6
const ZERO_LUMINANCE = ZERO_LUX * (3600 / DEG) ** 2
const FIELD_FACTOR = 1.4 // Experienced observer including 0.20 mag zenith loss
const REFERENCE_K = 0.2

export function luminance(mag: number) {
  return ZERO_LUMINANCE * 10 ** (-0.4 * mag)
}

const naturalZenith = luminance(22)

// Crumey (2014), equations 26–27 and 32–33. The two fitted branches
// reverse slope around their intersection. Join across the mesopic range.
function pointLimit(brightness: number, dark: boolean) {
  const t = Math.sqrt(Math.sqrt(brightness))
  const root = dark ? t * (6.505e-4 - 8.461e-4 * t) : t * (1.772e-4 + 7.167e-5 * t)
  return -2.5 * Math.log10((FIELD_FACTOR * root * root) / ZERO_LUX)
}

const dimLimit = pointLimit(0.005, true)
const brightLimit = pointLimit(5, false)

export function stellarLimit(brightness: number) {
  if (brightness <= 0.005) return pointLimit(brightness, true)
  if (brightness >= 5) return pointLimit(brightness, false)
  return dimLimit + ((brightLimit - dimLimit) * Math.log10(brightness / 0.005)) / 3
}

// V band, Patat et al. (2006) table 1 for 5° to 15° solar depression.
// Remove the night floor before adding to the user's sky. Beyond that
// interval use a taper to darkness and a simple continuous daytime extension.
function solarZenithLight(altitudeDeg: number) {
  if (altitudeDeg <= -18) return 0
  const d = Math.min(10, -altitudeDeg - 5)
  let mag: number
  if (altitudeDeg >= 0) mag = 3.5 + 2.5 * Math.exp(-altitudeDeg / 8)
  else if (d < 0) mag = 6 + (11.84 - 6) * (-altitudeDeg / 5)
  else mag = 11.84 + 1.518 * d - 0.057 * d * d
  return (luminance(mag) - naturalZenith) * Math.min(1, (altitudeDeg + 18) / 3)
}

// Krisciunas & Schaefer (1991) scattering air mass, distinct from the
// direct-beam air mass used for point sources. z is the local up component.
function scatteringMass(z: number) {
  return 1 / Math.sqrt(0.04 + 0.96 * z * z)
}

function scattering(cosAngle: number) {
  const angle = Math.acos(Math.max(-1, Math.min(1, cosAngle))) / DEG
  // Equations 18–19 meet near 8.5°. Bound the aureole within 1°.
  const wide = 10 ** (6.15 - angle / 40)
  const mie = angle < 10 ? Math.max(wide, 6.2e7 / Math.max(1, angle * angle)) : wide
  return 10 ** 5.36 * (1.06 + cosAngle * cosAngle) + mie
}

/** Scattered moonlight in cd/m², evaluated along any ENU unit direction.
 * Compute phase and lunar attenuation once. Feather the first 2° at rise. */
export function moonlight(moon: Horizontal & { phaseDeg: number }, k: number) {
  const direction = horizontalToEnu(moon)
  const phase = moon.phaseDeg
  const light = transmission(3.84 + 0.026 * phase + 4e-9 * phase ** 4)
  const attenuation = transmission(k * scatteringMass(direction.z))
  const horizon = Math.max(0, Math.min(1, moon.altitudeDeg / 2))
  // Convert nanolamberts to cd/m² before combining with other terms.
  const scale = (1e-5 / Math.PI) * light * attenuation * horizon
  return (ray: Vec3, mass = scatteringMass(ray.z)) =>
    scale * scattering(dot(ray, direction)) * (1 - transmission(k * mass))
}

function solarGlow(cosAngle: number) {
  return 3 * Math.max(0, cosAngle) ** 6
}

/** One immutable set of direction-dependent observing conditions. Compute
 * the Moon and zenith terms once per snapshot, outside the ray sampler. */
function clearEnvironment(sky: SkySnapshot, settings: ObservingConditions) {
  const conditions = Object.freeze({ ...settings })
  const { skyMag, extinction: k, limit, sensitivity } = conditions
  if (
    !Number.isFinite(skyMag) ||
    !Number.isFinite(k) ||
    k < 0 ||
    !Number.isFinite(sensitivity) ||
    (limit !== null && !Number.isFinite(limit))
  )
    throw new RangeError('Invalid observing conditions')
  const air = conditions.atmosphere === 2 ? airProfile(k, sky.site.elevationM) : null
  const moon = lunarAt(sky)
  const eclipse = conditions.lunarEclipses ? eclipseFor(sky, moon) : null
  const eclipseLight = eclipse?.light ?? 1
  const lunar = conditions.moonlight && moon.altitudeDeg > 0 ? moonlight(moon, k) : null
  const sun = horizontalToEnu(sky.sun)
  const solar = conditions.sunlight
    ? solarZenithLight(sky.sun.altitudeDeg) / (1 + solarGlow(sun.z))
    : 0
  const dark = luminance(skyMag)
  const natural = Math.min(naturalZenith, dark)
  const artificial = dark - natural

  function background(direction: Horizontal, aurora: number): SkyLight {
    const ray = horizontalToEnu(direction)
    const up = Math.max(0, ray.z)
    const mass = scatteringMass(up)
    const airglow = natural * mass * transmission(k * (mass - 1))
    const urban = artificial * (1 + 0.6 * (mass - 1))
    const sunlight = solar * (1 + 0.7 * (1 - up) + solarGlow(dot(ray, sun)))
    const moonGlow = (lunar?.(ray, mass) ?? 0) * eclipseLight
    const total = airglow + urban + sunlight + moonGlow + aurora
    return {
      skyMag: -2.5 * Math.log10(total / ZERO_LUMINANCE),
      limit: limit ?? stellarLimit(total) + REFERENCE_K - k + sensitivity,
      moonFraction: moonGlow / total,
      sunFraction: sunlight / total,
      artificialFraction: urban / total,
      auroraFraction: aurora / total,
    }
  }

  // Without scattered sunlight or moonlight the physical background is
  // determined entirely by altitude, zenith brightness and extinction.
  const clearAltitudeOnly = solar === 0 && lunar === null
  const altitudeOnly = clearAltitudeOnly && !conditions.aurora
  const clearSample = (direction: Horizontal) => background(direction, 0)
  function sample(direction: Horizontal, utcMs = sky.utcMs) {
    const field = conditions.aurora && auroraPair(conditions.aurora, sky.site, utcMs, k)
    return background(direction, field ? auroralLuminance(field, direction) : 0)
  }
  return {
    sky,
    air,
    conditions,
    moon,
    eclipse,
    eclipseLight,
    altitudeOnly,
    clearSample,
    clearAltitudeOnly,
    get zenith() {
      return sample({ azimuthDeg: 0, altitudeDeg: 90 })
    },
    sample,
  }
}

export type Environment = ReturnType<typeof clearEnvironment> & { readonly clouds?: CloudContext }

/** Sky positions may share a whole-second snapshot while every weather
 * query follows its own fractional UTC. Keep the clear reference separate
 * for callers that already apply weather along the path to a source. */
export function environment(
  sky: SkySnapshot,
  settings: ObservingConditions = defaultConditions,
  utcMs = sky.utcMs,
): Environment {
  if (!settings.weather) return clearEnvironment(sky, settings)
  const { weather, ...rest } = settings
  return cloudEnvironment(clearEnvironment(sky, rest), weather, utcMs)
}
