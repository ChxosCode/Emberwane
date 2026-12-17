// Offline Henych et al. validation only. See docs/observed-thermal.md.
import { WGS84 } from '../../astronomy/earth'
import { DEG } from '../../astronomy/frames'
import { ENTRY_KM } from '../arrivals'
import type { EntryInput } from './path'

export interface ObservedGeminid {
  readonly code: string
  readonly massMg: number
  readonly speedKmS: number
  readonly slopeDeg: number
  readonly fwhmS: number
  /** Source block ordinals within the original track and light files. */
  readonly trackStation?: readonly number[]
  readonly lightStation?: readonly number[]
  readonly track: readonly (readonly [seconds: number, distanceM: number, altitudeM: number])[]
  readonly light: readonly (readonly [seconds: number, absoluteMag: number])[]
}

/** Assume the tabulated slope applies at the first measured height.
 * The impact parameter is constant along the straight equatorial chord. */
export function comparisonEntry(event: ObservedGeminid): EntryInput {
  const { code, massMg, speedKmS, slopeDeg, track } = event
  const radius = WGS84.equatorialRadiusKm + ENTRY_KM
  const offset = (WGS84.equatorialRadiusKm + track[0]![2] / 1000) * Math.cos(slopeDeg * DEG)
  const tangent = offset / radius
  return {
    id: code,
    utcMs: 0, // Relative time only. No ephemeris or synthetic annual arrival.
    massMg,
    positionEcefKm: { x: radius, y: 0, z: 0 },
    velocityEcefKmS: { x: -speedKmS * Math.sqrt(1 - tangent ** 2), y: speedKmS * tangent, z: 0 },
  }
}

interface Sample {
  readonly elapsedS: number
  readonly distanceM: number
  readonly altitudeM: number
  readonly absoluteMag: number
}

const lerp = (a: number, b: number, t: number) => a + (b - a) * t

/** Linear interpolation on a sorted, possibly irregular grid, without extrapolation. */
function interpolate<T>(data: readonly T[], at: number, x: (p: T) => number, y: (p: T) => number) {
  let lo = 0,
    hi = data.length - 1
  if (hi < 0 || at < x(data[0]!) || at > x(data[hi]!)) return null
  while (hi - lo > 1) {
    const mid = (lo + hi) >>> 1
    if (x(data[mid]!) < at) lo = mid
    else hi = mid
  }
  const a = data[lo]!,
    b = data[hi]!
  if (x(a) === at) return y(a)
  return lerp(y(a), y(b), (at - x(a)) / (x(b) - x(a)))
}

function rms(errors: number[]) {
  return errors.length ? Math.sqrt(errors.reduce((sum, x) => sum + x * x, 0) / errors.length) : null
}

/** One alignment at the first measured height. No shifts to match the light
 * peaks. Compare relative lengths, equivalent to comparing lags with the
 * same entry speed. The smooth lengths in .lc are deliberately unused. */
export function compareObserved(event: ObservedGeminid, path: readonly Sample[]) {
  const { track, light } = event
  const anchorS = interpolate(
    path,
    -track[0]![2],
    (s) => -s.altitudeM,
    (s) => s.elapsedS,
  )
  if (anchorS === null) throw new RangeError('Model did not reach the observed track')
  const distanceAt = (seconds: number) =>
    interpolate(
      path,
      anchorS + seconds,
      (s) => s.elapsedS,
      (s) => s.distanceM,
    )
  const anchorM = distanceAt(0)!
  const lengthErrors: number[] = []
  for (const [t, measuredM] of track.slice(1)) {
    const distance = distanceAt(t)
    if (distance !== null && Number.isFinite(distance))
      lengthErrors.push(distance - anchorM - measuredM)
  }
  const magErrors: number[] = []
  for (const [t, mag] of light) {
    const flux = interpolate(
      path,
      anchorS + t,
      (s) => s.elapsedS,
      (s) => 10 ** (-0.4 * s.absoluteMag),
    )
    if (flux !== null && Number.isFinite(flux) && flux > 0)
      magErrors.push(-2.5 * Math.log10(flux) - mag)
  }
  const [observedPeakS, observedPeakMag] = light.reduce((a, b) => (a[1] <= b[1] ? a : b))
  const observedPeakM = interpolate(
    track,
    observedPeakS,
    (s) => s[0],
    (s) => s[2],
  )
  const peak = path.reduce((a, b) => (a.absoluteMag <= b.absoluteMag ? a : b))
  if (!Number.isFinite(peak.absoluteMag))
    throw new RangeError('Comparison requires a luminous flight')
  // A short-lived model could otherwise improve RMS by omitting the hardest
  // frames. Preserve the counts, but withhold each incomplete channel's score.
  const trackTotal = track.length - 1
  const lightTotal = light.length
  return {
    code: event.code,
    observedPeakMag,
    observedPeakM,
    modeledPeakMag: peak.absoluteMag,
    modeledPeakM: peak.altitudeM,
    peakDelayS: peak.elapsedS - anchorS - observedPeakS,
    magRms: magErrors.length === lightTotal ? rms(magErrors) : null,
    lagRmsM: lengthErrors.length === trackTotal ? rms(lengthErrors) : null,
    lightTotal,
    trackTotal,
    lightMatches: magErrors.length,
    trackMatches: lengthErrors.length,
  }
}
