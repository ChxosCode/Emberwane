import { ecefToGeodetic, rayEllipsoidInterval } from '../../astronomy/earth'
import { magnitude, type Vec3 } from '../../astronomy/vector'
import type { Entry } from '../arrivals'
import { physicalKey } from '../arrivals/identity'
import { randomStream } from '../arrivals/sampling'
import { lightProfile, geminidCalibration } from './calibration'
import {
  assertEntryShower,
  geminidShower,
  empiricalCalibration,
  type ShowerDefinition,
} from '../showers'

export { MIN_HEIGHT_KM, MAX_HEIGHT_KM } from './calibration'

/** Conservative bound from the 120 km entry shell to extinction, including
 * the outgoing branch of a grazer. Derivation in docs/flight-model.md. */
export const MAX_FLIGHT_KM = geminidCalibration.maxFlightKm
// Energy guard only. See the instrument choice and assumptions in flight-model.md.
const ZERO_MAGNITUDE_W = 1210
const MAX_RADIATED_FRACTION = 0.05

export interface Flight {
  readonly entry: Entry
  /** Absolute UTC timestamps in milliseconds. */
  readonly onsetMs: number
  readonly peakMs: number
  readonly endMs: number
  /** Heights above the WGS 84 ellipsoid in km, using 2A's expanded axes. */
  readonly beginHeightKm: number
  readonly peakHeightKm: number
  readonly endHeightKm: number
  readonly peakMagnitude: number
  readonly peakIntensity: number
  readonly risePower: number
  readonly fallPower: number
  readonly grazing: boolean
}

/** Dimensionless linear intensity relative to magnitude zero at 100 km. */
export function intensityFromMagnitude(mag: number) {
  return 10 ** (-0.4 * mag)
}

/** Darkness has magnitude +Infinity. */
export function magnitudeFromIntensity(intensity: number) {
  if (!(intensity >= 0)) throw new RangeError('Intensity must be nonnegative')
  return intensity === 1 ? 0 : -2.5 * Math.log10(intensity)
}

function along(entry: Entry, seconds: number): Vec3 {
  const { positionEcefKm: p, velocityEcefKmS: v } = entry
  return { x: p.x + v.x * seconds, y: p.y + v.y * seconds, z: p.z + v.z * seconds }
}

/** Analytical position in Earth-fixed km, clamped to entry through extinction. */
export function positionAt(flight: Flight, utcMs: number): Vec3 {
  const elapsedMs = Math.max(0, Math.min(flight.endMs, utcMs) - flight.entry.utcMs)
  return along(flight.entry, elapsedMs / 1000)
}

function smoothstep(x: number) {
  return x * x * (3 - 2 * x)
}

/** A single pulse in linear intensity. Its derivatives vanish at onset,
 * peak and extinction. The two shoulders vary independently of the heights. */
export function intensityAt(flight: Flight, utcMs: number) {
  const { onsetMs, peakMs, endMs, peakIntensity, risePower, fallPower } = flight
  if (utcMs <= onsetMs || utcMs >= endMs) return 0
  const rising = utcMs < peakMs
  const t = rising ? (utcMs - onsetMs) / (peakMs - onsetMs) : (endMs - utcMs) / (endMs - peakMs)
  return peakIntensity * smoothstep(t) ** (rising ? risePower : fallPower)
}

/** One deterministic single-body pulse. The flight is dark until
 * luminous onset. Some inbound crossings never penetrate that shell. */
export function createFlight(
  entry: Entry,
  shower: ShowerDefinition = geminidShower,
): Flight | null {
  const population = assertEntryShower(shower, entry)
  const calibration = empiricalCalibration(shower, population.id)
  if (!calibration) throw new RangeError('No empirical calibration for ' + population.id)
  const speed = magnitude(entry.velocityEcefKmS)
  if (!(
    entry.massMg > 0 &&
    entry.relativeKmS > 0 &&
    speed > 0 &&
    Number.isFinite(entry.utcMs) &&
    Number.isFinite(entry.massMg) &&
    Number.isFinite(entry.relativeKmS) &&
    Number.isFinite(speed) &&
    entry.entryAngleDeg >= 0 &&
    entry.entryAngleDeg <= 90
  )) {
    throw new RangeError('Invalid entry mass, angle, speed or time')
  }
  const {
    magnitude: mag,
    begin,
    peak,
    end,
  } = lightProfile(entry, calibration, population.mass.index)
  const shell = (height: number) =>
    rayEllipsoidInterval(entry.positionEcefKm, entry.velocityEcefKmS, height)
  const onset = shell(begin)
  if (!onset || onset.nearKm === onset.farKm) return null
  const maximum = shell(peak)
  const terminal = shell(end)
  // A grazing crossing that misses the extinction shell fades by the
  // outward onset-shell crossing. If it misses the peak shell too, its
  // closest approach limits both the peak depth and the available light.
  const peakKm = maximum?.nearKm ?? (onset.nearKm + onset.farKm) / 2
  const peakHeightKm = maximum
    ? peak
    : ecefToGeodetic(along(entry, peakKm / speed)).elevationM / 1000
  const penetration = Math.min(1, Math.max(0, (begin - peakHeightKm) / (begin - peak)))
  const timeAt = (distance: number) => entry.utcMs + (distance / speed) * 1000
  const onsetMs = timeAt(onset.nearKm)
  const peakMs = timeAt(peakKm)
  const endMs = timeAt(terminal?.nearKm ?? onset.farKm)
  if (!(onsetMs < peakMs && peakMs < endMs && penetration > 0)) return null

  // Conservative energy guard for long grazers. Each smoothstep shoulder
  // with exponent >=1 integrates to at most half its duration.
  // The factors converting mg to kg and (km/s)² to (m/s)² cancel.
  const kineticJ = 0.5 * entry.massMg * speed ** 2
  const maxIntensity =
    (MAX_RADIATED_FRACTION * kineticJ * 2) / (ZERO_MAGNITUDE_W * ((endMs - onsetMs) / 1000))
  const peakIntensity = Math.min(
    maxIntensity,
    intensityFromMagnitude(mag) * smoothstep(penetration),
  )
  const shape = randomStream(physicalKey(entry), 'shape-v1')
  return {
    entry,
    onsetMs,
    peakMs,
    endMs,
    beginHeightKm: begin,
    peakHeightKm,
    endHeightKm: terminal ? end : begin,
    peakIntensity,
    peakMagnitude: magnitudeFromIntensity(peakIntensity),
    risePower: 1 + shape() * 1.8,
    fallPower: 1 + shape() * 1.8,
    grazing: !terminal,
  }
}
