import type { AirProfile } from '../../../src/simulation/optics/profile'

// The green optical depth is the measured local column. Site elevation
// enters the profile once. Relative RGB absorption is for rendering only.
export function extinctionBands(air: AirProfile | null): [number, number, number] {
  if (!air || air.extinction === 0) return [1, 1, 1]
  const depth = (k: number) =>
    8 * air.molecularRGB[k]! + air.aerosolHeight * air.aerosolRGB[k]! + 15 * air.ozoneRGB[k]!
  const green = depth(1)
  return green > 0 ? [depth(0) / green, 1, depth(2) / green] : [1, 1, 1]
}

// Share a deterministic fraction of a second until sky rotation would
// move a feature by ~0.18 px. Paused and final replay instants are exact.
export function renderTime(utcMs: number, playing: boolean, focalPx: number) {
  if (!playing) return utcMs
  const steps = Math.max(1, Math.ceil((focalPx * 0.00009) / 0.18))
  const start = 1000 * Math.floor(utcMs / 1000)
  return start + (Math.floor(((utcMs - start) * steps) / 1000) * 1000) / steps
}

/** Reject only when the entire angular support misses a containing
 * view cone. This remains valid when the camera faces away from a head
 * or the head has set. Off-axis subfrusta use the conservative fallback. */
export function outsideField(dot: number, fovDeg: number, aspect: number, extentDeg: number) {
  const half = Math.atan(Math.hypot(1, aspect) * Math.tan((fovDeg * Math.PI) / 360))
  const limit = half + (extentDeg * Math.PI) / 180
  return limit < Math.PI && dot < Math.cos(limit)
}

export const cometPerformance = {
  submissions: 0,
  diffuse: 0,
  uploads: 0,
  builds: 0,
  misses: 0,
  lastUtcMs: 0,
}
if (typeof window !== 'undefined') Object.assign(window, { cometPerformance })
