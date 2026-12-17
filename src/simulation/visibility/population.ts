// Offline, paired population study. Keep only scalar diagnostics from each
// integration, so conditions can share a trajectory without retaining a sky.
import type { ObserverSite } from '../../astronomy/earth'
import { enuToHorizontal } from '../../astronomy/frames'
import { magnitude } from '../../astronomy/vector'
import { structuralSettings } from '../fragmentation/settings'
import {
  assertEntryShower,
  geminidShower,
  modelReason,
  prepareShower,
  resolveDefaults,
  type ProfileChoice,
  type ShowerDefinition,
  type StructureChoice,
} from '../showers'
import type { Entry } from '../arrivals'
import { createFlight, magnitudeFromIntensity, type Flight } from '../flights/model'
import { flightObserver, receivedIntensity, receivedMagnitude } from '../flights/observer'
import {
  empiricalSolution,
  motionSolution,
  solveMotion,
  type FlightSolution,
  type MotionSolution,
} from '../solutions'
import { extinctionMag } from './atmosphere'
import type { Conditions, Environment } from './environment'
import { assessSolution, environmentAtPeak } from './sightings'

export const skyModels = ['empirical', 'classical', 'thermal'] as const
type SkyModel = (typeof skyModels)[number]

function sample(f: FlightSolution | MotionSolution) {
  const { intervals, peak, fwhmS, opticalJ } = f.light
  return {
    peakMs: f.peakMs,
    peakKm: peak ? peak.altitudeM / 1000 : null,
    peakMag: peak?.absoluteMag ?? null,
    entryToEndS: (f.endMs - f.entry.utcMs) / 1000,
    fwhmMs: fwhmS === null ? null : 1000 * fwhmS,
    startKm: intervals.length ? intervals[0]!.startAltitudeM / 1000 : null,
    stopKm: intervals.length ? intervals[intervals.length - 1]!.endAltitudeM / 1000 : null,
    brightMs: 1000 * intervals.reduce((sum, i) => sum + i.endS - i.startS, 0),
    opticalJ,
    finalMg: 'terminalMassKg' in f ? f.terminalMassKg * 1e6 : null,
    finalKmS: magnitude(f.sampleMotion(f.endMs)!.velocity),
    exit: f.termination === 'exit',
  }
}
type Sample = ReturnType<typeof sample>

function report() {
  return {
    candidates: 0,
    expected: 0,
    seen: 0,
    at2: 0,
    at3: 0,
    bins: [0, 0, 0, 0],
  }
}

function modelResults(conditions: readonly Conditions[]) {
  return {
    samples: [] as Sample[],
    delays: [] as number[],
    magnitudeChanges: [] as number[],
    minuteChanges: 0,
    gained: 0,
    lost: 0,
    shared: 0,
    reports: conditions.map(report),
  }
}

/** The physical cohort is selected by crossing time and direction. The sky
 * report counts by each solution's own peak time, even for earlier entries.
 * Empirical discovery and numerical discovery have independent lookbacks. */
export function comparePopulation(
  site: ObserverSite,
  fromMs: number,
  toMs: number,
  conditions: readonly Conditions[],
  entries: readonly Entry[],
  empirical: readonly Flight[],
  profile: ProfileChoice = 'population',
  realization = 0,
  structure: StructureChoice = 'population',
  definition: ShowerDefinition = geminidShower,
) {
  const shower = prepareShower(definition)
  for (const model of skyModels) {
    const reason = modelReason(shower, model)
    if (reason) throw new RangeError(reason)
  }
  for (const flight of empirical) assertEntryShower(shower, flight.entry)
  const observer = flightObserver(site)
  const arrivals: { massMg: number; angleDeg: number }[] = []
  const results = {
    empirical: modelResults(conditions),
    classical: modelResults(conditions),
    thermal: modelResults(conditions),
  }
  const skies = new Map<number, Environment[]>()
  function score(model: SkyModel, f: Flight | MotionSolution, cohort: boolean) {
    const peakInWindow = f.peakMs >= fromMs && f.peakMs < toMs && f.peakIntensity > 0
    if (!cohort && !peakInWindow) return false
    const second = Math.floor(f.peakMs / 1000)
    let environments = skies.get(second)
    if (!environments) {
      environments = conditions.map((c) => environmentAtPeak(f, site, c, shower))
      skies.set(second, environments)
    }
    let candidate = false
    for (const [index, env] of environments.entries()) {
      // Only the first scenario feeds the same-entry candidate comparison.
      if (!peakInWindow && index > 0) break
      const sighting = assessSolution(f, observer, env)
      if (index === 0) candidate = sighting.probability > 0
      if (!peakInWindow || !Number.isFinite(sighting.receivedMag)) continue
      const r = results[model].reports[index]!
      if (f.peakMagnitude <= 2) r.at2++
      if (f.peakMagnitude <= 3) r.at3++
      if (sighting.probability > 0) r.candidates++
      const { referenceProbability: p, referenceMs } = sighting
      if (!p) continue
      r.expected += p
      if (sighting.seen) r.seen++
      // Reference-field magnitude in the same convention as bench:visibility.
      const k = env.conditions.extinction
      let mag: number
      if ('sampleMotion' in f && f.system) {
        mag = receivedMagnitude(observer, f, referenceMs, k) - k
      } else if ('sampleMotion' in f) {
        const motion = f.sampleMotion(referenceMs)!
        const { enu } = observer.direction(motion.position)
        mag = magnitudeFromIntensity(receivedIntensity(motion.intensity, magnitude(enu)))
        mag += extinctionMag(enuToHorizontal(enu).altitudeDeg, k) - k
      } else {
        const point = observer.measure(f, referenceMs)
        mag = point.apparentMag + extinctionMag(point.altitudeDeg, k) - k
      }
      const bin = mag < 0 ? 0 : mag < 2 ? 1 : mag < 4 ? 2 : 3
      r.bins[bin] = r.bins[bin]! + p
    }
    return candidate
  }

  // Score each empirical ID once, including peaks from earlier crossings
  // outside the numerical lookback. Retain neither model's trajectory here.
  const original = new Map(empirical.map((flight) => [flight.entry.id, flight]))
  for (const entry of entries) {
    const population = assertEntryShower(shower, entry)
    const settings = resolveDefaults(shower, population.id, profile, structure)
    const cohort =
      entry.utcMs >= fromMs &&
      entry.utcMs < toMs &&
      observer.direction(entry.positionEcefKm).enu.z >= 0
    const base = original.get(entry.id) ?? (cohort ? createFlight(entry, shower) : null)
    original.delete(entry.id)
    const baselineCandidate = base ? score('empirical', base, cohort) : false
    if (cohort) {
      arrivals.push({ massMg: entry.massMg, angleDeg: entry.entryAngleDeg })
      const solution = empiricalSolution(entry, shower)
      if (solution) results.empirical.samples.push(sample(solution))
    }
    for (const model of ['classical', 'thermal'] as const) {
      const trace = solveMotion(
        entry,
        model,
        settings.profile,
        realization,
        model === 'thermal'
          ? structuralSettings(entry, settings.structure, settings.profile, realization)
          : undefined,
      )
      if (trace.termination === 'step-limit' || trace.termination === 'time-limit')
        throw new Error('Incomplete ' + model + ' solution for ' + entry.id)
      const solution = motionSolution(trace)
      const candidate = score(model, solution, cohort)
      if (!cohort) continue
      const r = results[model]
      r.samples.push(sample(solution))
      if (candidate && baselineCandidate) r.shared++
      else if (candidate) r.gained++
      else if (baselineCandidate) r.lost++
      if (!base || !solution.light.peak) continue
      r.delays.push(solution.peakMs - base.peakMs)
      r.magnitudeChanges.push(solution.peakMagnitude - base.peakMagnitude)
      if (Math.floor(solution.peakMs / 60000) !== Math.floor(base.peakMs / 60000)) r.minuteChanges++
    }
  }
  for (const flight of original.values()) score('empirical', flight, false)
  return { arrivals, results }
}

/** Across independent shower seeds. For a model difference, pair first,
 * preserving the covariance of the common incoming population. */
export function estimate(values: readonly number[]) {
  if (!values.length) throw new RangeError('Expected at least one shower seed')
  const mean = values.reduce((sum, x) => sum + x, 0) / values.length
  const n = values.length
  const squared = values.reduce((sum, x) => sum + (x - mean) ** 2, 0)
  return { mean, se: n > 1 ? Math.sqrt(squared / (n * (n - 1))) : null }
}
