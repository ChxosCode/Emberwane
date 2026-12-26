import { DEG } from '../../astronomy/frames'
import type { Obstruction } from '../visibility/sightings'
import { dot, magnitude, type Vec3 } from '../../astronomy/vector'
import { integrateFlight } from '../flights/exposure'
import type { FlightObserver } from '../flights/observer'
import type { DirectBeam } from '../flights/transmission'
import { leaderAt } from '../flights/shutter'
import type { FlightSolution } from '../solutions'
import { exposurePresets, type ExposureSettings } from './index'

/** Positive angles lag the leader. Each weight belongs to an interval,
 * startDeg older and endDeg younger, or one instantaneous point. */
export interface AngularSample {
  readonly angleDeg: number
  readonly startDeg: number
  readonly endDeg: number
  readonly weight: number
}

/** Current flights and their fragments follow a common ECEF ray. Its
 * projection lies on a great circle. Orient the tangent toward entry. */
function angles(origin: Vec3, entry: Vec3) {
  const length = magnitude(origin)
  const z = { x: origin.x / length, y: origin.y / length, z: origin.z / length }
  const parallel = dot(z, entry)
  const tangent = {
    x: entry.x - z.x * parallel,
    y: entry.y - z.y * parallel,
    z: entry.z - z.z * parallel,
  }
  const scale = magnitude(tangent)
  // Remove the tiny parallel residual left by subtraction above. A nearly
  // radial flight can have a very small projected track at the first query.
  const residual = dot(tangent, z)
  return (p: Vec3) => {
    if (scale < 1e-10) return 0
    const range = dot(p, z)
    const a = Math.atan2((dot(p, tangent) - residual * range) / scale, range) / DEG
    return Math.abs(a) < 1e-10 ? 0 : a
  }
}

/** Quantiles of a mixture of points and uniform angular segments. Using
 * just the midpoints underestimates the extent of short exposures. */
function span(samples: AngularSample[], flux: number) {
  if (!flux) return null
  let low = Infinity,
    high = -Infinity
  for (const s of samples) {
    low = Math.min(low, s.startDeg, s.endDeg)
    high = Math.max(high, s.startDeg, s.endDeg)
  }
  if (low === high) return 0
  function quantile(q: number) {
    const target = flux * q
    let left = low,
      right = high
    for (let j = 0; j < 38; j++) {
      const mid = (left + right) / 2
      let sum = 0
      for (const s of samples) {
        const a = Math.min(s.startDeg, s.endDeg),
          b = Math.max(s.startDeg, s.endDeg)
        if (mid >= b) sum += s.weight
        else if (mid > a) sum += s.weight * ((mid - a) / (b - a))
      }
      if (sum < target) left = mid
      else right = mid
    }
    return right
  }
  return quantile(0.95) - quantile(0.05)
}

/** Pre-optical, visibility-weighted diagnostics. The camera field, screen
 * gain, point spread and display clipping never affect these measurements. */
export function appearanceReading(
  solution: FlightSolution,
  observer: FlightObserver,
  utcMs: number,
  extinction: number,
  exposure: ExposureSettings,
  blocked?: Obstruction,
  trackingReference?: FlightSolution,
  directBeam?: DirectBeam,
) {
  const reference = trackingReference ?? solution
  const anchor = leaderAt(reference, observer, utcMs)
  const angle =
    anchor && magnitude(anchor)
      ? angles(anchor, observer.direction(reference.entry.positionEcefKm).enu)
      : () => 0
  function profile(settings: ExposureSettings) {
    let flux = 0,
      wake = 0,
      offset = 0
    const samples: AngularSample[] = []
    integrateFlight(
      solution,
      observer,
      utcMs,
      (p, head, w, _, _color, first = p, last = p) => {
        const weight = head + w
        if (!weight) return
        const angleDeg = angle(p)
        samples.push({ weight, angleDeg, startDeg: angle(first), endDeg: angle(last) })
        flux += weight
        wake += w
        offset += angleDeg * weight
      },
      extinction,
      undefined,
      settings,
      reference,
      blocked,
      directBeam,
    )
    return { samples, flux, span: span(samples, flux), wake, offset }
  }
  const current = profile(exposure)
  const instant = exposure.shutterMs ? profile(exposurePresets.instant) : current
  return {
    samples: current.samples,
    angularDegS: observer.measureSolution(solution, utcMs)?.angularDegS ?? null,
    instantDeg: instant.span,
    exposureDeg: current.span,
    wakeFraction: current.flux ? current.wake / current.flux : null,
    meanLagDeg: current.flux ? current.offset / current.flux : null,
    flux: current.flux,
  }
}
