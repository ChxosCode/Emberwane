import { assertFiniteVector, dot, type Vec3 } from '../vector'

// Nominal solar mass parameter in km³/s² (IAU 2015 resolution B3).
const solarGM = 132_712_440_000

const inverseFactorial = [1]
for (let i = 1; i <= 17; i++) inverseFactorial.push(inverseFactorial[i - 1]! / i)

// Universal functions G_n = s^n C_n(alpha s²). Evaluating the Stumpff
// series near zero also handles the exactly parabolic case.
function universal(alpha: number, s: number) {
  const z = alpha * s * s
  if (Math.abs(z) < 0.5) {
    // Interleave the even and odd series up to 16! and 17!, respectively.
    let c2 = inverseFactorial[16]!
    let c3 = inverseFactorial[17]!
    for (let j = 14; j >= 2; j -= 2) {
      c2 = inverseFactorial[j]! - z * c2
      c3 = inverseFactorial[j + 1]! - z * c3
    }
    return { g1: s * (1 - z * c3), g2: s * s * c2, g3: s * s * s * c3 }
  }
  const h = Math.sqrt(Math.abs(alpha))
  const g1 = (alpha < 0 ? Math.sinh(h * s) : Math.sin(h * s)) / h
  const g2 = (1 - (alpha < 0 ? Math.cosh(h * s) : Math.cos(h * s))) / alpha
  return { g1, g2, g3: (s - g1) / alpha }
}

/** Propagate a grain from its release to a specified age. Both vectors
 * use heliocentric ICRF axes in km and km/s, including launch velocity.
 * Assumes a collision-free orbit and constant radiation/gravity ratio.
 * No dependence on playback cadence or prior queries. */
export function grainAt(position: Vec3, velocity: Vec3, beta: number, ageSeconds: number): Vec3 {
  assertFiniteVector(position)
  assertFiniteVector(velocity)
  const distance = Math.sqrt(dot(position, position))
  if (!(distance > 0 && Number.isFinite(distance))) throw new RangeError('Invalid solar distance')
  if (!Number.isFinite(beta) || beta < 0 || !Number.isFinite(ageSeconds) || ageSeconds < 0)
    throw new RangeError('Expected a finite, nonnegative grain age and beta')

  function propagate(f: number, g: number) {
    const result = {
      x: f * position.x + g * velocity.x,
      y: f * position.y + g * velocity.y,
      z: f * position.z + g * velocity.z,
    }
    assertFiniteVector(result)
    return result
  }
  const k = 1 - beta
  if (k === 0 || ageSeconds === 0) return propagate(1, ageSeconds)

  // Scale by release distance and circular speed under full solar gravity.
  // This avoids taking a square root of the reduced GM when beta >= 1.
  const speed = Math.sqrt(solarGM / distance)
  const unitSeconds = distance / speed
  const tau = ageSeconds / unitSeconds
  const radial = dot(position, velocity) / (distance * speed)
  const alpha = 2 * k - dot(velocity, velocity) / (speed * speed)

  // With dt/ds = r, the normalized radius satisfies r'' = k - alpha*r.
  // Its integral is the time of flight and its value is the Newton slope.
  // Bracket the positive root, limiting overshoot for inbound releases.
  const h = Math.sqrt(Math.abs(alpha))
  let s = alpha < 0 ? Math.asinh(h * tau) / h : tau
  let lo = 0
  let hi = Infinity
  for (let iteration = 0; iteration < 64; ++iteration) {
    const { g1, g2, g3 } = universal(alpha, s)
    const error = s + radial * g2 + (k - alpha) * g3 - tau
    // A tight bracket can reach adjacent floats before the residual
    // rounds to zero, particularly around inbound perihelion passage.
    if (Math.abs(error) <= 8e-15 * Math.max(1, tau) || hi - lo <= 4 * Number.EPSILON * s)
      return propagate(1 - k * g2, ageSeconds - unitSeconds * k * g3)
    if (error > 0) hi = s
    else lo = s
    const radius = 1 + radial * g1 + (k - alpha) * g2
    const next = s - error / radius
    if (hi === Infinity) s = Math.min(next, 2 * s)
    else s = next > lo && next < hi ? next : (lo + hi) / 2
  }
  throw new RangeError('Grain propagation failed to converge')
}
