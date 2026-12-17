/** Only bounded distributions are admitted to the population solver. */
export type Distribution =
  | { readonly kind: 'constant'; readonly value: number }
  | { readonly kind: 'uniform'; readonly min: number; readonly max: number }
  | {
      readonly kind: 'triangular'
      readonly min: number
      readonly mode: number
      readonly max: number
    }

/** Validate once per profile. The inverse CDF takes an existing percentile,
 * so edits can move the bounds without rerolling the underlying particle. */
export function prepareDistribution(d: Distribution) {
  if (d?.kind === 'constant') {
    const { value } = d
    if (!Number.isFinite(value)) throw new RangeError('Expected a finite constant')
    return { min: value, max: value, mean: value, at: (_u: number) => value }
  }
  if (d?.kind !== 'uniform' && d?.kind !== 'triangular')
    throw new RangeError('Unsupported material distribution')
  const { min, max } = d
  const span = max - min
  if (!(Number.isFinite(min) && Number.isFinite(max) && Number.isFinite(span) && span > 0))
    throw new RangeError('Expected finite, increasing bounds')
  if (d.kind === 'uniform')
    return { min, max, mean: min + span / 2, at: (u: number) => min + u * span }

  const { mode } = d
  if (!(Number.isFinite(mode) && min <= mode && mode <= max))
    throw new RangeError('Expected min ≤ mode ≤ max')
  const split = (mode - min) / span
  return {
    min,
    max,
    mean: min + span / 3 + (mode - min) / 3,
    at: (u: number) =>
      u < split ? min + span * Math.sqrt(u * split) : max - span * Math.sqrt((1 - u) * (1 - split)),
  }
}
