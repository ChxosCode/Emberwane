import { firstNm, samples, spectrumY } from './colorimetry'

/** Betzler & Sekiguchi (2024), §2. Instrumental groups, in nm. */
export const lineGroups = Object.freeze({
  magnesium: 518.2,
  sodium: 589.2,
  iron: Object.freeze([526.9, 544.1] as const),
})

// A smooth, nonnegative background with no implied solar or meteor lines.
// The 3 coefficients solve for D65 white (x=.3127, y=.3290) and Y=1 on
// this exact grid. See docs/emission-science.md for the moment equations.
export const background = Float64Array.from({ length: samples }, (_, i) => {
  const x = (firstNm + i - 580) / 200
  return 0.0091483333185298 - x * (0.004400308065397733 + 0.004200804134948516 * x)
})

// Spread an unresolved group between adjacent samples to preserve both
// its integrated intensity and its first moment (wavelength centroid).
function deposit(out: Float64Array, nm: number, amount: number) {
  const i = Math.floor(nm) - firstNm
  const right = amount * (nm - Math.floor(nm))
  out[i] = out[i]! + (amount - right)
  out[i + 1] = out[i + 1]! + right
}

/** Independent group areas, before continuum or photopic normalization.
 * A response to a single group does not require a magnesium denominator. */
export function lineEnergy(sodium: number, magnesium: number, iron: number) {
  const bins = new Float64Array(samples)
  deposit(bins, lineGroups.magnesium, magnesium)
  deposit(bins, lineGroups.sodium, sodium)
  // A rectangular iron band is a proxy for unresolved Fe I lines.
  // Integrate each linear interval exactly, including both fractional edges.
  const [low, high] = lineGroups.iron
  for (let start: number = low; start < high;) {
    const end = Math.min(Math.floor(start) + 1, high)
    deposit(bins, (start + end) / 2, iron * ((end - start) / (high - low)))
    start = end
  }
  return bins
}

/** One blend of the three measured groups, normalized to Y = 1. */
export function lineSpectrum(sodium: number, iron: number) {
  const scale = Math.max(1, sodium, iron)
  const bins = lineEnergy(sodium / scale, 1 / scale, iron / scale)
  const y = spectrumY(bins)
  return bins.map((value) => value / y)
}
