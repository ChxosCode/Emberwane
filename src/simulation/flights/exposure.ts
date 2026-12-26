import { beamFraction, type DirectBeam } from './transmission'
import type { Vec3 } from '../../astronomy/vector'
import { magnitude } from '../../astronomy/vector'
import { DEG, enuToHorizontal } from '../../astronomy/frames'
import { redden, type EmissionModel, type RGB } from '../emission'
import type { EmissionSource } from '../emission/composition'
import { previousUtc } from '../solutions/interpolation'
import type { FlightSolution, MotionSolution } from '../solutions'
import type { Obstruction } from '../visibility/sightings'
import { extinctionMag, transmission } from '../visibility/atmosphere'
import { intensityAt, positionAt, type Flight } from './model'
import { receivedIntensity, type FlightObserver } from './observer'
import type { AppearanceSettings, ExposureSettings } from '../appearance'
import { integrateShutter, LIGHT_HISTORY_MS, terrainSliceEnd, type ShutterTrack } from './shutter'

// Virtual shutter and immediate wake are in *simulation* milliseconds.
// Render a direct sample at any UTC. No dependence on previous display frames.
export const SHUTTER_MS = 50
export { LIGHT_HISTORY_MS }
const DECAY_MS = 32
const WAKE_FRACTION = 0.12

/** Spectral samples carry received linear RGB at unit luminance. Absence
 * of a color leaves the original head and wake tints to the renderer. */
export type LightSample = (
  enuKm: Vec3,
  head: number,
  wake: number,
  source: number,
  color?: RGB,
  /** Start and end of the same continuous interval, in chronological order. */
  startEnu?: Vec3,
  endEnu?: Vec3,
  /** Physical midpoint before the optional moving-camera transform. */
  physicalEnu?: Vec3,
) => void

export type SkyFlight = Flight | MotionSolution | FlightSolution

export interface FlightExposure {
  readonly observer: FlightObserver
  readonly flights: readonly SkyFlight[]
  readonly selected?: FlightSolution | null
  readonly emission?: EmissionModel | undefined
  readonly eventEmission?: ((id: string) => EmissionSource | null | undefined) | undefined
  readonly eventOptics?:
    | ((
        id: string,
      ) => Pick<AppearanceSettings, 'optics' | 'glare' | 'corePx' | 'envelope'> | null | undefined)
    | undefined
  readonly emissionFor?: (populationId: string) => EmissionModel | undefined
  /** Undefined inherits the sky. Explicit null uses Classic for the selected ID. */
  readonly selectedEmission?: EmissionSource | null | undefined
  readonly appearance?: AppearanceSettings | undefined
  /** Test physical source directions before tracking and optical spreading. */
  readonly blocked?: Obstruction | undefined
  readonly directBeam?: DirectBeam | undefined
  readonly utcMs: number
}

/** The selected ID replaces its entire background history. Its own light
 * can outlast the background query or precede the empirical onset. */
export function integrateFrame(
  {
    observer,
    flights,
    selected,
    utcMs,
    emission,
    emissionFor,
    eventEmission,
    selectedEmission = selected && emissionFor
      ? emissionFor(selected.entry.populationId)
      : emission,
    appearance,
    blocked,
    directBeam,
  }: FlightExposure,
  emit: LightSample,
  extinction = 0,
) {
  let pending = selected
  const exposure = appearance?.exposure
  // The tracking experiment applies to the inspected flight only.
  const background = exposure?.tracking ? { ...exposure, tracking: false } : exposure
  function drawSelected(solution: FlightSolution) {
    integrateFlight(
      solution,
      observer,
      utcMs,
      emit,
      extinction,
      selectedEmission,
      exposure,
      undefined,
      blocked,
      directBeam,
    )
  }
  for (const flight of flights) {
    if (flight.entry.id === selected?.entry.id) {
      if (pending) drawSelected(pending)
      pending = null
    } else {
      const color = eventEmission?.(flight.entry.id)
      integrateFlight(
        flight,
        observer,
        utcMs,
        emit,
        extinction,
        color !== undefined
          ? color
          : emissionFor
            ? emissionFor(flight.entry.populationId)
            : emission,
        background,
        undefined,
        blocked,
        directBeam,
      )
    }
  }
  if (pending) drawSelected(pending)
}

/** Each branch intersects at most one extra partial millisecond. Count only
 * tracks that can contribute, including terminated tracks with a live wake.
 * This initial allocation estimate excludes extra subdivisions at terrain
 * boundaries and during rapidly changing light. Both buffers grow on demand. */
export function exposureCapacity({ flights, selected, utcMs, appearance }: FlightExposure) {
  let required = 0
  const shutter = appearance?.exposure
  const span =
    !shutter || (shutter.shutterMs && shutter.wake) ? LIGHT_HISTORY_MS : shutter.shutterMs
  function add(flight: SkyFlight | FlightSolution) {
    if ('sampleMotion' in flight && flight.system) {
      for (const branch of flight.system.branches) {
        const youngest = Math.max(0, utcMs - branch.endMs)
        const oldest = Math.min(span, utcMs - branch.startMs)
        if (!span && branch.startMs <= utcMs && utcMs <= branch.endMs) required++
        else if (oldest > youngest) required += Math.ceil(oldest) - Math.floor(youngest)
      }
    } else required += Math.ceil(span) + 1
  }
  for (const flight of flights) add(flight)
  if (selected) add(selected)
  return required
}

/** Midpoint quadrature for changing emission, with exact shutter and decay
 * weights per slice. Clipping partial intervals prevents light before onset. */
export function integrateFlight(
  flight: SkyFlight | FlightSolution,
  observer: FlightObserver,
  utcMs: number,
  emit: LightSample,
  extinction = 0,
  emission?: EmissionSource | null,
  exposure?: ExposureSettings,
  trackingReference?: FlightSolution,
  blocked?: Obstruction,
  directBeam?: DirectBeam,
) {
  const entryKmS = flight.entry.relativeKmS
  if (emission && 'entryId' in emission && emission.entryId !== flight.entry.id)
    throw new RangeError('Material emission belongs to another entry')
  if (exposure) {
    integrateShutter(
      flight,
      observer,
      utcMs,
      emit,
      extinction,
      emission,
      exposure,
      trackingReference,
      blocked,
      directBeam,
    )
    return
  }
  // Retain the fixed-grid kernel for legacy studies that omit exposure.
  if ('sampleMotion' in flight && flight.system) {
    // Components already include multiplicity. Never draw the aggregate on
    // top of them. Even a retired parent owns the history before a split.
    for (const branch of flight.system.branches) {
      if (branch.startMs < utcMs && branch.endMs > utcMs - LIGHT_HISTORY_MS)
        integrateTrack(
          branch,
          branch.startMs,
          observer,
          utcMs,
          emit,
          extinction,
          entryKmS,
          emission,
          branch.id,
          blocked,
          directBeam,
        )
    }
  } else {
    const id = 'branchId' in flight ? flight.branchId : undefined
    integrateTrack(
      flight,
      flight.onsetMs,
      observer,
      utcMs,
      emit,
      extinction,
      entryKmS,
      emission,
      id,
      blocked,
      directBeam,
    )
  }
}

function integrateTrack(
  flight: ShutterTrack,
  onsetMs: number,
  observer: FlightObserver,
  utcMs: number,
  emit: LightSample,
  extinction: number,
  entryKmS: number,
  emission?: EmissionSource | null,
  branchId?: string,
  blocked?: Obstruction,
  directBeam?: DirectBeam,
) {
  const youngest = Math.max(0, utcMs - flight.endMs)
  const oldest = Math.min(LIGHT_HISTORY_MS, utcMs - onsetMs)
  if (oldest <= youngest) return
  const clip = terrainSliceEnd(flight, observer, utcMs, youngest, oldest, blocked)
  for (let age = youngest, next = youngest; age < oldest; age = next) {
    next = Math.min(oldest, Math.floor(age) + 1)
    if (clip) next = clip(age, next)
    let at = utcMs - (age + next) / 2
    let position: Vec3
    let intensity: number
    let speed = entryKmS
    if ('sampleMotion' in flight) {
      // Rounding a sub-microsecond slice around an absolute UTC can land
      // exactly on a retired parent's open end. Preserve its left limit.
      let state = flight.sampleMotion(at)
      if (!state && at === flight.endMs) {
        // Sample both the motion and the inventory on the same side.
        at = previousUtc(at)
        state = flight.sampleMotion(at)
      }
      if (!state || !state.intensity) continue
      position = state.position
      intensity = state.intensity
      if (emission && 'color' in emission) speed = magnitude(state.velocity)
    } else {
      position = positionAt(flight, at)
      intensity = intensityAt(flight, at)
    }
    const { enu, occluded } = observer.direction(position)
    if (!occluded && !blocked?.(enuToHorizontal(enu))) {
      const rangeKm = magnitude(enu)
      const altitudeDeg = Math.asin(Math.max(-1, Math.min(1, enu.z / rangeKm))) / DEG
      const loss = extinction === 0 ? 0 : extinctionMag(altitudeDeg, extinction)
      const attenuation = loss === 0 ? 1 : transmission(loss)
      const beam = directBeam ? beamFraction(directBeam, enu, at) : 1
      if (beam === 0) continue
      const flux = receivedIntensity(intensity, rangeKm) * attenuation * beam
      // Emission is shared between the head and a fainter, short-lived wake.
      // The shutter has a linear taper toward its oldest point.
      const weight =
        age < SHUTTER_MS ? ((next - age) * (2 - (age + next) / SHUTTER_MS)) / SHUTTER_MS : 0
      const decay = Math.exp(-age / DECAY_MS) - Math.exp(-next / DECAY_MS)
      // The wake keeps this branch's color at the time of emission. A
      // later transfer or change of speed cannot tint earlier light.
      const color = emission
        ? redden(
            'colorAt' in emission
              ? emission.colorAt(at, branchId)
              : emission.color(speed, entryKmS),
            loss,
          )
        : undefined
      emit(enu, flux * weight * (1 - WAKE_FRACTION), flux * decay * WAKE_FRACTION, flux, color)
    }
  }
}
