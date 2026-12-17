import type { Vector4 } from 'three'

// A broad gust, a slower change of wind direction and a finer ripple.
// Reduce absolute UTC in double precision before uploading phases to WebGL.
function phase(utcMs: number, periodMs: number) {
  return ((((utcMs % periodMs) + periodMs) % periodMs) / periodMs) * (2 * Math.PI)
}

/** Sample the same exposure clock as the stars, including fractional seeks.
 * No integration state, wall clock, camera bearing or meteor seed is involved. */
export function sampleGrassMotion(
  wind: Vector4,
  utcMs: number,
  rate: number,
  fovDeg: number,
  enabled: boolean,
) {
  // Ease out unresolvable ripples in fast-forward. Also limit apparent
  // travel in the magnified fields used for individual Flight studies.
  if (!enabled || Math.abs(rate) >= 30) return wind.set(0, 0, 0, 0)
  const t = Math.max(0, (Math.abs(rate) - 10) / 20)
  const gain = (1 - t * t * (3 - 2 * t)) * Math.min(1, fovDeg / 24)
  return wind.set(phase(utcMs, 6100), phase(utcMs, 11300), phase(utcMs, 2700), gain)
}
