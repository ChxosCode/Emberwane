import type { AppearanceSettings } from './index'

export interface OpticalProfile {
  /** Gaussian standard deviations in drawing-buffer pixels. */
  readonly sigma: readonly [number, number, number]
  /** Core, envelope and broad wings, in fractions of received light. */
  readonly weight: readonly [number, number, number]
  readonly radius: number
}

/** Match a finite pixel's variance (1/12 px²) and retain enough samples
 * across a very narrow core to limit flicker at fractional pixel centers. */
export function opticalProfile(
  { corePx, envelope, glare }: Pick<AppearanceSettings, 'corePx' | 'envelope' | 'glare'>,
  dpr = 1,
): OpticalProfile {
  if (!(
    corePx > 0 &&
    dpr > 0 &&
    envelope >= 0 &&
    glare >= 0 &&
    envelope + glare <= 1 &&
    Number.isFinite(corePx * dpr)
  ))
    throw new RangeError('Invalid meteor width, pixel ratio or light fractions')
  const spread = (s: number) => Math.max(0.68, Math.sqrt((s * dpr) ** 2 + 1 / 12))
  const core = spread(corePx)
  const shell = spread(1.2 + corePx * 1.3)
  const halo = spread(5.8 + corePx * 1.6)
  return {
    sigma: [core, shell, halo],
    weight: [1 - (envelope + glare), envelope, glare],
    radius: 4.5 * (glare ? halo : envelope ? shell : core),
  }
}

/** Constant presentation calibration shared with the shader. A magnitude
 * zero point at default focus has a central response close to the catalog.
 * This scaling is applied once, after summing normalized image kernels. */
export const referenceArea = 3.8
export function peakLevel(intensity: number) {
  return 1.48 * 1.1 * -Math.expm1(-3.5 * (Math.max(0, intensity) * referenceArea) ** 0.45)
}

// Abramowitz & Stegun 7.1.26. Taking a difference of opposite tails of the
// normal CDF avoids precision loss near a short streak's distant wings.
function tail(x: number) {
  const t = 1 / (1 + 0.231641888 * Math.abs(x))
  return (
    0.5 *
    t *
    (0.254829592 + t * (-0.284496736 + t * (1.421413741 + t * (-1.453152027 + t * 1.061405429)))) *
    Math.exp(-0.5 * x * x)
  )
}

/** Analytic average of a circular Gaussian translated through a straight
 * projected interval. The origin is midway between the projected endpoints.
 * Short sweeps use the matching second moment to avoid subtracting two
 * almost identical CDFs. Parallels the WebGL implementation in sweep.frag. */
export function sweptKernel(
  { sigma, weight, radius }: OpticalProfile,
  alongPx: number,
  acrossPx: number,
  lengthPx = 0,
) {
  const x = Math.abs(alongPx)
  if (x > radius + lengthPx / 2 || Math.abs(acrossPx) > radius) return 0
  const d2 = Math.max(0, x - lengthPx / 2) ** 2 + acrossPx ** 2
  let value = 0
  for (let i = 0; i < 3; i++) {
    if (!weight[i]) continue
    const s = sigma[i]!
    const limit2 = (4.5 * s) ** 2
    if (d2 >= limit2) continue
    const ramp = Math.max(0, (d2 / limit2 - 0.84) / 0.16)
    const fraction = weight[i]! * (1 - ramp * ramp * (3 - 2 * ramp))
    const u = x / s
    const l = lengthPx / s
    const v = acrossPx / s
    let along: number
    if (l < 0.35) {
      const variance = 1 + (l * l) / 12
      along = Math.exp((-0.5 * u * u) / variance) / Math.sqrt(2 * Math.PI * variance)
    } else {
      const a = u - 0.5 * l,
        b = u + 0.5 * l
      along = Math.max(0, (a < 0 ? 1 - tail(a) : tail(a)) - tail(b)) / l
    }
    value += (fraction * along * Math.exp(-0.5 * v * v)) / (Math.sqrt(2 * Math.PI) * s * s)
  }
  return value
}
