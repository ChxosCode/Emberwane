// Paired, level-horizon material comparisons. The 120 km cohort is fixed
// across draws. The peak window and candidate set can change independently.
import type { ObserverSite } from '../../astronomy/earth'
import { resolveMaterial, type MaterialProfileId } from '../materials'
import { flightObserver } from '../flights/observer'
import { createNumericalRegion } from '../flights/numericalRegion'
import type { NumericalModel } from '../flights/numericalSky'
import { motionSolution, solveMotion } from '../solutions'
import { geminidShower, modelReason, prepareShower, type ShowerDefinition } from '../showers'
import { defaultConditions, type Conditions, type Environment } from './environment'
import { assessSolution, environmentAtPeak } from './sightings'

export interface StudyWindow {
  shower?: ShowerDefinition
  site: ObserverSite
  seed: number
  startMs: number
  endMs: number
  model: NumericalModel
  conditions?: Conditions
}
interface Crossing {
  family: string
  density: number
  heightKm: number
  magnitude: number
  peakMs: number
  widthMs: number | null
  detectable: boolean
}

function group() {
  return { arrivals: 0, candidates: 0, expected: 0, seen: 0 }
}
export const ranges = ['Below 5.7 mg', '5.7–430 mg', 'Above 430 mg'] as const
export function observeMaterial(
  {
    site,
    seed,
    startMs,
    endMs,
    model,
    conditions = defaultConditions,
    shower: definition = geminidShower,
  }: StudyWindow,
  profile: MaterialProfileId,
  draw = 0,
) {
  const shower = prepareShower(definition)
  const reason = modelReason(shower, model)
  if (reason) throw new RangeError(reason)
  const observer = flightObserver(site)
  const crossings = new Map<string, Crossing>()
  const groups = ranges.map(group)
  const skies = new Map<number, Environment>()
  const inputs = createNumericalRegion(site, seed, profile, draw, 'intact', shower)(startMs, endMs)
  for (const e of inputs) {
    const crossing =
      e.utcMs >= startMs && e.utcMs < endMs && observer.direction(e.positionEcefKm).enu.z >= 0
    const g = groups[e.massMg < 5.7 ? 0 : e.massMg <= 430 ? 1 : 2]!
    const f = motionSolution(solveMotion(e, model, profile, draw))
    if (f.termination === 'time-limit' || f.termination === 'step-limit' || !f.light.peak)
      throw new Error('Incomplete material study flight ' + e.id)
    const inWindow = f.peakMs >= startMs && f.peakMs < endMs
    if (!crossing && !inWindow) continue
    const second = Math.floor(f.peakMs / 1000)
    let sky = skies.get(second)
    if (!sky) {
      sky = environmentAtPeak(f, site, conditions, shower)
      skies.set(second, sky)
    }
    const s = assessSolution(f, observer, sky)
    if (inWindow) {
      if (s.probability > 0) g.candidates++
      g.expected += s.referenceProbability
      if (s.seen) g.seen++
    }
    if (crossing) {
      g.arrivals++
      const material = resolveMaterial(e, profile, draw)
      crossings.set(e.id, {
        family: material.familyId,
        density: material.thermal.bulkDensityKgM3,
        heightKm: f.light.peak.altitudeM / 1000,
        magnitude: f.peakMagnitude,
        peakMs: f.peakMs,
        widthMs: f.light.fwhmS === null ? null : 1000 * f.light.fwhmS,
        detectable: s.probability > 0,
      })
    }
  }
  const expected = groups.reduce((n, g) => n + g.expected, 0)
  return { crossings, groups, expected }
}

export function pairCrossings(
  reference: ReadonlyMap<string, Crossing>,
  trial: ReadonlyMap<string, Crossing>,
) {
  if (trial.size !== reference.size) throw new Error('Unequal arrival counts')
  const differences = []
  for (const [key, c] of trial) {
    const original = reference.get(key)
    if (!original) throw new Error('Unmatched arrival ' + key)
    differences.push({
      family: c.family,
      density: c.density,
      heightKm: c.heightKm - original.heightKm,
      delayMs: c.peakMs - original.peakMs,
      mag: c.magnitude - original.magnitude,
      widthMs:
        c.widthMs === null || original.widthMs === null ? null : c.widthMs - original.widthMs,
      gained: c.detectable && !original.detectable,
      lost: !c.detectable && original.detectable,
      minuteChanged: Math.floor(c.peakMs / 60000) !== Math.floor(original.peakMs / 60000),
    })
  }
  return differences
}
