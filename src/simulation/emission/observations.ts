/**
 * Selected Geminids from Vojáček et al. (2015), VizieR J/A+A/580/A67, table6.dat.
 * Path-integrated Mg I-2, Na I-1 and Fe I-15 multiplet energies in J/sr.
 * Keep the original totals so ratios can be derived without intermediate rounding.
 * https://doi.org/10.26093/cds/vizier.35800067 · see docs/emission-validation.md
 */
export const geminidLines = [
  { id: 'SX333', mg: 15, na: 2.55, fe: 7.03 },
  { id: 'SX336', mg: 29.1, na: 15.8, fe: 10.9 },
  { id: 'SX337', mg: 5.2, na: 0.576, fe: 2.42 },
  { id: 'SX398', mg: 2.08, na: 0.395, fe: 1.07 },
] as const
