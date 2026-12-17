// Offline verification harness. These controlled inputs have no sky identity.
import { WGS84 } from '../../astronomy/earth'
import { DEG } from '../../astronomy/frames'
import { ENTRY_KM } from '../arrivals'
import type { DensityProfile } from '../atmosphere'
import { analyzeLight, gmnPhotometry, type LightPoint } from '../photometry'
import {
  referenceBody,
  referenceLimits,
  referenceMaterial,
  solveEntry,
  solveThermal,
  type EntryInput,
  type PhysicalState,
  type SolverLimits,
  type ThermalState,
} from './index'

export type Model = 'classical' | 'thermal' | 'two-zone'

export function incident(massMg: number, speedKmS: number, angleDeg: number): EntryInput {
  return {
    id: [massMg, speedKmS, angleDeg].join('/'),
    utcMs: 0,
    massMg,
    positionEcefKm: { x: WGS84.equatorialRadiusKm + ENTRY_KM, y: 0, z: 0 },
    velocityEcefKmS: {
      x: -speedKmS * Math.sin(angleDeg * DEG),
      y: speedKmS * Math.cos(angleDeg * DEG),
      z: 0,
    },
  }
}

/** Classical m = m0 exp[σ(v²−v0²)/2]. At this initial mass the two stops coincide. */
export function transitionMg(speedKmS: number) {
  const { minMassKg, minSpeedMS } = referenceLimits
  return (
    1e6 *
    minMassKg *
    Math.exp((referenceBody.ablationS2M2 * ((1000 * speedKmS) ** 2 - minSpeedMS ** 2)) / 2)
  )
}

/** Check every accepted state, independently integrating mechanical power by trapezoids. */
export function probe(
  entry: EntryInput,
  model: Model,
  bulkDensityKgM3: number,
  limits: Partial<SolverLimits> & { atmosphere?: DensityProfile } = {},
) {
  const context = [model, entry.id, bulkDensityKgM3, limits.stepS].join('/')
  const points: LightPoint[] = []
  let first: PhysicalState | undefined, previous: PhysicalState | undefined
  let integral = 0,
    invariant = 0
  function check(s: PhysicalState) {
    first ??= s
    if (!(
      Number.isFinite(s.altitudeM) &&
      Number.isFinite(s.kineticJ) &&
      s.massKg > 0 &&
      s.speedMS > 0 &&
      s.massLossKgS >= 0 &&
      s.dissipationW >= 0 &&
      (!previous ||
        (s.elapsedS > previous.elapsedS &&
          s.distanceM > previous.distanceM &&
          s.massKg <= previous.massKg &&
          s.speedMS <= previous.speedMS &&
          s.kineticJ <= previous.kineticJ))
    ))
      throw new Error('Nonphysical accepted state ' + context)
    if (previous)
      integral += ((previous.dissipationW + s.dissipationW) * (s.elapsedS - previous.elapsedS)) / 2
    if (model === 'classical') {
      invariant = Math.max(
        invariant,
        Math.abs(
          Math.log(s.massKg / first.massKg) -
            (referenceBody.ablationS2M2 * (s.speedMS ** 2 - first.speedMS ** 2)) / 2,
        ),
      )
      points.push({
        elapsedS: s.elapsedS,
        altitudeM: s.altitudeM,
        opticalJ: gmnPhotometry.efficiency * (first.kineticJ - s.kineticJ),
        opticalW: gmnPhotometry.efficiency * s.dissipationW,
      })
    }
    previous = s
  }
  const result =
    model === 'classical'
      ? solveEntry(entry, {
          ...limits,
          body: { ...referenceBody, bulkDensityKgM3 },
          onSample: check,
        })
      : solveThermal(entry, {
          ...limits,
          material: { ...referenceMaterial, bulkDensityKgM3 },
          surfaceMassFraction: model === 'thermal' ? 1 : 0.25,
          onSample(s: ThermalState) {
            check(s)
            if (!(
              s.temperatureK > 0 &&
              s.coreTemperatureK > 0 &&
              Number.isFinite(s.thermalResidualJ)
            ))
              throw new Error('Invalid thermal state ' + context)
          },
        })
  const { initial, final, dissipatedJ, steps, termination } = result
  const light = 'light' in result ? result.light : analyzeLight(points, gmnPhotometry, 6.5)
  const peak = light.peak
  if (
    !peak ||
    ![peak.altitudeM, peak.absoluteMag, peak.elapsedS, light.opticalJ].every(Number.isFinite) ||
    termination === 'step-limit' ||
    termination === 'time-limit'
  )
    throw new Error('Incomplete flight ' + context)
  const workError = Math.abs(integral / dissipatedJ - 1)
  const heatError =
    'light' in result ? Math.abs(result.final.thermalResidualJ / result.final.heatingJ) : 0
  const opticalError = Math.abs(light.opticalJ / (dissipatedJ * gmnPhotometry.efficiency) - 1)
  if (!(workError < 0.001 && heatError < 1e-6 && opticalError < 1e-8 && invariant < 1e-5))
    throw new Error(
      'Balance check ' +
        context +
        ' ' +
        JSON.stringify({ workError, heatError, opticalError, invariant }),
    )
  return {
    peak,
    light,
    final,
    termination,
    steps,
    workError,
    heatError,
    invariant,
    residualFraction: final.kineticJ / initial.kineticJ,
  }
}

type Probe = ReturnType<typeof probe>
export function differences(a: Probe, b: Probe) {
  return {
    peakM: Math.abs(a.peak.altitudeM - b.peak.altitudeM),
    peakMs: 1000 * Math.abs(a.peak.elapsedS - b.peak.elapsedS),
    peakMag: Math.abs(a.peak.absoluteMag - b.peak.absoluteMag),
    energyFraction: Math.abs(a.light.opticalJ / b.light.opticalJ - 1),
  }
}

export function refine(entry: EntryInput, model: Model, density = 2000) {
  const original = probe(entry, model, density)
  const worst = { peakM: 0, peakMs: 0, peakMag: 0, energyFraction: 0 }
  const signature = ({ light }: Probe) =>
    light.intervals.map((i) => [+i.clippedStart, +i.clippedEnd].join('')).join('/')
  for (const stepS of [0.0005, 0.00025]) {
    const finer = probe(entry, model, density, { stepS })
    const delta = differences(original, finer)
    if (
      original.termination !== finer.termination ||
      signature(original) !== signature(finer) ||
      !(
        delta.peakM <= 50 &&
        delta.peakMs <= 1 &&
        delta.peakMag <= 0.01 &&
        delta.energyFraction <= 0.001
      )
    )
      throw new Error(
        'Refinement failed ' +
          JSON.stringify({
            model,
            density,
            id: entry.id,
            stepS,
            delta,
            stops: [original.termination, finer.termination],
            clipping: [signature(original), signature(finer)],
          }),
      )
    for (const key of Object.keys(worst) as (keyof typeof worst)[])
      worst[key] = Math.max(worst[key], delta[key])
  }
  return { original, worst }
}
