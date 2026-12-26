import type { Sighting } from '../simulation/visibility/sightings'

type VisibilityEstimate = Pick<
  Sighting,
  'receivedMag' | 'probability' | 'referenceProbability' | 'inField' | 'seen' | 'cloudObscured'
>

/** Keep endpoints distinct from values rounded toward them, even on a phone. */
export function chanceLabel(probability: number, compact = false) {
  if (probability > 0 && probability < 0.0001) return '<0.01%'
  if (probability < 1 && probability > 0.9999) return '>99.99%'
  const whole =
    compact &&
    (probability === 0 || probability === 1 || (probability >= 0.1 && probability <= 0.9))
  return (100 * probability).toFixed(whole ? 0 : 2) + '%'
}

/** The outcome is drawn from the field probability, never from the best-path estimate. */
export function flightVisibility(peakIntensity: number, assessment: VisibilityEstimate) {
  const { probability, referenceProbability, seen, inField } = assessment
  const chances = {
    chance: chanceLabel(probability),
    fieldChance: chanceLabel(referenceProbability),
    compactField: chanceLabel(referenceProbability, true),
  }
  if (peakIntensity === 0) {
    return {
      ...chances,
      reference: 'No light',
      summary: 'Dark flight',
      description: 'The model predicts no emitted light during this flight.',
    }
  }
  if (assessment.cloudObscured) {
    return {
      ...chances,
      reference: 'Obscured',
      summary: 'Hidden by clouds',
      description: 'Clouds block the luminous path. Scattered light can still illuminate the sky.',
    }
  }
  if (!Number.isFinite(assessment.receivedMag)) {
    return {
      ...chances,
      reference: 'Obscured',
      summary: 'Obstructed view',
      description: 'The horizon or terrain blocks the entire luminous path from this site.',
    }
  }
  const reference = !inField ? 'Outside field' : seen ? 'Seen' : 'Missed'
  const summary = probability === 0 ? 'Below threshold' : 'Watching best path'
  const description =
    probability === 0
      ? 'Light reaches the site but stays below the modeled detection threshold.'
      : 'Best path assumes you watch the most detectable part of the flight. The simulated result uses only the fixed reference field.'
  return { ...chances, reference, summary, description }
}

export type FlightVisibility = ReturnType<typeof flightVisibility>
