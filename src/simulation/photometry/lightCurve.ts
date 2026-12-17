import { magnitudeToPower, powerToMagnitude, type Photometry } from './efficiency'

interface OpticalPoint {
  readonly elapsedS: number
  readonly altitudeM: number
  readonly opticalW: number
}

export interface LightPoint extends OpticalPoint {
  /** Cumulative optical energy integrated by the physical solver. */
  readonly opticalJ: number
  /** Left limit at a discontinuity. opticalW is the right-hand value. */
  readonly beforeJumpW?: number
  /** The leading component can change when a fragment ceases to emit. */
  readonly beforeJumpAltitudeM?: number
}

/** A point on a known ray. At most a handful of altitudes are needed to
 * interpolate peaks and threshold crossings. The integrator has already
 * evaluated the trajectory, so defer geodetic conversion to those knots. */
export class RayLightPoint implements LightPoint {
  readonly elapsedS: number
  readonly distanceM: number
  readonly opticalW: number
  readonly opticalJ: number
  private readonly altitudeAt: (distanceM: number) => number
  beforeJumpW?: number
  beforeJumpAltitudeM?: number

  constructor(
    elapsedS: number,
    distanceM: number,
    opticalW: number,
    opticalJ: number,
    altitudeAt: (distanceM: number) => number,
  ) {
    this.elapsedS = elapsedS
    this.distanceM = distanceM
    this.opticalW = opticalW
    this.opticalJ = opticalJ
    this.altitudeAt = altitudeAt
  }
  get altitudeM() {
    const altitude = this.altitudeAt(this.distanceM)
    if (!Number.isFinite(altitude)) throw new RangeError('Invalid height along flight')
    return altitude
  }
}

export interface LightPeak extends OpticalPoint {
  readonly absoluteMag: number
  /** A disappearing emitter attained the maximum just before this instant. */
  readonly leftLimit?: true
}

export interface LightInterval {
  readonly startS: number
  readonly endS: number
  readonly startAltitudeM: number
  readonly endAltitudeM: number
  /** True when the available trace ends inside a bright interval. */
  readonly clippedStart: boolean
  readonly clippedEnd: boolean
}

export interface LightSummary {
  readonly peak: LightPeak | null
  readonly opticalJ: number
  readonly thresholdMag: number
  readonly intervals: readonly LightInterval[]
  readonly halfMaximum: LightInterval | null
  /** Null if either half-power crossing is outside the sampled trace. */
  readonly fwhmS: number | null
  readonly energy05S: number | null
  readonly energy95S: number | null
}

function interpolate(a: OpticalPoint, b: OpticalPoint, fraction: number, opticalW: number) {
  return {
    elapsedS: a.elapsedS + fraction * (b.elapsedS - a.elapsedS),
    altitudeM: a.altitudeM + fraction * (b.altitudeM - a.altitudeM),
    opticalW,
  }
}

// A local quadratic through three closely spaced bright samples reduces
// timing bias. Flat, poorly sampled or endpoint maxima retain the sample.
function refinePeak(points: readonly LightPoint[], index: number): OpticalPoint {
  const left = points[index - 1]
  const p = points[index]!
  const right = points[index + 1]
  if (
    !left ||
    !right ||
    p.beforeJumpW !== undefined ||
    right.beforeJumpW !== undefined ||
    left.opticalW === p.opticalW ||
    right.opticalW === p.opticalW ||
    Math.min(left.opticalW, right.opticalW) < p.opticalW / 2
  )
    return p
  const before = p.elapsedS - left.elapsedS
  const after = right.elapsedS - p.elapsedS
  if (before > 2 * after || after > 2 * before) return p
  const rise = (p.opticalW - left.opticalW) / before
  const fall = (p.opticalW - right.opticalW) / after
  // P(t_peak_sample + x) = P_sample + slope * x − curvature * x².
  const curvature = (rise + fall) / (before + after)
  const slope = rise - before * curvature
  const offset = slope / (2 * curvature)
  const power = p.opticalW + 0.5 * slope * offset
  if (!Number.isFinite(power) || power <= p.opticalW) return p
  const vertex =
    offset < 0
      ? interpolate(p, left, -offset / before, power)
      : interpolate(p, right, offset / after, power)
  return vertex.elapsedS === p.elapsedS ? p : vertex
}

/** Piecewise-linear crossings in power. Include an interpolated peak so
 * a threshold strictly between the largest sample and the peak is resolved. */
function above(points: readonly LightPoint[], level: number, peak: OpticalPoint, index: number) {
  const intervals: LightInterval[] = []
  let prev: OpticalPoint = points[0]!
  let start: OpticalPoint | null = prev.opticalW >= level ? prev : null
  let clippedStart = prev.opticalW > level
  function close(end: OpticalPoint, clippedEnd: boolean) {
    if (!start) return
    intervals.push(
      Object.freeze({
        startS: start.elapsedS,
        endS: end.elapsedS,
        startAltitudeM: start.altitudeM,
        endAltitudeM: end.altitudeM,
        clippedStart,
        clippedEnd,
      }),
    )
    start = null
    clippedStart = false
  }
  function advance(next: OpticalPoint) {
    const aboveLevel = next.opticalW >= level
    if (aboveLevel !== Boolean(start)) {
      const fraction = (level - prev.opticalW) / (next.opticalW - prev.opticalW)
      // The leading body can change at a transfer. A threshold crossed
      // instantaneously belongs to the bright side, never to a point in
      // space between the retired emitter and its surviving sibling.
      const crossing =
        prev.elapsedS === next.elapsedS
          ? aboveLevel
            ? next
            : prev
          : interpolate(prev, next, fraction, level)
      if (start) close(crossing, false)
      else start = crossing
    }
    prev = next
  }
  const sampled = points[index]!
  const insert =
    peak.elapsedS === sampled.elapsedS ? -1 : peak.elapsedS < sampled.elapsedS ? index : index + 1
  for (let i = 1; i < points.length; i++) {
    if (i === insert) advance(peak)
    const p = points[i]!
    if (p.beforeJumpW !== undefined)
      advance({
        elapsedS: p.elapsedS,
        opticalW: p.beforeJumpW,
        altitudeM: p.beforeJumpAltitudeM ?? p.altitudeM,
      })
    advance(p)
  }
  close(prev, prev.opticalW > level)
  return Object.freeze(intervals)
}

// Keep the cumulative RK4 energy at every endpoint. Within the bracketing
// step, invert a linear power ramp normalized to that step's energy.
function energyTime(points: readonly LightPoint[], total: number, fraction: number) {
  if (total === 0) return null
  const initial = points[0]!.opticalJ
  for (let i = 1; i < points.length; i++) {
    const a = points[i - 1]!
    const b = points[i]!
    if (b.opticalJ === a.opticalJ || b.opticalJ - initial < fraction * total) continue
    const q = (fraction * total - (a.opticalJ - initial)) / (b.opticalJ - a.opticalJ)
    const endPower = b.beforeJumpW ?? b.opticalW
    const scale = Math.max(a.opticalW, endPower)
    let x = q
    if (scale > 0 && q > 0 && q < 1) {
      const l = a.opticalW / scale
      const r = endPower / scale
      x = (q * (l + r)) / (l + Math.sqrt((1 - q) * l * l + q * r * r))
    }
    return a.elapsedS + (b.elapsedS - a.elapsedS) * Math.max(0, Math.min(1, x))
  }
  return null
}

/** Intrinsic optical milestones over a single time-ordered trace. All times
 * are seconds since the original entry. No observer or display gain enters. */
export function analyzeLight(
  points: readonly LightPoint[],
  model: Photometry,
  thresholdMag: number,
  // A sum of piecewise-linear curves already contains every individual
  // refined peak. A second quadratic fit could exceed the summed power.
  refine = true,
): LightSummary {
  if (!Number.isFinite(thresholdMag)) throw new RangeError('Expected a finite reference magnitude')
  const thresholdW = magnitudeToPower(thresholdMag, model)
  let index = 0
  let maximum = 0
  let leftLimit = false
  for (let i = 0; i < points.length; i++) {
    const p = points[i]!
    const previous = points[i - 1]
    if (
      !(
        Number.isFinite(p.elapsedS) &&
        p.elapsedS >= 0 &&
        Number.isFinite(p instanceof RayLightPoint ? p.distanceM : p.altitudeM) &&
        Number.isFinite(p.opticalW) &&
        p.opticalW >= 0 &&
        (p.beforeJumpW === undefined || (p.beforeJumpW >= 0 && Number.isFinite(p.beforeJumpW))) &&
        (p.beforeJumpAltitudeM === undefined || Number.isFinite(p.beforeJumpAltitudeM)) &&
        Number.isFinite(p.opticalJ) &&
        p.opticalJ >= 0
      ) ||
      (previous && (p.elapsedS <= previous.elapsedS || p.opticalJ < previous.opticalJ))
    )
      throw new RangeError('Invalid light curve sample or order')
    // Check the left limit first. At ties the earlier maximum is retained.
    if (
      previous &&
      p.beforeJumpW !== undefined &&
      p.beforeJumpW > p.opticalW &&
      p.beforeJumpW > maximum
    ) {
      maximum = p.beforeJumpW
      index = i
      leftLimit = true
    }
    if (p.opticalW > maximum) {
      maximum = p.opticalW
      index = i
      leftLimit = false
    }
  }
  const p = points[index]
  const top =
    !p || !maximum
      ? null
      : leftLimit
        ? {
            elapsedS: p.elapsedS,
            opticalW: maximum,
            altitudeM: p.beforeJumpAltitudeM ?? p.altitudeM,
          }
        : refine
          ? refinePeak(points, index)
          : p
  const opticalJ = points.length ? points[points.length - 1]!.opticalJ - points[0]!.opticalJ : 0
  const halfMaximum = top
    ? (above(points, top.opticalW / 2, top, index).find(
        (span) => span.startS <= top.elapsedS && span.endS >= top.elapsedS,
      ) ?? null)
    : null
  return Object.freeze({
    peak: top
      ? Object.freeze({
          elapsedS: top.elapsedS,
          altitudeM: top.altitudeM,
          opticalW: top.opticalW,
          absoluteMag: powerToMagnitude(top.opticalW, model),
          ...(leftLimit ? { leftLimit: true } : {}),
        })
      : null,
    opticalJ,
    thresholdMag,
    intervals: top ? above(points, thresholdW, top, index) : Object.freeze([]),
    halfMaximum,
    fwhmS:
      halfMaximum && !halfMaximum.clippedStart && !halfMaximum.clippedEnd
        ? halfMaximum.endS - halfMaximum.startS
        : null,
    energy05S: energyTime(points, opticalJ, 0.05),
    energy95S: energyTime(points, opticalJ, 0.95),
  })
}
