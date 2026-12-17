/** A bin in the continuous grain distribution represents multiplicity
 * identical bodies, each with the number-weighted mean mass of the bin. */
export interface GrainGroup {
  readonly massKg: number
  readonly multiplicity: number
}

// Integral of x^(q - 1) over a positive interval. expm1 preserves precision
// for narrow bins and indices arbitrarily close to either logarithmic case.
function integral(low: number, high: number, q: number) {
  const logRatio = Math.log(high / low)
  return q === 0 ? logRatio : low ** q * (Math.expm1(q * logRatio) / q)
}

export function grainGroups(
  releasedKg: number,
  grainDensityKgM3: number,
  minDiameterUm: number,
  maxDiameterUm: number,
  index: number,
  bins: number,
): GrainGroup[] {
  const mass = (d: number) => (Math.PI / 6) * grainDensityKgM3 * (d / 1e6) ** 3
  const lower = mass(minDiameterUm)
  const upper = Math.min(releasedKg, mass(maxDiameterUm))
  // Never create a grain more massive than the available material.
  // An undersized final packet is a single, smaller grain.
  if (lower >= upper || upper - lower < upper * 1e-10)
    return [{ massKg: upper, multiplicity: releasedKg / upper }]

  // Integrate dN/dm = C m^(-index) in units of the upper mass bound.
  const start = lower / upper
  const total = integral(start, 1, 2 - index)
  const groups: GrainGroup[] = []
  let low = start
  for (let i = 1; i <= bins; i++) {
    const high = start ** (1 - i / bins)
    const massMoment = integral(low, high, 2 - index)
    const countMoment = integral(low, high, 1 - index)
    const massKg = Math.max(low * upper, Math.min(upper * high, upper * (massMoment / countMoment)))
    groups.push({ massKg, multiplicity: (releasedKg * (massMoment / total)) / massKg })
    low = high
  }
  return groups
}
