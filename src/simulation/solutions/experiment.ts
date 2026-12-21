import type { Entry } from '../arrivals'
import { scale } from '../physics/path'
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

/** An experiment changes the air-relative state, leaving the parent
 * crossing, time, incident direction and original stream metadata intact. */
export function experimentEntry(entry: Entry, values: Experiment): Entry {
  const { massMg, speedKmS } = values
  if (!supportsExperiment(values))
    throw new RangeError('Experiment outside the supported single-body range')
  return {
    ...entry,
    massMg,
    relativeKmS: speedKmS,
    velocityEcefKmS: scale(entry.velocityEcefKmS, speedKmS / entry.relativeKmS),
  }
}
