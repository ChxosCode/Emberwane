import type { FragmentSettings } from '../fragmentation/types'
import { fragmentStride, systemTrace } from '../fragmentation/system'
import type { Entry } from '../arrivals'
import { resolveMaterial, type MaterialProfileId } from '../materials'
import {
  analyzeLight,
  camoPhotometry,
  constantPhotometry,
  gmnPhotometry,
  type LightPoint,
} from '../photometry'
import { solveEntry, solveThermal, type PhysicalState, type ThermalState } from '../physics'
import { scale } from '../physics/path'
import { field, type Experiment, type Trace } from './types'
import { supportsExperiment } from './experiment'

/** An experiment changes the air-relative state, leaving the parent
 * crossing, time, incident direction and original stream metadata intact. */
function trial(entry: Entry, values: Experiment): Entry {
  const { massMg, speedKmS } = values
  if (!supportsExperiment(values))
    throw new RangeError('Experiment outside the supported single-body range')
  return {
    ...entry,
    massMg,
    relativeKmS: speedKmS,
    velocityEcefKmS: scale(entry.velocityEcefKmS, speedKmS / entry.relativeKmS),
  }
}

export interface TraceOptions {
  readonly profile?: MaterialProfileId
  readonly breakup?: FragmentSettings
  readonly realization?: number
  readonly camo?: boolean
  readonly surfaceMassFraction?: number
}

/** Resolve the same physical contract on either side of the worker.
 * Material draws always use the original particle, before any trial edits. */
export function resolveTraceInputs(
  source: Entry,
  model: Trace['model'],
  experiment?: Experiment,
  options: TraceOptions = {},
) {
  if ((model === 'experiment') !== (experiment !== undefined))
    throw new RangeError('Expected parameters only for a trial')
  // Resolve from the original particle, independently of edits to mass and speed.
  const assigned = resolveMaterial(source, options.profile, options.realization)
  const entry = experiment ? trial(source, experiment) : source
  const surfaceMassFraction = options.surfaceMassFraction ?? 1
  const stride = options.breakup
    ? fragmentStride
    : model === 'classical'
      ? field.temperatureK
      : field.coreTemperatureK + Number(surfaceMassFraction < 1)
  const material = experiment
    ? {
        ...assigned.thermal,
        bulkDensityKgM3: experiment.densityKgM3,
        heatOfAblationJKg: experiment.heatMJkg * 1e6,
      }
    : assigned.thermal
  const photometry = experiment
    ? constantPhotometry(experiment.efficiencyPercent / 100)
    : options.camo
      ? camoPhotometry
      : gmnPhotometry
  return { assigned, entry, surfaceMassFraction, stride, material, photometry }
}

/** Worker-side only. Retain no complete state objects after the solve. */
export function solveTrace(
  source: Entry,
  model: Trace['model'],
  experiment?: Experiment,
  options: TraceOptions = {},
): Trace {
  const { assigned, entry, surfaceMassFraction, stride, material, photometry } = resolveTraceInputs(
    source,
    model,
    experiment,
    options,
  )
  if (options.breakup) {
    if (
      model === 'classical' ||
      photometry.id === 'camo' ||
      options.camo ||
      surfaceMassFraction !== 1
    )
      throw new RangeError('Fragmentation requires uniform thermal physics and fixed efficiency')
    const packed = systemTrace(
      entry,
      material,
      assigned.grainDensityKgM3,
      options.breakup,
      photometry,
      false,
    )
    return {
      ...packed,
      entry,
      model,
      photometry,
      experiment: experiment ? { ...experiment } : null,
      extrapolated: false,
      densityKgM3: material.bulkDensityKgM3,
    }
  }
  let buffer = new Float64Array(stride * 2048)
  let used = 0
  let maxDeceleration = 0
  let maxDecelerationMs = entry.utcMs

  function record(s: PhysicalState, opticalW: number) {
    if (s.decelerationMS2 > maxDeceleration) {
      maxDeceleration = s.decelerationMS2
      maxDecelerationMs = entry.utcMs + s.elapsedS * 1000
    }
    if (used === buffer.length) {
      const larger = new Float64Array(buffer.length * 2)
      larger.set(buffer)
      buffer = larger
    }
    buffer[used + field.seconds] = s.elapsedS
    buffer[used + field.distanceM] = s.distanceM
    buffer[used + field.speedMS] = s.speedMS
    buffer[used + field.massKg] = s.massKg
    buffer[used + field.decelerationMS2] = s.decelerationMS2
    buffer[used + field.massLossKgS] = s.massLossKgS
    buffer[used + field.dissipationW] = s.dissipationW
    buffer[used + field.opticalW] = opticalW
    used += stride
  }

  if (model === 'classical') {
    const points: LightPoint[] = []
    let initialJ = 0
    let loss = 0,
      power = 0
    let maxMassLossMs = entry.utcMs,
      maxDissipationMs = entry.utcMs
    const solution = solveEntry(entry, {
      body: assigned.classical,
      onSample(s) {
        if (s.elapsedS === 0) initialJ = s.kineticJ
        if (s.massLossKgS > loss) {
          loss = s.massLossKgS
          maxMassLossMs = entry.utcMs + 1000 * s.elapsedS
        }
        if (s.dissipationW > power) {
          power = s.dissipationW
          maxDissipationMs = entry.utcMs + 1000 * s.elapsedS
        }
        const opticalW = s.dissipationW * gmnPhotometry.efficiency
        points.push({
          elapsedS: s.elapsedS,
          altitudeM: s.altitudeM,
          opticalW,
          opticalJ: gmnPhotometry.efficiency * (initialJ - s.kineticJ),
        })
        record(s, opticalW)
      },
    })
    return {
      model,
      entry,
      knots: buffer.slice(0, used),
      stride,
      light: analyzeLight(points, gmnPhotometry, 6.5),
      photometry: gmnPhotometry,
      termination: solution.termination,
      extrapolated: false,
      experiment: null,
      densityKgM3: assigned.classical.bulkDensityKgM3,
      maxTemperatureMs: null,
      maxDecelerationMs,
      maxDissipationMs,
      maxMassLossMs,
      evaporationMs: null,
    }
  }

  const solution = solveThermal(entry, {
    material,
    photometry,
    surfaceMassFraction,
    onSample(s: ThermalState) {
      record(s, s.opticalW)
      const row = used - stride
      buffer[row + field.temperatureK] = s.temperatureK
      if (surfaceMassFraction < 1) buffer[row + field.coreTemperatureK] = s.coreTemperatureK
    },
  })
  const ms = (s: { elapsedS: number }) => entry.utcMs + 1000 * s.elapsedS
  return {
    model,
    entry,
    knots: buffer.slice(0, used),
    stride,
    light: solution.light,
    photometry,
    termination: solution.termination,
    experiment: experiment ? { ...experiment } : null,
    densityKgM3: material.bulkDensityKgM3,
    maxTemperatureMs: ms(solution.peakTemperature),
    maxDecelerationMs,
    maxDissipationMs: ms(solution.peakDissipation),
    maxMassLossMs: ms(solution.peakMassLoss),
    evaporationMs: solution.evaporationOnset ? ms(solution.evaporationOnset) : null,
    extrapolated: solution.final.usedExtrapolation,
  }
}

/** All branches share one packed buffer for both worker transfer and cache accounting. */
export function traceBytes(trace: Pick<Trace, 'knots'>) {
  return trace.knots.byteLength
}

export function traceTransfers(trace: Pick<Trace, 'knots'>): ArrayBuffer[] {
  return [trace.knots.buffer]
}
