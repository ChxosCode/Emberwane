import type { Sighting } from '../simulation/visibility/sightings'

type VisibilityEstimate = Pick<Sighting, 'receivedMag' | 'probability' | 'inField' | 'seen'>

/** Do not report a tiny nonzero probability as impossible, or a near-certainty as certain. */
export function chanceLabel(probability: number) {
  if (probability > 0 && probability < 0.0001) return '<0.01%'
  if (probability < 1 && probability > 0.9999) return '>99.99%'
  return (100 * probability).toFixed(2) + '%'
}

/** Whole-event estimates are independent of the cursor, selected track, camera and display gain. */
export function flightVisibility(peakIntensity: number, assessment: VisibilityEstimate) {
  const chance = chanceLabel(assessment.probability)
  if (peakIntensity === 0) {
    return {
      chance,
      reference: 'No light',
      summary: 'Dark flight',
      description: 'The model predicts no emitted light during this flight.',
    }
  }
  if (!Number.isFinite(assessment.receivedMag)) {
    return {
      chance,
      reference: 'Obscured',
      summary: 'Obstructed view',
      description: 'The horizon or terrain blocks the entire luminous path from this site.',
    }
  }
  const reference = !assessment.inField ? 'Outside field' : assessment.seen ? 'Seen' : 'Missed'
  const summary = assessment.probability === 0 ? 'Below threshold' : 'Chance if watching'
  const description =
    assessment.probability === 0
      ? 'The meteor emits light but stays below the modeled detection threshold in these conditions.'
      : 'The estimated chance assumes you watch the best part of the path. The simulated reference observer watches a fixed field.'
  return { chance, reference, summary, description }
}

export type FlightVisibility = ReturnType<typeof flightVisibility>
