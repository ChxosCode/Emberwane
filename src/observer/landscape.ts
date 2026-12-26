import { createCloudFlashField } from '../simulation/illumination/cloudFlash'
import { clusters } from '../simulation/illumination/field'
import { flashForAir } from '../simulation/optics/profile'
import { landscapes, defaultLandscape, type LandscapeId } from '../landscapes/registry'
import type { Horizontal } from '../astronomy/frames'
import type { AppliedMeteor } from './authoredSky'
import type { LandscapeLight } from '../renderer/landscape'
import { exposurePresets, type ExposureSettings } from '../simulation/appearance'
import type { EmissionSource } from '../simulation/emission/composition'
import type { FlightObserver } from '../simulation/flights/observer'
import {
  createEventField,
  createFlashField,
  defaultFlash,
  sampleFlash,
  type FlashField,
  type FlashSource,
  type FlashSettings,
} from '../simulation/illumination'
import type { FlightSolution } from '../simulation/solutions'
import { createSurfaceModel, type SurfaceBeam } from '../simulation/surfaces'
import type { Environment } from '../simulation/visibility/environment'
import { wrap, type View } from './view'
import type { FlightInspection } from './useFlightInspection'

// Explicit ground framing faces away from the source. Switching landscapes
// or quality tiers leaves the user's actual camera untouched.
export function landscapeView(source: Horizontal | null, id: LandscapeId = defaultLandscape): View {
  const { azimuth, altitude, fov } = landscapes[id].framing
  return { azimuth: source ? wrap(source.azimuthDeg + 180) : azimuth, altitude, fov }
}

/** A camera-only comparison. Either control can restore the original framing. */
export function toggleLandscapeView(
  ui: Pick<FlightInspection, 'landscapeBookmark' | 'paths' | 'follow'>,
  view: View,
  direction: Horizontal | null,
  id: LandscapeId,
) {
  const saved = ui.landscapeBookmark
  if (saved) {
    Object.assign(view, saved.view)
    ui.paths = saved.paths
    ui.follow = saved.follow
    ui.landscapeBookmark = null
  } else {
    ui.landscapeBookmark = { view: { ...view }, follow: ui.follow, paths: ui.paths }
    ui.follow = ui.paths = false
    Object.assign(view, landscapeView(direction, id))
  }
}

/** The sky and the panorama share the same shutter integral, never the
 * camera projection. Keep beam and sky transmission independent. */
export function createSceneLighting() {
  let grid: ReturnType<typeof createFlashField> | undefined
  let bank: ReturnType<typeof createCloudFlashField> | undefined
  let surfaces: ReturnType<typeof createSurfaceModel> | undefined
  return (
    solution: FlightSolution,
    utcMs: number,
    observer: FlightObserver,
    env: Environment,
    settings: FlashSettings,
    exposure: ExposureSettings,
    emission: EmissionSource | null,
    blocked: (dir: Horizontal) => boolean,
    landscape: boolean,
    collectBeams = false,
  ) => {
    const k = env.conditions.extinction
    if (
      settings.mode === 'off' ||
      (!k && !landscape && !collectBeams && !env.clouds) ||
      utcMs < solution.onsetMs ||
      utcMs > solution.endMs + exposure.shutterMs
    )
      return null
    const beams: SurfaceBeam[] = []
    const sample = sampleFlash(
      solution,
      utcMs,
      observer,
      settings,
      k,
      exposure,
      emission,
      blocked,
      landscape || collectBeams ? (beam) => beams.push(beam) : undefined,
      env.clouds?.optics.beam,
    )
    if (!sample.sources.length) return null
    grid ??= createFlashField()
    const field = grid(sample.sources, settings, k, env.sky.site.elevationM)
    // The sky renders air behind the bank. Instruments and the ground read
    // the emergent light, with cloud opacity applied exactly once.
    const scatter =
      env.clouds &&
      (bank ??= createCloudFlashField())(
        clusters(sample.sources),
        env.clouds.weather,
        utcMs,
        k,
        field,
      )
    const gain = settings.mode === 'inspect' ? settings.gain : 1
    const cloud = scatter ? { ...scatter.cloud, gain } : null
    const combined = scatter ? { ...scatter.combined, gain } : field
    const light = landscape
      ? (surfaces ??= createSurfaceModel()).lighting(beams, combined, env, blocked)
      : null
    return { field, beams, light, cloud, combined }
  }
}

const normalFlash = { ...defaultFlash, mode: 'physical' } as const
const shutter = exposurePresets.observation

/** The ordinary sky only receives applied whole events. A single shutter
 * supplies both terrain beams and the atmosphere, including off-camera rays.
 * Like the inspection grid, the field is borrowed until the next sample. */
export function createObservationLighting() {
  let grid: ReturnType<typeof createEventField> | undefined
  let surfaces: ReturnType<typeof createSurfaceModel> | undefined
  return (
    events: readonly Pick<AppliedMeteor, 'solution' | 'emission'>[],
    utcMs: number,
    observer: FlightObserver,
    env: Environment,
    blocked: (dir: Horizontal) => boolean,
  ): { field: FlashField | null; landscape: LandscapeLight } | null => {
    const sources: (readonly FlashSource[])[] = []
    const beams: SurfaceBeam[] = []
    const k = env.conditions.extinction
    const physical = flashForAir(normalFlash, env.air)
    for (const { solution, emission } of events) {
      if (
        !solution.light.peak ||
        utcMs < solution.onsetMs ||
        utcMs >= solution.endMs + shutter.shutterMs
      )
        continue
      const sample = sampleFlash(
        solution,
        utcMs,
        observer,
        physical,
        k,
        shutter,
        emission,
        blocked,
        (beam) => beams.push(beam),
      )
      if (sample.sources.length) sources.push(sample.sources)
    }
    if (!sources.length || (!k && !beams.length)) return null
    grid ??= createEventField()
    surfaces ??= createSurfaceModel()
    const field = grid(sources, physical, k, env.sky.site.elevationM)
    const light = surfaces.lighting(beams, field, env, blocked)
    return { field, landscape: { light, mode: 'both', gain: 1, multiple: sources.length > 1 } }
  }
}
