/** Distance along a fixed ECEF direction, speed relative to the co-rotating
 * air, and mass. Only elapsed seconds enter a step, never absolute UTC. */
export interface Motion {
  readonly distanceM: number
  readonly speedMS: number
  readonly massKg: number
}

export type Derivative = (state: Motion) => {
  readonly decelerationMS2: number
  readonly massLossKgS: number
}

/** One classical RK4 trial. Reject large fractional changes before another
 * stage can evaluate drag at zero mass or propagate a reversed velocity.
 * This safeguards positivity without estimating the local truncation error. */
export function rk4(
  state: Motion,
  seconds: number,
  rates: Derivative,
  a = rates(state),
): Motion | null {
  const { distanceM, speedMS, massKg } = state
  const minSpeed = 0.95 * speedMS
  const minMass = 0.95 * massKg
  const h = seconds / 2
  const v2 = speedMS - h * a.decelerationMS2
  const m2 = massKg - h * a.massLossKgS
  if (v2 < minSpeed || m2 < minMass) return null
  const b = rates({ distanceM: distanceM + h * speedMS, speedMS: v2, massKg: m2 })
  const v3 = speedMS - h * b.decelerationMS2
  const m3 = massKg - h * b.massLossKgS
  if (v3 < minSpeed || m3 < minMass) return null
  const c = rates({ distanceM: distanceM + h * v2, speedMS: v3, massKg: m3 })
  const v4 = speedMS - seconds * c.decelerationMS2
  const m4 = massKg - seconds * c.massLossKgS
  if (v4 < minSpeed || m4 < minMass) return null
  const d = rates({ distanceM: distanceM + seconds * v3, speedMS: v4, massKg: m4 })
  const weight = seconds / 6
  const speed =
    speedMS -
    weight * (a.decelerationMS2 + 2 * b.decelerationMS2 + 2 * c.decelerationMS2 + d.decelerationMS2)
  const mass =
    massKg - weight * (a.massLossKgS + 2 * b.massLossKgS + 2 * c.massLossKgS + d.massLossKgS)
  if (speed < minSpeed || mass < minMass) return null
  return {
    distanceM: distanceM + weight * (speedMS + 2 * v2 + 2 * v3 + v4),
    speedMS: speed,
    massKg: mass,
  }
}
