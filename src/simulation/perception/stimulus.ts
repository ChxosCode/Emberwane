import { DEG, horizontalToEnu, type Horizontal } from '../../astronomy/frames'
import { dot, type Vec3 } from '../../astronomy/vector'
import { cloudDirection, cloudExtinctionMag } from '../clouds/direct'
import type { FlightObserver } from '../flights/observer'
import {
  sampleFlash,
  type FlashSettings,
  type FlashSource,
  type SurfaceBeam,
} from '../illumination'
import { atmosphere, emitter, scatter, sightLine } from '../illumination/scattering'
import type { FlightSolution } from '../solutions'
import { createSurfaceModel, directLight, evaluateSky } from '../surfaces'
import { skyAccumulator } from '../surfaces/skyPath'
import { extinctionMag } from '../visibility/atmosphere'
import { luminance, stellarLimit, type Environment } from '../visibility/environment'
import type { PerceptionSettings } from './types'

/** Catalog V limit on this ray, including differential extinction just once. */
export function baselineLimit(
  direction: Horizontal,
  env: Environment,
  sky = env.sample(direction),
  utcMs = env.clouds?.utcMs ?? env.sky.utcMs,
) {
  const k = env.conditions.extinction
  const base = sky.limit - (extinctionMag(direction.altitudeDeg, k) - k)
  if (!env.clouds || direction.altitudeDeg < 0) return base
  const ray = cloudDirection(horizontalToEnu(direction))
  return base - cloudExtinctionMag(env.clouds.optics.depth(ray, utcMs))
}

/** Use a differential loss to preserve the observer's baseline override. */
export function contrastLossMag(backgroundCdM2: number, addedCdM2: number) {
  if (!addedCdM2) return 0
  return Math.max(0, stellarLimit(backgroundCdM2) - stellarLimit(backgroundCdM2 + addedCdM2))
}

/** Stiles–Holladay proxy, illuminance in the gaze-facing plane. Hold the
 * 1° value in the core and fade out between 25° and 30°. The bounds are
 * modeling choices to avoid an infinite response and an abrupt outer edge. */
export function veilingLuminance(beams: readonly SurfaceBeam[], toward: Vec3) {
  let veil = 0
  for (const beam of beams) {
    if (beam.blocked) continue
    const cosine = Math.min(1, dot(beam.direction, toward))
    if (cosine <= Math.cos(30 * DEG)) continue
    const angle = Math.acos(cosine) / DEG
    const weight = Math.min(1, (30 - angle) / 5)
    veil += (10 * beam.normalLux * cosine * weight) / Math.max(1, angle * angle)
  }
  return veil
}

export interface Stimulus {
  readonly directLux: number
  readonly scatteredLux: number
  readonly glareCdM2: number
  readonly scatterCdM2: number
  readonly separationDeg: number | null
}

export const dark: Stimulus = {
  directLux: 0,
  scatteredLux: 0,
  glareCdM2: 0,
  scatterCdM2: 0,
  separationDeg: null,
}

/** The physical drive is a projected hemisphere in lux. The veil and the
 * local background are line-of-sight luminances and affect contrast only. */
export function createStimulus(
  solution: FlightSolution,
  observer: FlightObserver,
  env: Environment,
  flash: FlashSettings,
  settings: PerceptionSettings,
  blocked?: (d: Horizontal) => boolean,
  companions: readonly FlightSolution[] = [],
) {
  const { gaze } = settings
  const k = env.conditions.extinction
  const normal = horizontalToEnu(gaze)
  const ambient = createSurfaceModel().lighting([], null, env, blocked)
  const ambientLux =
    evaluateSky(ambient.ambient, normal)[3] + directLight(ambient.daylight, normal)[3]
  const sky = env.sample(gaze)
  const elevationM = env.sky.site.elevationM
  const local = atmosphere(flash, k, elevationM)
  const path = !k || blocked?.(gaze) ? null : sightLine(local, gaze.altitudeDeg)
  const tracks = [solution, ...companions].map((track) => ({
    track,
    accumulate: skyAccumulator(track, observer, flash, k, elevationM),
  }))
  const coefficients = new Float32Array(ambient.ambient.length)
  const beams: SurfaceBeam[] = []
  const sources: FlashSource[] = []
  const clouds = env.clouds
  const accept = (beam: SurfaceBeam) => beams.push(beam)

  function at(utcMs: number): Stimulus {
    beams.length = 0
    sources.length = 0
    coefficients.fill(0)
    let scatterCdM2 = 0
    let separationDeg: number | null = null
    // Add simultaneous emitters before evaluating the eye response. The
    // direct beam loses light once. Intrinsic emitters still reach clouds.
    for (const { track, accumulate } of tracks) {
      if (utcMs < track.entry.utcMs || utcMs > track.endMs) continue
      const sample = sampleFlash(
        track,
        utcMs,
        observer,
        flash,
        k,
        undefined,
        null,
        blocked,
        accept,
        clouds?.optics.beam,
      )
      if (sample.direction) {
        const angle =
          Math.acos(Math.max(-1, Math.min(1, dot(normal, horizontalToEnu(sample.direction))))) / DEG
        separationDeg = Math.min(separationDeg ?? Infinity, angle)
      }
      for (const src of sample.sources) {
        sources.push(src)
        if (!k) continue
        accumulate(coefficients, src)
        if (path) scatterCdM2 += scatter(local, emitter(local, src), path, dot(normal, src.enu))
      }
    }
    if (!sources.length) return dark
    const directLux = directLight(beams, normal)[3]
    const glareCdM2 = settings.glare ? veilingLuminance(beams, normal) : 0
    let scatteredLux = k ? evaluateSky(coefficients, normal)[3] : 0
    if (clouds?.mode === 'integrated') {
      const diffuse = clouds.flashLux(sources, clouds.weather, utcMs, normal, k)
      scatteredLux = scatteredLux * diffuse.airPass + diffuse.extraLux
      if (!blocked?.(gaze)) {
        const veil = clouds.scatter(sources, clouds.weather, utcMs, gaze, k)
        scatterCdM2 = scatterCdM2 * veil.airPass + veil.extraCdM2
      }
    }
    return { directLux, scatteredLux, glareCdM2, scatterCdM2, separationDeg }
  }
  return {
    ambientLux,
    baselineLimitMag: baselineLimit(gaze, env, sky),
    backgroundCdM2: luminance(sky.skyMag),
    at,
  }
}
