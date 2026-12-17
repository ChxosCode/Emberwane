import { standard1976, type DensityProfile } from '../atmosphere'
import {
  analyzeLight,
  gmnPhotometry,
  opticalSample,
  type LightPoint,
  type Photometry,
} from '../photometry'
import { equivalentDiameterM } from './body'
import { entryPath, scale, type EntryInput } from './path'
import { propagate, type SolverLimits } from './propagate'
import { referenceMaterial, thermalRates, validateThermal, type ThermalSettings } from './thermal'
import { thermalStep, type Evaluate, type ThermalMotion } from './thermalStep'

export interface ThermalOptions extends Partial<SolverLimits>, Partial<ThermalSettings> {
  readonly atmosphere?: DensityProfile
  readonly initialTemperatureK?: number
  readonly photometry?: Photometry
  /** Absolute magnitude at the 100 km reference distance. */
  readonly thresholdMag?: number
  /** Positive diagnostic mass loss threshold, independent of optical response. */
  readonly evaporationOnsetKgS?: number
  readonly onSample?: (state: ThermalState) => void
}

function snapshot(
  path: ReturnType<typeof entryPath>,
  config: ThermalSettings,
  motion: ThermalMotion,
  rates: ReturnType<Evaluate>,
  elapsedS: number,
  initialTemperatureK: number,
  beforeJumpW?: number,
) {
  const { material: m, surfaceMassFraction: f } = config
  const { massKg, speedMS, temperatureK, coreTemperatureK } = motion
  // Enthalpy is relative to entry temperature. Include the sensible heat
  // carried away by material leaving the shrinking surface.
  const sensibleJ =
    m.specificHeatJKgK *
    massKg *
    (f * temperatureK + (1 - f) * coreTemperatureK - initialTemperatureK)
  const ablationJ = m.heatOfAblationJKg * (path.massKg - massKg)
  const thermalResidualJ =
    motion.heatingJ - motion.radiationJ - ablationJ - sensibleJ - motion.carriedJ
  return Object.freeze({
    ...motion,
    ...rates.physics,
    ...rates.optical,
    altitudeM: rates.altitudeM,
    airDensityKgM3: rates.airDensityKgM3,
    carriedW: rates.carriedW,
    ...(beforeJumpW === undefined ? {} : { beforeJumpW }),
    usedExtrapolation: motion.usedExtrapolation || rates.optical.extrapolated,
    elapsedS,
    sensibleJ,
    ablationJ,
    thermalResidualJ,
    diameterM: equivalentDiameterM(massKg, m.bulkDensityKgM3),
    kineticJ: 0.5 * massKg * speedMS ** 2,
    positionEcefM: Object.freeze(path.positionAt(motion.distanceM)),
    velocityEcefMS: Object.freeze(scale(path.direction, speedMS)),
  })
}
export type ThermalState = ReturnType<typeof snapshot>

// Both diagnostic and sky solutions follow this integration path. Only
// the diagnostic caller materializes the full state at every accepted step.
function prepareThermal(entry: EntryInput, options: ThermalOptions) {
  const {
    initialTemperatureK = 280,
    backgroundTemperatureK = 280,
    material = referenceMaterial,
    surfaceMassFraction = 1,
    law = 'evaporation',
    atmosphere = standard1976,
    photometry: calibration = gmnPhotometry,
    thresholdMag = 6.5,
    evaporationOnsetKgS = 1e-9,
  } = options
  const config = Object.freeze({
    law,
    material: Object.freeze({ ...material }),
    surfaceMassFraction,
    backgroundTemperatureK,
  })
  validateThermal(config)
  const photometry: Photometry =
    calibration.id === 'camo'
      ? Object.freeze({ ...calibration, validity: Object.freeze({ ...calibration.validity }) })
      : Object.freeze({ ...calibration })
  const boilingK = material.referenceTemperatureK
  if (
    !(Number.isFinite(initialTemperatureK) && initialTemperatureK > 0) ||
    (law === 'threshold' && initialTemperatureK > boilingK) ||
    !(Number.isFinite(evaporationOnsetKgS) && evaporationOnsetKgS > 0) ||
    !Number.isFinite(thresholdMag)
  )
    throw new RangeError('Invalid initial temperature or milestone threshold')
  const path = entryPath(entry)
  const state: ThermalMotion = {
    massKg: path.massKg,
    speedMS: path.speedMS,
    distanceM: 0,
    temperatureK: initialTemperatureK,
    coreTemperatureK: initialTemperatureK,
    heatingJ: 0,
    radiationJ: 0,
    carriedJ: 0,
    opticalJ: 0,
    usedExtrapolation: false,
  }
  const evaluate: Evaluate = (p, preBoiling) => {
    const altitudeM = path.altitudeAt(p.distanceM)
    const airDensityKgM3 = atmosphere.densityAt(altitudeM)
    const rates = thermalRates(config, p, airDensityKgM3, preBoiling)
    const carriedW =
      config.material.specificHeatJKgK * (p.temperatureK - initialTemperatureK) * rates.massLossKgS
    const optical = opticalSample(photometry, p.massKg, p.speedMS, rates.dissipationW)
    return { physics: rates, optical, altitudeM, airDensityKgM3, carriedW }
  }
  const initialRates = evaluate(state, false)
  const initial = snapshot(path, config, state, initialRates, 0, initialTemperatureK)

  function integrate(
    record: (
      motion: ThermalMotion,
      elapsedS: number,
      rates: ReturnType<Evaluate>,
      beforeJumpW?: number,
    ) => void,
  ) {
    const points: LightPoint[] = []
    // The accepted rates are exactly the next RK4 first stage, including
    // retries and terminal bisection. A boiling jump uses its right limit.
    let acceptedRates = initialRates
    let previousK = initialTemperatureK
    function accept(motion: ThermalMotion, elapsedS: number) {
      const crossesBoiling =
        law === 'threshold' && previousK < boilingK && motion.temperatureK === boilingK
      const beforeJumpW = crossesBoiling ? evaluate(motion, true).optical.opticalW : undefined
      if (elapsedS !== 0) acceptedRates = evaluate(motion, false)

      previousK = motion.temperatureK
      const {
        altitudeM,
        optical: { opticalW },
      } = acceptedRates
      const point = { elapsedS, altitudeM, opticalW, opticalJ: motion.opticalJ }
      points.push(beforeJumpW === undefined ? point : { ...point, beforeJumpW })
      record(motion, elapsedS, acceptedRates, beforeJumpW)
    }
    const { steps, termination } = propagate(
      path,
      state,
      options,
      (from, h) => thermalStep(config, evaluate, from, h, acceptedRates),
      accept,
      law === 'threshold'
        ? {
            crossed: (a, b) => a.temperatureK < boilingK && b.temperatureK >= boilingK,
            snap: (p) => ({
              ...p,
              temperatureK: boilingK,
              coreTemperatureK: surfaceMassFraction === 1 ? boilingK : p.coreTemperatureK,
            }),
          }
        : undefined,
    )
    return { steps, termination, light: analyzeLight(points, photometry, thresholdMag) }
  }
  return { config, path, initial, initialTemperatureK, evaporationOnsetKgS, photometry, integrate }
}

/** Solve one incident body. Co-rotating air, straight ECEF path. Neither
 * photometry nor diagnostic thresholds feed back into the physical equations. */
export function solveThermal(entry: EntryInput, options: ThermalOptions = {}) {
  const { id: entryId, utcMs: entryUtcMs } = entry
  const { onSample } = options
  const { config, path, initial, initialTemperatureK, evaporationOnsetKgS, photometry, integrate } =
    prepareThermal(entry, options)
  let final = initial
  let peakTemperature = initial,
    peakMassLoss = initial,
    peakDissipation = initial
  let heatingOnset =
    initial.temperatureKS > 0 ? { elapsedS: 0, altitudeM: initial.altitudeM } : null
  let onset =
    initial.massLossKgS >= evaporationOnsetKgS
      ? { elapsedS: 0, altitudeM: initial.altitudeM }
      : null
  const { steps, termination, light } = integrate((motion, elapsedS, rates, beforeJumpW) => {
    const crossesBoiling = beforeJumpW !== undefined
    const sample =
      elapsedS === 0
        ? initial
        : snapshot(path, config, motion, rates, elapsedS, initialTemperatureK, beforeJumpW)
    function crossing(frac: number) {
      return {
        elapsedS: final.elapsedS + frac * (elapsedS - final.elapsedS),
        altitudeM: final.altitudeM + frac * (sample.altitudeM - final.altitudeM),
      }
    }
    if (!heatingOnset && sample.temperatureKS > 0)
      heatingOnset = crossing(-final.temperatureKS / (sample.temperatureKS - final.temperatureKS))
    if (!onset && sample.massLossKgS >= evaporationOnsetKgS) {
      const frac = crossesBoiling
        ? 1
        : (evaporationOnsetKgS - final.massLossKgS) / (sample.massLossKgS - final.massLossKgS)
      onset = crossing(frac)
    }
    if (sample.temperatureK > peakTemperature.temperatureK) peakTemperature = sample
    if (sample.massLossKgS > peakMassLoss.massLossKgS) peakMassLoss = sample
    if (sample.dissipationW > peakDissipation.dissipationW) peakDissipation = sample
    final = sample
    onSample?.(sample)
  })
  return Object.freeze({
    entryId,
    entryUtcMs,
    config,
    photometry,
    initial,
    final,
    steps,
    termination,
    dissipatedJ: initial.kineticJ - final.kineticJ,
    heatingOnset: heatingOnset && Object.freeze(heatingOnset),
    evaporationOnsetKgS,
    evaporationOnset: onset && Object.freeze(onset),
    peakTemperature,
    peakMassLoss,
    peakDissipation,
    light,
  })
}
export type ThermalSolution = ReturnType<typeof solveThermal>

/** Single-temperature background model. The callback runs only at accepted
 * steps, including the shell crossing and the final cutoff exactly once. */
export function solveThermalMotion(
  entry: EntryInput,
  record: (seconds: number, distanceM: number, speedMS: number, opticalW: number) => void,
  material: ThermalSettings['material'] = referenceMaterial,
) {
  const { integrate } = prepareThermal(entry, { material })
  let terminalMassKg = 0
  const { termination, light } = integrate((s, time, rates) => {
    terminalMassKg = s.massKg
    record(time, s.distanceM, s.speedMS, rates.optical.opticalW)
  })
  return { termination, light, terminalMassKg }
}
