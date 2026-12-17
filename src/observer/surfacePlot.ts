import type { Horizontal } from '../astronomy/frames'
import type { EmissionSource } from '../simulation/emission/composition'
import type { FlightObserver } from '../simulation/flights/observer'
import { sampleFlash, type FlashSettings } from '../simulation/illumination'
import { skyAccumulator } from '../simulation/surfaces/skyPath'
import type { FlightSolution } from '../simulation/solutions'
import {
  createSurfaceModel,
  measureSurface,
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
    )
    scattered.fill(0)
    if (extinction && reference.settings.skyExposure) {
      for (const source of sample.sources) accumulate(scattered, source)
    }
    return measureSurface({ ...baseline, beams, scattered }, reference.settings)
  }
}
