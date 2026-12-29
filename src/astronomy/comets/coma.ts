import type { CometActivity } from './activity'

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
