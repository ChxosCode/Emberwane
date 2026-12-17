/** Atmospheric mass density (kg/m³) as a function of geometric altitude (m). */
export interface DensityProfile {
  readonly densityAt: (altitudeM: number) => number
}

// U.S. Standard Atmosphere 1976, Part 4, Table I, printed pp. 53–68.
// Each row starts at a multiple of 10 km. See docs/atmosphere.md.
// prettier-ignore
const densityKgM3 = [
  1.2250, 1.1117, 1.0066, 9.0925e-1, 8.1935e-1, 7.3643e-1, 6.6011e-1, 5.9002e-1, 5.2579e-1, 4.6706e-1,
  4.1351e-1, 3.6480e-1, 3.1194e-1, 2.6660e-1, 2.2786e-1, 1.9476e-1, 1.6647e-1, 1.4230e-1, 1.2165e-1, 1.0400e-1,
  8.8910e-2, 7.5715e-2, 6.4510e-2, 5.5006e-2, 4.6938e-2, 4.0084e-2, 3.4257e-2, 2.9298e-2, 2.5076e-2, 2.1478e-2,
  1.8410e-2, 1.5792e-2, 1.3555e-2, 1.1573e-2, 9.8874e-3, 8.4634e-3, 7.2579e-3, 6.2355e-3, 5.3666e-3, 4.6268e-3,
  3.9957e-3, 3.4564e-3, 2.9948e-3, 2.5989e-3, 2.2589e-3, 1.9663e-3, 1.7142e-3, 1.4965e-3, 1.3167e-3, 1.1628e-3,
  1.0269e-3, 9.0690e-4, 8.0562e-4, 7.1791e-4, 6.3901e-4, 5.6810e-4, 5.0445e-4, 4.4738e-4, 3.9627e-4, 3.5054e-4,
  3.0968e-4, 2.7321e-4, 2.4071e-4, 2.1178e-4, 1.8605e-4, 1.6321e-4, 1.4296e-4, 1.2503e-4, 1.0917e-4, 9.5171e-5,
  8.2829e-5, 7.1966e-5, 6.2374e-5, 5.3824e-5, 4.6386e-5, 3.9921e-5, 3.4311e-5, 2.9448e-5, 2.5239e-5, 2.1600e-5,
  1.8458e-5, 1.5750e-5, 1.3418e-5, 1.1414e-5, 9.6940e-6, 8.2196e-6, 6.958e-6, 5.824e-6, 4.875e-6, 4.081e-6,
  3.416e-6, 2.860e-6, 2.393e-6, 2.000e-6, 1.670e-6, 1.393e-6, 1.162e-6, 9.685e-7, 8.071e-7, 6.725e-7,
  5.604e-7, 4.695e-7, 3.935e-7, 3.300e-7, 2.769e-7, 2.325e-7, 1.954e-7, 1.643e-7, 1.381e-7, 1.161e-7,
  9.708e-8, 8.111e-8, 6.838e-8, 5.811e-8, 4.975e-8, 4.289e-8, 3.720e-8, 3.246e-8, 2.847e-8, 2.509e-8,
  2.222e-8,
]

const stepM = 1000
const maxAltitudeM = (densityKgM3.length - 1) * stepM
const logDensity = densityKgM3.map(Math.log)

/** Log-linear interpolation within the 0–120 km entry envelope. */
export const standard1976: DensityProfile = Object.freeze({
  densityAt(altitudeM: number) {
    if (!Number.isFinite(altitudeM) || altitudeM < 0 || altitudeM > maxAltitudeM) {
      throw new RangeError('Geometric altitude outside the standard atmosphere table')
    }
    const index = altitudeM / stepM
    const i = Math.floor(index)
    const fraction = index - i
    if (fraction === 0) return densityKgM3[i]!
    return Math.exp(logDensity[i]! + fraction * (logDensity[i + 1]! - logDensity[i]!))
  },
})

/** Isothermal reference profile. A zero reference density models vacuum. */
export function exponentialAtmosphere(
  referenceDensityKgM3: number,
  scaleHeightM: number,
  referenceAltitudeM = 0,
): DensityProfile {
  if (
    !Number.isFinite(referenceDensityKgM3) ||
    referenceDensityKgM3 < 0 ||
    !Number.isFinite(scaleHeightM) ||
    scaleHeightM <= 0 ||
    !Number.isFinite(referenceAltitudeM)
  ) {
    throw new RangeError('Invalid exponential atmosphere parameters')
  }
  return Object.freeze({
    densityAt(altitudeM: number) {
      if (!Number.isFinite(altitudeM)) throw new RangeError('Invalid geometric altitude')
      if (referenceDensityKgM3 === 0) return 0
      const density =
        referenceDensityKgM3 * Math.exp((referenceAltitudeM - altitudeM) / scaleHeightM)
      if (!Number.isFinite(density) || density === 0) {
        throw new RangeError('Exponential density outside representable range')
      }
      return density
    },
  })
}
