import type { Experiment } from './types'

/** Trial editor and solver share this envelope. Measured entries may lie
 * outside it and remain observable without being silently clamped. */
export const experimentLimits = {
  massMg: [0.01, 1e6],
  densityKgM3: [100, 8000],
  speedKmS: [11, 75],
  heatMJkg: [2, 30],
  efficiencyPercent: [0, 5],
} as const satisfies Record<keyof Experiment, readonly [number, number]>

const fields = Object.keys(experimentLimits) as (keyof Experiment)[]
export function supportsExperiment(values: Experiment) {
  return fields.every((key) => {
    const [low, high] = experimentLimits[key]
    return values[key] >= low && values[key] <= high
  })
}
