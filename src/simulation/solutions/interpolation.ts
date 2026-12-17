import { add, magnitude } from '../../astronomy/vector'
import { type EntryInput, scale } from '../physics/path'
import { field, motionStride, type AblationHistory, type MotionSample, type Trace } from './types'

/** A branch with an open endpoint owns the immediately preceding representable
 * UTC. A fixed epsilon can round to zero at a large epoch or skip a brief flash. */
export function previousUtc(ms: number) {
  if (ms === 0) return -Number.MIN_VALUE
  const value = new Float64Array([ms])
  const bits = new BigUint64Array(value.buffer)
  bits[0] = bits[0]! + (ms > 0 ? -1n : 1n)
  return value[0]!
}

export function lerp(a: number, b: number, f: number) {
  return f === 1 ? b : a + f * (b - a)
}

/** Both representations share the time grid and exactly the same
 * interpolator, even near a refined peak or an irregular cutoff step. */
export function interpolate(
  trace: Pick<Trace, 'light' | 'knots' | 'photometry'> & { entry: EntryInput; stride?: number },
  weight = 1,
  exclusive = false,
  // All branches recover the same physical time when jumping to a
  // combined peak. Absolute UTC alone loses fractions of a microsecond.
  eventPeak?: { utcMs: number; elapsedS: number },
) {
  const { knots: k, entry, light, photometry } = trace
  const stride = trace.stride ?? motionStride
  const power = 'stride' in trace ? field.opticalW : motionStride - 1
  if (!k.length || !Number.isInteger(stride) || stride <= power || k.length % stride)
    throw new RangeError('Invalid or detached flight trace')
  const last = k.length - stride
  const speed0 = magnitude(entry.velocityEcefKmS)
  const direction = scale(entry.velocityEcefKmS, 1 / speed0)
  const startMs = entry.utcMs + 1000 * k[0]!
  const endMs = entry.utcMs + 1000 * k[last]!
  const peak = light.peak
  const maximum = entry.utcMs + 1000 * (peak?.elapsedS ?? k[0]!)
  const peakMs =
    peak?.leftLimit || (exclusive && maximum === endMs)
      ? Math.max(startMs, previousUtc(maximum))
      : maximum
  const peakIntensity = (peak?.opticalW ?? 0) / photometry.zeroMagnitudeW

  function locate(utcMs: number) {
    if (!(utcMs >= startMs && (exclusive ? utcMs < endMs : utcMs <= endMs))) return null
    // Restore the physical endpoint lost to absolute UTC rounding near
    // 10¹² ms. Photometric times must never shift the mechanical solution.
    const t =
      utcMs === startMs
        ? k[0]!
        : utcMs === endMs
          ? k[last]!
          : utcMs === eventPeak?.utcMs
            ? eventPeak.elapsedS
            : (utcMs - entry.utcMs) / 1000
    let a = 0,
      b = last
    while (b - a > stride) {
      const m = a + Math.floor((b - a) / (2 * stride)) * stride
      if (k[m]! <= t) a = m
      else b = m
    }
    return between(a, b, t, utcMs === eventPeak?.utcMs ? t === peak?.elapsedS : utcMs === peakMs)
  }

  function between(a: number, b: number, t: number, atPeak = t === peak?.elapsedS) {
    const span = k[b]! - k[a]!
    const f = span === 0 ? 0 : Math.max(0, Math.min(1, (t - k[a]!) / span))
    const v0 = k[a + field.speedMS]!,
      v1 = k[b + field.speedMS]!
    const speedMS = lerp(v0, v1, f)
    const x0 = k[a + field.distanceM]!,
      x1 = k[b + field.distanceM]!
    // Cubic Hermite distance from positions and instantaneous speeds.
    // Force the result inside the bracket in case of roundoff.
    const extra = f * (1 - f) * ((1 - f) * (v0 * span - (x1 - x0)) + f * (x1 - x0 - v1 * span))
    const distanceM = Math.max(x0, Math.min(x1, lerp(x0, x1, f) + extra))
    const startW = k[a + power]! * weight,
      endW = k[b + power]! * weight
    // Honor the same substep maximum used for photometry crossings.
    let opticalW = lerp(startW, endW, f)
    if (atPeak && peak) opticalW = peak.opticalW
    else if (peak && peak.elapsedS > k[a]! && peak.elapsedS < k[b]!) {
      opticalW =
        t <= peak.elapsedS
          ? lerp(startW, peak.opticalW, (t - k[a]!) / (peak.elapsedS - k[a]!))
          : lerp(peak.opticalW, endW, (t - peak.elapsedS) / (k[b]! - peak.elapsedS))
    }
    return { a, b, f, t, distanceM, speedMS, opticalW }
  }

  function motion(p: NonNullable<ReturnType<typeof locate>>): MotionSample {
    return {
      position: add(entry.positionEcefKm, scale(direction, p.distanceM / 1000)),
      velocity: scale(direction, p.speedMS / 1000),
      intensity: p.opticalW / photometry.zeroMagnitudeW,
    }
  }

  const timeline = {
    onsetMs: startMs,
    peakMs,
    endMs,
    peakIntensity,
    peakMagnitude: peak?.absoluteMag ?? Infinity,
    sampleMotion(utcMs: number) {
      const p = locate(utcMs)
      return p && motion(p)
    },
  }
  return { timeline, locate, motion, speed0, between }
}

/** Reuse the physical interpolator for per-millisecond chemistry queries
 * without recomputing geodetic positions, atmosphere and sibling separation. */
export function ablationHistory(
  knots: Float64Array,
  stride: number,
  locate: ReturnType<typeof interpolate>['locate'],
  multiplicity = 1,
): AblationHistory {
  return {
    initialMg: multiplicity * knots[field.massKg]! * 1e6,
    terminalMg: multiplicity * knots[knots.length - stride + field.massKg]! * 1e6,
    sample(utcMs) {
      const p = locate(utcMs)
      if (!p) return null
      const group = (i: number) => multiplicity * lerp(knots[p.a + i]!, knots[p.b + i]!, p.f)
      return {
        massMg: group(field.massKg) * 1e6,
        massLossMgS: group(field.massLossKgS) * 1e6,
        speedKmS: p.speedMS / 1000,
        dissipationKW: group(field.dissipationW) / 1000,
        opticalW: p.opticalW,
      }
    },
  }
}
