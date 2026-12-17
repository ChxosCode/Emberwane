import { landscapes, defaultLandscape, type LandscapeId } from '../landscapes/registry'
import type { Horizontal } from '../astronomy/frames'
import type { ExposureSettings } from '../simulation/appearance'
import type { EmissionSource } from '../simulation/emission/composition'
import type { FlightObserver } from '../simulation/flights/observer'
import { createFlashField, sampleFlash, type FlashSettings } from '../simulation/illumination'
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
      (!k && !landscape && !collectBeams) ||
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
    )
    if (!sample.sources.length) return null
    grid ??= createFlashField()
    const field = grid(sample.sources, settings, k, env.sky.site.elevationM)
    if (!landscape) return { field, beams, light: null }
    surfaces ??= createSurfaceModel()
    return { field, beams, light: surfaces.lighting(beams, field, env, blocked) }
  }
}
