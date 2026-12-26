import { createCloudOptics } from '../../../src/simulation/clouds/direct'
import type { Weather } from '../../../src/simulation/clouds/weather'
import type { DirectBeam } from '../../../src/simulation/flights/transmission'

// The visual shutter samples a fixed grid at both rendering qualities.
// Measurements continue to use the independent, denser direct calculation.
export function createDisplayBeam(weather: Weather): DirectBeam {
  const { beam } = createCloudOptics(weather, 32)
  // A bounded set of recent per-source samples lets paused camera changes
  // and repeated UTCs reuse work. The hash only chooses a slot. Check all
  // physical coordinates and time exactly before accepting the old value.
  const samples = new Float64Array(4096 * 5)
  return (enu, at) => {
    const { x, y, z } = enu
    const index =
      ((Math.imul(at * 4, 97) ^
        Math.imul(x * 100, 193) ^
        Math.imul(y * 100, 389) ^
        Math.imul(z * 100, 769)) &
        4095) *
      5
    if (
      samples[index] === at &&
      samples[index + 1] === x &&
      samples[index + 2] === y &&
      samples[index + 3] === z &&
      (x || y || z)
    )
      return samples[index + 4]!
    const fraction = beam(enu, at)
    samples[index] = at
    samples[index + 1] = x
    samples[index + 2] = y
    samples[index + 3] = z
    samples[index + 4] = fraction
    return fraction
  }
}
