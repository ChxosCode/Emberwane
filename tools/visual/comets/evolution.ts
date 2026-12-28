import type { CometActivity } from '../../../src/astronomy/comets/activity'

// Standard deviations in angular degrees. Each lobe has unit integral
// on the small tangent plane, including when convolved with the pixel PSF.
// The inner two share the same light budget as the diffuse outer coma.
export function comaProfile(a: CometActivity) {
  const d = a.comaDiameterDeg
  const c = a.condensation / 9
  const core = 0.014 + 0.136 * c * c
  const inner = 0.12 + 0.21 * c
  const halo = 0.18 + 0.24 * (1 - c)
  return {
    sigma: [d * 0.019, d * (0.19 - 0.09 * c), d * 0.26, d * 0.53] as const,
    weights: [core, inner, 1 - core - inner - halo, halo] as const,
  }
}

// Separate from the integrated coma photometry. Provisional projected
// tail scales preserve the Hybrid density map until the C.2.2 dust study.
export function tailLight(a: CometActivity) {
  const hale = a.id === 'hale-bopp',
    fan = a.id === 'mcnaught'
  return {
    dust: (fan ? 0.84 : hale ? 0.66 : 0.39) * a.dustActivity,
    plasma: (fan ? 0.06 : hale ? 0.56 : 0.094) * a.gasActivity,
  }
}
