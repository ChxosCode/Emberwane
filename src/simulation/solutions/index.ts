import { ecefToGeodetic } from '../../astronomy/earth'
import { type Vec3 } from '../../astronomy/vector'
import { standard1976 } from '../atmosphere'
import type { Entry } from '../arrivals'
import { createFlight, intensityAt, positionAt, type Flight } from '../flights/model'
import { geminidShower, type ShowerDefinition } from '../showers'
import {
  analyzeLight,
  gmnPhotometry,
  opticalSample,
  type LightPoint,
  type LightSummary,
} from '../photometry'
import { equivalentDiameterM } from '../physics/body'
import { ablationHistory, interpolate, lerp } from './interpolation'
import { rehydrateMotion, rehydrateDiagnostics } from '../fragmentation/system'
import {
  field,
  type FlightSolution,
  type MotionSample,
  type MotionSolution,
  type MotionTrace,
  type Trace,
} from './types'

export { componentSolution } from '../fragmentation/system'
export { previousUtc } from './interpolation'
export { solveTrace, traceTransfers, traceBytes, type TraceOptions } from './trace'
export { solveMotion } from './motion'
export type {
  AblationHistory,
  Experiment,
  FlightSample,
  FlightSolution,
  Model,
  MotionSample,
  MotionSolution,
  MotionTrace,
  Trace,
} from './types'

function atmosphere(position: Vec3) {
  const heightM = Math.max(0, Math.min(120000, ecefToGeodetic(position).elevationM))
  return { heightKm: heightM / 1000, densityKgM3: standard1976.densityAt(heightM) }
}

// Preserve exact 2C evaluation for replay and use the same 100 km power
// scale as the default numerical models for comparisons.
function empiricalLight(f: Flight): LightSummary {
  const power = (at: number) => intensityAt(f, at) * gmnPhotometry.zeroMagnitudeW
  const points: LightPoint[] = []
  let opticalJ = 0,
    previous = f.onsetMs
  function record(utcMs: number) {
    if (points.length && previous === utcMs) return
    opticalJ += ((utcMs - previous) / 1000) * power((previous + utcMs) / 2)
    points.push({
      elapsedS: (utcMs - f.entry.utcMs) / 1000,
      altitudeM: ecefToGeodetic(positionAt(f, utcMs)).elevationM,
      opticalW: power(utcMs),
      opticalJ,
    })
    previous = utcMs
  }
  // Include the exact peak even if most of the pulse is one shoulder.
  record(f.onsetMs)
  for (const end of [f.peakMs, f.endMs]) {
    const start = previous
    for (let i = 1; i <= 256; i++) record(start + (end - start) * (i / 256))
  }
  const light = analyzeLight(points, gmnPhotometry, 6.5)
  const peak =
    light.peak &&
    Object.freeze({
      elapsedS: (f.peakMs - f.entry.utcMs) / 1000,
      altitudeM: ecefToGeodetic(positionAt(f, f.peakMs)).elevationM,
      opticalW: power(f.peakMs),
      absoluteMag: f.peakMagnitude,
    })
  return Object.freeze({ ...light, peak })
}

export function empiricalSolution(
  entry: Entry,
  shower: ShowerDefinition = geminidShower,
): FlightSolution | null {
  const flight = createFlight(entry, shower)
  if (!flight) return null
  const { onsetMs, peakMs, endMs, peakIntensity, peakMagnitude } = flight
  const sampleMotion = (utcMs: number): MotionSample | null => {
    if (!(utcMs >= entry.utcMs && utcMs <= endMs)) return null
    return {
      position: positionAt(flight, utcMs),
      velocity: entry.velocityEcefKmS,
      intensity: intensityAt(flight, utcMs),
    }
  }
  return {
    model: 'empirical',
    entry,
    onsetMs,
    peakMs,
    endMs,
    peakIntensity,
    peakMagnitude,
    light: empiricalLight(flight),
    photometry: gmnPhotometry,
    termination: 'extinction',
    densityKgM3: null,
    experiment: null,
    extrapolated: false,
    maxTemperatureMs: null,
    maxMassLossMs: null,
    maxDecelerationMs: null,
    maxDissipationMs: null,
    evaporationMs: null,
    sampleMotion,
    sample(utcMs) {
      const motion = sampleMotion(utcMs)
      if (!motion) return null
      return {
        ...motion,
        ...atmosphere(motion.position),
        speedKmS: entry.relativeKmS,
        lagM: 0,
        opticalW: motion.intensity * gmnPhotometry.zeroMagnitudeW,
        massMg: null,
        temperatureK: null,
        coreTemperatureK: null,
        massLossMgS: null,
        decelerationKmS2: null,
        dissipationKW: null,
        efficiency: null,
        diameterMm: null,
        extrapolated: false,
      }
    },
  }
}

/** Rehydrate the compact observation trace after a worker handoff. */
export function motionSolution(trace: MotionTrace): MotionSolution {
  if (trace.layout) return rehydrateMotion(trace, trace.layout)
  const { model, entry, termination, photometry, light, terminalMassKg } = trace
  return {
    model,
    entry,
    termination,
    photometry,
    light,
    terminalMassKg,
    ...interpolate(trace).timeline,
  }
}

/** Rehydrate the diagnostic trace with an additional full-state sampler. */
export function numericalSolution(trace: Trace): FlightSolution {
  if (trace.layout) return rehydrateDiagnostics(trace, trace.layout)
  const { knots: k, stride, ...meta } = trace
  const { photometry } = meta
  const { timeline, locate, motion, speed0 } = interpolate(trace)
  return {
    ...meta,
    ...timeline,
    ...(meta.model === 'classical' ? {} : { ablation: ablationHistory(k, stride, locate) }),
    sample(utcMs) {
      const p = locate(utcMs)
      if (!p) return null
      const at = (column: number) => lerp(k[p.a + column]!, k[p.b + column]!, p.f)
      const massKg = at(field.massKg)
      const dissipationW = at(field.dissipationW)
      const { efficiency, extrapolated } = opticalSample(
        photometry,
        massKg,
        p.speedMS,
        dissipationW,
      )
      const model = motion(p)
      const thermal = meta.model !== 'classical'
      return {
        ...model,
        ...atmosphere(model.position),
        speedKmS: p.speedMS / 1000,
        lagM: Math.max(0, 1000 * speed0 * p.t - p.distanceM),
        opticalW: p.opticalW,
        massMg: massKg * 1e6,
        vaporizedMg: Math.max(0, meta.entry.massMg - massKg * 1e6),
        temperatureK: thermal ? at(field.temperatureK) : null,
        coreTemperatureK: stride > field.coreTemperatureK ? at(field.coreTemperatureK) : null,
        massLossMgS: at(field.massLossKgS) * 1e6,
        decelerationKmS2: at(field.decelerationMS2) / 1000,
        dissipationKW: dissipationW / 1000,
        diameterMm: equivalentDiameterM(massKg, meta.densityKgM3) * 1000,
        efficiency,
        extrapolated,
      }
    },
  }
}
