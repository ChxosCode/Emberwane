import type { EmpiricalCalibration } from '../showers/types'
import { DEG } from '../../astronomy/frames'
import type { Entry } from '../arrivals'
import { physicalKey } from '../arrivals/identity'
import { randomStream } from '../arrivals/sampling'

export const MIN_HEIGHT_KM = 58
export const MAX_HEIGHT_KM = 108

// GMN 2020–21 rounded medians by observed peak magnitude. The last measured
// bin has only five objects. The two outer anchors are model assumptions.
// [M, begin (km), end (km), F, end scatter (km)] — docs/flight-model.md.
const anchors = [
  [-6, 98, 62, 0.67, 7],
  [-2.43, 96.96, 74.48, 0.66, 7],
  [-0.73, 96.61, 81.85, 0.648, 3.3],
  [0.64, 96.06, 85.4, 0.587, 2],
  [2.27, 96.91, 87.82, 0.471, 1.9],
  [4.38, 97.73, 90.62, 0.514, 1.7],
  [6.5, 98.5, 93, 0.51, 1.6],
] as const

function clamp(value: number, lo: number, hi: number) {
  return Math.max(lo, Math.min(hi, value))
}

export const geminidCalibration: EmpiricalCalibration = {
  confidence: 'observational',
  description: 'Observed Geminid profiles at constant speed.',
  massMg: [0.2, 1e6],
  geocentricKmS: [30, 38],
  anchors,
  minHeightKm: MIN_HEIGHT_KM,
  maxHeightKm: MAX_HEIGHT_KM,
  minBeginKm: 88,
  maxFlightKm: 1800,
  magnitudeSigma: 0.35,
  magnitudeIntercept: 11.59,
  speedCoefficient: 8.75,
  massCoefficient: 2.25,
  slantReferenceDeg: 65,
  minAngleDeg: 15,
  beginSlopeKm: 2.8,
  endSlopeKm: 5,
  beginSigmaKm: 2.15,
  endCorrelation: 0.3,
  peakSlope: -0.04,
  peakSigma: 0.14,
}

// Center bounded triangular scatter for the differential mass index of
// this population. The limiting bias is zero for a log-uniform mass law.
function scatterTerms(calibration: EmpiricalCalibration, index: number) {
  const k = ((index - 1) * Math.LN10) / calibration.massCoefficient
  const halfWidth = calibration.magnitudeSigma * Math.sqrt(6)
  const x = (k * halfWidth) / 2
  const bias = x === 0 ? 0 : (2 * Math.log(Math.sinh(x) / x)) / k
  return { halfWidth, bias }
}

/** Vida et al. 2022, eq. 49, adapted as a peak magnitude proxy. */
export function magnitudeProxy(massMg: number, speedKmS: number, calibration = geminidCalibration) {
  return (
    calibration.magnitudeIntercept -
    calibration.speedCoefficient * Math.log10(speedKmS) -
    calibration.massCoefficient * Math.log10(massMg / 1000)
  )
}

export function geminidLightProfile(entry: Entry) {
  return lightProfile(entry, geminidCalibration, 1.7)
}

export function lightProfile(entry: Entry, calibration: EmpiricalCalibration, index: number) {
  const { anchors, minHeightKm, maxHeightKm, minBeginKm, anchorScatter, onsetRolloffKm } =
    calibration
  const { halfWidth, bias } = scatterTerms(calibration, index)
  const scatter = randomStream(physicalKey(entry), 'peak-v1')
  const magnitude =
    magnitudeProxy(entry.massMg, entry.relativeKmS, calibration) +
    bias +
    halfWidth * (scatter() - scatter())

  let upper = 1
  while (upper < anchors.length - 1 && magnitude > anchors[upper]![0]) upper++
  const left = anchors[upper - 1]!
  const right = anchors[upper]!
  const weight = clamp((magnitude - left[0]) / (right[0] - left[0]), 0, 1)
  const interpolate = (i: 1 | 2 | 3 | 4) => left[i] + weight * (right[i] - left[i])
  const residual = (i: 0 | 1 | 2, pooled: number) => {
    if (!anchorScatter) return pooled
    const lo = anchorScatter[upper - 1]![i]
    return lo + weight * (anchorScatter[upper]![i] - lo)
  }

  const random = randomStream(physicalKey(entry), 'heights-v1')
  const normal = () => Math.sqrt(-2 * Math.log(random())) * Math.cos(2 * Math.PI * random())
  // Shallower entries light and fade higher. Limit this approximation outside
  // the calibration domain rather than allowing a singularity near horizontal.
  const slant = Math.log(
    Math.sin(calibration.slantReferenceDeg * DEG) /
      Math.sin(Math.max(calibration.minAngleDeg, entry.entryAngleDeg) * DEG),
  )
  const common = normal()
  const rawBegin =
    interpolate(1) +
    calibration.beginSlopeKm * slant +
    residual(0, calibration.beginSigmaKm) * common
  // Match both value and slope at the transition. High onsets approach
  // the ceiling continuously without piling up at the entry boundary.
  const transition = maxHeightKm - (onsetRolloffKm ?? 0)
  const begin =
    onsetRolloffKm && rawBegin > transition
      ? maxHeightKm - onsetRolloffKm * Math.exp((transition - rawBegin) / onsetRolloffKm)
      : clamp(rawBegin, minBeginKm, maxHeightKm)
  const r = residual(2, calibration.endCorrelation)
  const endScatter = interpolate(4) * (r * common + Math.sqrt(1 - r * r) * normal())
  const end = clamp(
    interpolate(2) + calibration.endSlopeKm * slant + endScatter,
    minHeightKm,
    begin - 2,
  )
  const fraction = clamp(
    interpolate(3) + calibration.peakSlope * slant + residual(1, calibration.peakSigma) * normal(),
    0.1,
    0.93,
  )
  return { magnitude, begin, peak: begin - fraction * (begin - end), end }
}
