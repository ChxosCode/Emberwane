import type { Motion } from './integrator'
import type { ThermalPoint, ThermalSettings, thermalRates } from './thermal'
import type { OpticalSample } from '../photometry'

export interface Phase extends Motion, ThermalPoint {}

export interface ThermalMotion extends Phase {
  readonly heatingJ: number
  readonly radiationJ: number
  readonly carriedJ: number
  readonly opticalJ: number
  readonly usedExtrapolation: boolean
}

export interface Rates {
  readonly physics: ReturnType<typeof thermalRates>
  readonly optical: OpticalSample
  readonly altitudeM: number
  readonly airDensityKgM3: number
  readonly carriedW: number
}
export type Evaluate = (p: Phase, preBoiling: boolean) => Rates

/** Classical RK4 over the five coupled variables. In the uniform model
 * coreTemperatureK follows the same derivative as temperatureK. */
export function thermalStep(
  config: ThermalSettings,
  evaluate: Evaluate,
  from: ThermalMotion,
  h: number,
  first: Rates,
): ThermalMotion | null {
  const preBoiling =
    config.law === 'threshold' && from.temperatureK < config.material.referenceTemperatureK
  function safe(p: Phase) {
    return (
      p.massKg >= 0.95 * from.massKg &&
      p.speedMS >= 0.95 * from.speedMS &&
      Math.abs(p.temperatureK - from.temperatureK) <= Math.min(40, 0.05 * from.temperatureK) &&
      Math.abs(p.coreTemperatureK - from.coreTemperatureK) <=
        Math.min(40, 0.05 * from.coreTemperatureK)
    )
  }
  function advance(p: Phase, rate: Rates['physics'], dt: number): Phase {
    return {
      distanceM: from.distanceM + dt * p.speedMS,
      speedMS: from.speedMS - dt * rate.decelerationMS2,
      massKg: from.massKg - dt * rate.massLossKgS,
      temperatureK: from.temperatureK + dt * rate.temperatureKS,
      coreTemperatureK: from.coreTemperatureK + dt * rate.coreTemperatureKS,
    }
  }
  // A small net temperature slope alone cannot detect stiffness near
  // evaporative equilibrium. Limit the slope of the cooling response too.
  const a = first.physics
  if (h * a.relaxationPerS > 0.8) return null
  const p2 = advance(from, a, h / 2)
  if (!safe(p2)) return null
  const second = evaluate(p2, preBoiling)
  const b = second.physics
  const p3 = advance(p2, b, h / 2)
  if (h * b.relaxationPerS > 0.8 || !safe(p3)) return null
  const third = evaluate(p3, preBoiling)
  const c = third.physics
  const p4 = advance(p3, c, h)
  if (h * c.relaxationPerS > 0.8 || !safe(p4)) return null
  const fourth = evaluate(p4, preBoiling)
  const d = fourth.physics
  if (h * d.relaxationPerS > 0.8) return null
  function sum(r1: number, r2: number, r3: number, r4: number) {
    return (h / 6) * (r1 + 2 * r2 + 2 * r3 + r4)
  }
  const next = {
    distanceM: from.distanceM + sum(from.speedMS, p2.speedMS, p3.speedMS, p4.speedMS),
    speedMS:
      from.speedMS -
      sum(a.decelerationMS2, b.decelerationMS2, c.decelerationMS2, d.decelerationMS2),
    massKg: from.massKg - sum(a.massLossKgS, b.massLossKgS, c.massLossKgS, d.massLossKgS),
    temperatureK:
      from.temperatureK + sum(a.temperatureKS, b.temperatureKS, c.temperatureKS, d.temperatureKS),
    coreTemperatureK:
      from.coreTemperatureK +
      sum(a.coreTemperatureKS, b.coreTemperatureKS, c.coreTemperatureKS, d.coreTemperatureKS),
  }
  if (!safe(next)) return null
  // At boiling, a brief cooling excursion followed by reheating can be
  // hidden inside a single step. Resolve it before bracketing a new onset.
  if (
    config.law === 'threshold' &&
    !preBoiling &&
    next.temperatureK > config.material.referenceTemperatureK
  )
    return null

  // Average efficiency weighted by the four mechanical powers. Normalize
  // by actual kinetic loss so that a constant fraction conserves energy.
  const mechanicalJ = sum(a.dissipationW, b.dissipationW, c.dissipationW, d.dissipationW)
  const energyLostJ = 0.5 * (from.massKg * from.speedMS ** 2 - next.massKg * next.speedMS ** 2)
  const opticalJ =
    mechanicalJ > 0
      ? energyLostJ *
        (sum(
          first.optical.opticalW,
          second.optical.opticalW,
          third.optical.opticalW,
          fourth.optical.opticalW,
        ) /
          mechanicalJ)
      : 0
  return {
    ...next,
    heatingJ: from.heatingJ + sum(a.heatingW, b.heatingW, c.heatingW, d.heatingW),
    radiationJ: from.radiationJ + sum(a.radiationW, b.radiationW, c.radiationW, d.radiationW),
    carriedJ: from.carriedJ + sum(first.carriedW, second.carriedW, third.carriedW, fourth.carriedW),
    opticalJ: from.opticalJ + opticalJ,
    usedExtrapolation:
      from.usedExtrapolation ||
      first.optical.extrapolated ||
      second.optical.extrapolated ||
      third.optical.extrapolated ||
      fourth.optical.extrapolated,
  }
}
