import {
  earthOccludes,
  ecefDirectionToEnu,
  ecefToGeodetic,
  geodeticToEcef,
  type ObserverSite,
} from '../../astronomy/earth'
import { DEG, enuToHorizontal, type Horizontal } from '../../astronomy/frames'
import { dot, magnitude, subtract, type Vec3 } from '../../astronomy/vector'
import type { FlightSystem } from '../fragmentation/types'
import type { FlightSample, FlightSolution, MotionSample, MotionSolution } from '../solutions'
import { extinctionMag, transmission } from '../visibility/atmosphere'
import { intensityAt, magnitudeFromIntensity, positionAt, type Flight } from './model'

/** Relative flux for an unobstructed line of sight. Meteor magnitudes use 100 km. */
export function receivedIntensity(intrinsic: number, rangeKm: number) {
  if (!(rangeKm > 0)) throw new RangeError('Observer range must be positive')
  return intrinsic * (100 / rangeKm) ** 2
}

export function angularSpeedDegS(position: Vec3, velocity: Vec3) {
  // |r × v| / |r|², stable even for motion nearly along the line of sight.
  const { x, y, z } = position
  const { x: u, y: v, z: w } = velocity
  return Math.hypot(y * w - z * v, z * u - x * w, x * v - y * u) / (x * x + y * y + z * z) / DEG
}

export function flightObserver(site: ObserverSite) {
  const origin = geodeticToEcef(site)
  // The reference ellipsoid has no topography. An observer in a depression
  // must not be treated as looking through solid rock in every direction.
  const horizon = site.elevationM < 0 ? geodeticToEcef({ ...site, elevationM: 0 }) : origin
  function direction(position: Vec3) {
    const enu = ecefDirectionToEnu(subtract(position, origin), site)
    const occluded = enu.z < 0 && earthOccludes(horizon, position)
    return { enu, occluded }
  }

  function reading(
    position: Vec3,
    velocity: Vec3,
    intrinsic: number,
    heightKm: number,
    utcMs: number,
  ) {
    const displacement = subtract(position, origin)
    const rangeKm = magnitude(displacement)
    const { enu, occluded } = direction(position)
    const received = occluded ? 0 : receivedIntensity(intrinsic, rangeKm)
    return {
      ...enuToHorizontal(enu),
      utcMs,
      position,
      rangeKm,
      occluded,
      heightKm,
      angularDegS: angularSpeedDegS(displacement, velocity),
      intrinsic,
      received,
      absoluteMag: magnitudeFromIntensity(intrinsic),
      apparentMag: magnitudeFromIntensity(received),
    }
  }

  function measure(flight: Flight, utcMs: number) {
    const position = positionAt(flight, utcMs)
    return reading(
      position,
      flight.entry.velocityEcefKmS,
      intensityAt(flight, utcMs),
      ecefToGeodetic(position).elevationM / 1000,
      utcMs,
    )
  }

  /** Reuse a current graph sample. Pass UTC for a timestamped reading. */
  function measureSample(sample: FlightSample, utcMs = 0) {
    const result = reading(
      sample.position,
      sample.velocity,
      sample.intensity,
      sample.heightKm,
      utcMs,
    )
    if (sample.components) {
      // The representative point supplies directions only. It may be below
      // the horizon while another part of this event is visible.
      result.occluded = true
      result.received = 0
      for (const motion of sample.components) {
        const { enu, occluded } = direction(motion.position)
        if (occluded) continue
        result.occluded = false
        result.received += receivedIntensity(motion.intensity, magnitude(enu))
      }
      result.apparentMag = magnitudeFromIntensity(result.received)
    }
    return result
  }

  /** No head survives the end of a solution. The exposure integral can
   * still include light emitted before the cutoff. */
  function measureSolution(solution: FlightSolution, utcMs: number) {
    const sample = solution.sample(utcMs)
    return sample && measureSample(sample, utcMs)
  }

  return { direction, measure, measureSample, measureSolution }
}

export type FlightObserver = ReturnType<typeof flightObserver>
export type FlightReading = ReturnType<FlightObserver['measure']>

type Mask = (dir: Horizontal) => boolean
type Numerical = FlightSolution | MotionSolution

/** Local entries rank by geometric intensity at each root's own peak. */
export function geometricIntensity(observer: FlightObserver, solution: Numerical, utcMs: number) {
  let sum = 0
  for (const track of solution.system?.branches ?? [solution]) {
    const state = track.sampleMotion(utcMs)
    if (!state?.intensity) continue
    const { enu, occluded } = observer.direction(state.position)
    if (!occluded) sum += receivedIntensity(state.intensity, magnitude(enu))
  }
  return sum
}

function attenuate(observer: FlightObserver, motion: MotionSample, k: number, blocked?: Mask) {
  if (!(motion.intensity > 0)) return null
  const { enu, occluded } = observer.direction(motion.position)
  if (occluded || enu.z < 0) return null
  const range = magnitude(enu)
  if (!range) return null
  const dir = enuToHorizontal(enu)
  if (blocked?.(dir)) return null
  const flux =
    receivedIntensity(motion.intensity, range) * transmission(extinctionMag(dir.altitudeDeg, k))
  return flux > 0 ? { dir, enu, range, flux } : null
}

/** Photometry of a resolved diagnostic sample, for the plot. */
export function sampleMagnitude(
  observer: FlightObserver,
  sample: FlightSample,
  k: number,
  blocked?: Mask,
) {
  let sum = 0
  for (const motion of sample.components ?? [sample])
    sum += attenuate(observer, motion, k, blocked)?.flux ?? 0
  return magnitudeFromIntensity(sum)
}

export type VisibleSource = NonNullable<ReturnType<typeof attenuate>>

/** No angular grouping here. Total received power includes every surviving
 * contribution at this UTC after its own distance, extinction and mask. */
export function receivedMagnitude(
  observer: FlightObserver,
  solution: Numerical,
  utcMs: number,
  extinction: number,
  blocked?: Mask,
) {
  let sum = 0
  for (const track of solution.system?.branches ?? [solution]) {
    const motion = track.sampleMotion(utcMs)
    if (motion) sum += attenuate(observer, motion, extinction, blocked)?.flux ?? 0
  }
  return magnitudeFromIntensity(sum)
}

export function visibleSources(
  observer: FlightObserver,
  system: FlightSystem,
  utcMs: number,
  extinction: number,
  blocked?: Mask,
) {
  const result: VisibleSource[] = []
  for (const track of system.branches) {
    if (utcMs < track.startMs || utcMs > track.endMs) continue
    const motion = track.sampleMotion(utcMs)
    if (!motion) continue
    const source = attenuate(observer, motion, extinction, blocked)
    if (source) result.push(source)
  }
  return result
}

// A small, fixed angular aperture for the experimental multi-source detection
// model. Center one on each source and keep the best contrast over the event.
// Unlike screen-space merging this does not change with zoom or resolution.
export const APERTURE_DEG = 0.1
const apertureCos = Math.cos(APERTURE_DEG * DEG)
export function apertureFlux(center: VisibleSource, sources: readonly VisibleSource[]) {
  let sum = 0
  for (const s of sources)
    if (dot(s.enu, center.enu) >= apertureCos * s.range * center.range) sum += s.flux
  return sum
}
