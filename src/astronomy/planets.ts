import { AstroTime, Body, GeoVector, Illumination, KM_PER_AU } from 'astronomy-engine'
import { ecefToEci } from './ephemeris'
import { DEG, eciToEquatorial, enuToHorizontal, rotate, type Horizontal } from './frames'
import type { SkySnapshot } from './observation'
import type { Equatorial } from './radiant'
import { J2000_JD } from './time'
import { magnitude, subtract } from './vector'

export const planetNames = [Body.Mercury, Body.Venus, Body.Mars, Body.Jupiter, Body.Saturn] as const
export type PlanetName = (typeof planetNames)[number]

// Equatorial radii in km, excluding rings. JPL Planetary Physical Parameters.
// https://ssd.jpl.nasa.gov/planets/phys_par.html
const radii: Record<PlanetName, number> = {
  Mercury: 2440.53,
  Venus: 6051.8,
  Mars: 3396.19,
  Jupiter: 71492,
  Saturn: 60268,
}

export interface PlanetReading extends Horizontal, Equatorial {
  readonly name: PlanetName
  readonly distanceKm: number
  readonly heliocentricKm: number
  readonly diameterDeg: number
  /** Earth-based illumination. Magnitude is apparent visual before local extinction. */
  readonly magnitude: number
  readonly phaseDeg: number
  readonly fraction: number
}

// A renderer already looks one second ahead for interpolation. Reuse that
// endpoint for the guide and disk clearances when the next snapshot becomes
// current. Immutable site identity keeps different observers independent.
const endpoints = new WeakMap<SkySnapshot['site'], Map<number, readonly PlanetReading[]>>()
export function displayPlanets(sky: SkySnapshot) {
  let samples = endpoints.get(sky.site)
  if (!samples) {
    samples = new Map()
    endpoints.set(sky.site, samples)
  }
  const known = samples.get(sky.utcMs)
  if (known) {
    // A rewind can reuse the older endpoint and replace its successor.
    if (samples.size === 2 && samples.keys().next().value === sky.utcMs) {
      samples.delete(sky.utcMs)
      samples.set(sky.utcMs, known)
    }
    return known
  }
  const readings = planetsAt(sky)
  if (samples.size === 2) samples.delete(samples.keys().next().value!)
  samples.set(sky.utcMs, readings)
  return readings
}

/** Airless directions relative to the actual site. Kept outside observeAt so
 * meteor workers and visibility queries never need to run planet calculations. */
export function planetsAt(sky: SkySnapshot): readonly PlanetReading[] {
  const time = AstroTime.FromTerrestrialTime(sky.jdTt - J2000_JD)
  const site = ecefToEci(sky.observerEcefKm, sky)
  return planetNames.map((name) => {
    // GeoVector supplies light travel time and aberration in J2000 axes.
    const { x, y, z } = GeoVector(name, time, true)
    const ray = subtract({ x: x * KM_PER_AU, y: y * KM_PER_AU, z: z * KM_PER_AU }, site)
    const distanceKm = magnitude(ray)
    const light = Illumination(name, time)
    return {
      name,
      ...eciToEquatorial(ray),
      ...enuToHorizontal(rotate(ray, sky.eciToEnu)),
      distanceKm,
      heliocentricKm: light.helio_dist * KM_PER_AU,
      diameterDeg: (2 * Math.asin(radii[name] / distanceKm)) / DEG,
      magnitude: light.mag,
      phaseDeg: light.phase_angle,
      fraction: light.phase_fraction,
    }
  })
}
