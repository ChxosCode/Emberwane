import type { Horizontal } from '../astronomy/frames'
import type { EmissionSource } from '../simulation/emission/composition'
import type { FlightObserver } from '../simulation/flights/observer'
import { sampleFlash, type FlashSettings } from '../simulation/illumination'
import { clusters } from '../simulation/illumination/field'
import { skyAccumulator } from '../simulation/surfaces/skyPath'
import type { FlightSolution } from '../simulation/solutions'
import {
  createSurfaceModel,
  measureSurface,
  surfaceNormal,
  type SurfaceBeam,
  type SurfaceReading,
  type SurfaceSettings,
} from '../simulation/surfaces'
import type { Environment } from '../simulation/visibility/environment'
import { terrainBlocks, type Terrain } from './terrain'

export interface SurfaceReference {
  readonly settings: SurfaceSettings
  readonly env: Environment
  readonly emission?: EmissionSource | null
}

const model = createSurfaceModel()

/** Scalar graph and instantaneous readings at an explicitly oriented local
 * surface. The ambient environment is held fixed for a whole comparison. */
export function createSurfaceProbe(
  solution: FlightSolution,
  observer: FlightObserver,
  terrain: Terrain,
  settings: FlashSettings,
  extinction: number,
  elevationM: number,
  reference: SurfaceReference,
) {
  const blocked = (d: Horizontal) => terrainBlocks(terrain, d)
  const baseline = model.lighting([], null, reference.env, blocked)
  const clouds = reference.env.clouds
  const normal = surfaceNormal(reference.settings)
  const scattered = new Float32Array(baseline.scattered.length)
  const accumulate = skyAccumulator(solution, observer, settings, extinction, elevationM)
  return function at(utcMs: number): SurfaceReading {
    const beams: SurfaceBeam[] = []
    const sample = sampleFlash(
      solution,
      utcMs,
      observer,
      settings,
      extinction,
      undefined,
      reference.emission,
      blocked,
      (b) => beams.push(b),
      clouds?.optics.beam,
    )
    scattered.fill(0)
    if (extinction && reference.settings.skyExposure) {
      for (const source of sample.sources) accumulate(scattered, source)
    }
    if (clouds?.mode === 'integrated' && reference.settings.skyExposure && sample.sources.length) {
      // Match the eye's hemispheric estimate on this plane. Its projected
      // contribution is already cosine-weighted, so use the constant term.
      const sources = clusters(sample.sources)
      const bank = clouds.flashLux(sources, clouds.weather, utcMs, normal, extinction)
      for (let i = 0; i < scattered.length; i++) scattered[i] = scattered[i]! * bank.airPass
      const power = sources.reduce((sum, s) => sum + s.lux100, 0)
      if (power > 0) {
        for (const s of sources)
          for (let c = 0; c < 3; c++)
            scattered[c] = scattered[c]! + ((bank.extraLux * s.lux100) / power) * s.color[c]!
        scattered[3] = scattered[3]! + bank.extraLux
      }
    }
    return measureSurface({ ...baseline, beams, scattered }, reference.settings)
  }
}
