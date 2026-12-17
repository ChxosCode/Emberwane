import type { PerceptionSettings } from './types'

/** Illustrative response parameters, not fitted biological constants. */
const ceilingMag = 5
const referenceSeconds = 33
const thresholdMag = 0.05

export interface Memory {
  readonly fastMag: number
  readonly slowMag: number
  readonly accumulatedDirectLuxS: number
  readonly accumulatedSkyLuxS: number
}

/** Solve D' = u (M - D) - D / tau for one interval of mean drive u.
 * With no stimulus this reduces to pure exponential decay. */
function channel(d: number, max: number, tau: number, drive: number, dt: number) {
  if (!drive) return d * Math.exp(-dt / tau)
  const rate = drive + 1 / tau
  const steady = max * (drive / rate)
  return d + (steady - d) * -Math.expm1(-dt * rate)
}

export function recoveryModel(settings: PerceptionSettings, ambientLux: number) {
  const { initialMag, strength, fastS, slowS, slowShare } = settings
  if (!(
    initialMag >= 0 &&
    initialMag <= ceilingMag &&
    Number.isFinite(strength) &&
    strength >= 0 &&
    Number.isFinite(fastS) &&
    fastS > 0 &&
    Number.isFinite(slowS) &&
    slowS > 0 &&
    slowShare >= 0 &&
    slowShare <= 1
  ))
    throw new RangeError('Invalid recovery parameters')

  const scale = strength / (referenceSeconds * Math.max(1e-6, ambientLux))
  const slowMax = ceilingMag * slowShare
  const fastMax = ceilingMag - slowMax
  const initial: Memory = {
    fastMag: initialMag - initialMag * slowShare,
    slowMag: initialMag * slowShare,
    accumulatedDirectLuxS: 0,
    accumulatedSkyLuxS: 0,
  }
  function advance(previous: Memory, dt: number, directLux = 0, skyLux = 0): Memory {
    const u = (directLux + skyLux) * scale
    return {
      fastMag: channel(previous.fastMag, fastMax, fastS, u, dt),
      slowMag: channel(previous.slowMag, slowMax, slowS, u, dt),
      accumulatedDirectLuxS: previous.accumulatedDirectLuxS + directLux * dt,
      accumulatedSkyLuxS: previous.accumulatedSkyLuxS + skyLux * dt,
    }
  }
  function recoveredMs(end: Memory, endMs: number, peak: number) {
    if (peak <= thresholdMag) return null
    if (end.fastMag + end.slowMag <= thresholdMag) return endMs
    // A positive sum of two decays decreases monotonically. The slower
    // component bounds the time to lose a factor of 100.
    let a = endMs,
      b = endMs + Math.max(fastS, slowS) * 5000
    for (let i = 0; i < 48; i++) {
      const t = a + (b - a) / 2
      if (t === a || t === b) break
      const v = advance(end, (t - endMs) / 1000)
      if (v.fastMag + v.slowMag <= thresholdMag) b = t
      else a = t
    }
    return b
  }
  return { initial, advance, recoveredMs }
}
