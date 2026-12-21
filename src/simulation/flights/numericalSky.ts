import type { ObserverSite } from '../../astronomy/earth'
import { structuralSettings } from '../fragmentation/settings'
import { SolverLimitError } from '../physics/solverLimit'
import type { Entry } from '../arrivals'
import {
  assertEntryShower,
  geminidShower,
  modelReason,
  prepareShower,
  resolveDefaults,
  type ProfileChoice,
  type StructureChoice,
  type ShowerDefinition,
} from '../showers'
import {
  motionSolution,
  solveMotion,
  traceBytes,
  type MotionSolution,
  type MotionTrace,
} from '../solutions'
import { LIGHT_HISTORY_MS } from './exposure'
import { createNumericalRegion } from './numericalRegion'
import { flightObserver, geometricIntensity } from './observer'

export type NumericalModel = MotionTrace['model']
export const WORKER_BYTES = 96 * 1024 * 1024
type Cached = { trace: MotionTrace; motion: MotionSolution }
type Window = { startMs: number; endMs: number; minimumMg: number }
type Times = { endMs: number; peakMs: number }

// Each sky owns one site, shower, solver, set of overrides and realization.
// Both cache IDs and the caller's known IDs are local to this instance.
export function createNumericalSky(
  site: ObserverSite,
  seed: number,
  model: NumericalModel,
  budget = WORKER_BYTES,
  profile: ProfileChoice = 'population',
  realization = 0,
  structure: StructureChoice = 'population',
  definition: ShowerDefinition = geminidShower,
  excluded: readonly string[] = [],
) {
  const claims = new Set(excluded)
  const shower = prepareShower(definition)
  const reason = modelReason(shower, model)
  if (reason) throw new RangeError(reason)
  const policy = model === 'thermal' ? structure : 'intact'
  const discover = createNumericalRegion(site, seed, profile, realization, policy, shower)
  const populations = new Map(
    shower.populations.map(({ id }) => [id, resolveDefaults(shower, id, profile, policy)]),
  )
  const observer = flightObserver(site)
  const cache = new Map<string, Cached>()
  const times = new Map<string, Times>()
  let bytes = 0,
    solves = 0,
    hits = 0,
    evictions = 0
  function get(entry: Entry) {
    const id = entry.id
    const found = cache.get(id)
    if (found) {
      hits++
      cache.delete(id)
      cache.set(id, found)
      return found
    }
    const settings = populations.get(entry.populationId)!
    const trace = solveMotion(
      entry,
      model,
      settings.profile,
      realization,
      structuralSettings(entry, settings.structure, settings.profile, realization),
    )
    if (trace.termination === 'time-limit' || trace.termination === 'step-limit')
      throw new SolverLimitError(trace.termination, 'Incomplete flight ' + id)
    const motion = motionSolution(trace)
    const item = { motion, trace }
    solves++
    times.set(id, { peakMs: motion.peakMs, endMs: motion.endMs })
    if (times.size > 32768) times.delete(times.keys().next().value!)
    bytes += traceBytes(trace)
    cache.set(id, item)
    while (bytes > budget || cache.size > 8192) {
      const first = cache.keys().next().value!
      bytes -= traceBytes(cache.get(first)!.trace)
      cache.delete(first)
      evictions++
    }
    return item
  }

  // Yield between arrivals so a new seek can supersede this work. Only publish
  // the completed window. The camera and likelihood of detection never enter.
  function* exposure(
    { startMs, endMs, minimumMg }: Window,
    known: ReadonlySet<string> = new Set<string>(),
  ): Generator<number, ExposureWindow> {
    const from = startMs - LIGHT_HISTORY_MS
    const entries = yield* discover.steps(from, endMs, true)
    const ids: string[] = []
    const traces: MotionTrace[] = []
    for (const [index, entry] of entries.entries()) {
      if (
        claims.has(entry.id) ||
        entry.massMg < minimumMg ||
        (times.get(entry.id)?.endMs ?? Infinity) < from
      )
        continue
      if (known.has(entry.id) && times.has(entry.id)) {
        ids.push(entry.id)
      } else {
        const { motion, trace } = get(entry)
        if (motion.endMs >= from) {
          ids.push(entry.id)
          if (!known.has(entry.id)) traces.push(trace)
        }
      }
      yield (index + 1) / entries.length
    }
    return { ids, traces, startMs, endMs }
  }

  // Peak ownership is half open. Score the entire trajectory even if the
  // observer sees only a shoulder on the other side of a minute boundary.
  function* peaks({ startMs, endMs, minimumMg }: Window, visit: (motion: MotionSolution) => void) {
    const entries = (yield* discover.steps(startMs, endMs)).filter((entry) => {
      const time = times.get(entry.id)
      return (
        !claims.has(entry.id) &&
        entry.massMg >= minimumMg &&
        (!time || (time.peakMs >= startMs && time.peakMs < endMs))
      )
    })
    // Consume resident traces first so a large query cannot thrash the cache
    // when only its earliest arrivals have been evicted.
    const ordered = entries
      .filter((e) => cache.has(e.id))
      .concat(entries.filter((e) => !cache.has(e.id)))
    for (const [index, entry] of ordered.entries()) {
      const { motion } = get(entry)
      if (motion.peakMs >= startMs && motion.peakMs < endMs && motion.light.peak) visit(motion)
      yield (index + 1) / ordered.length
    }
  }

  function* brightest(entries: readonly Entry[]) {
    let best: Entry | null = null,
      flux = 0
    for (const [i, e] of entries.entries()) {
      // Unlike internal candidates, the local list comes from the client.
      assertEntryShower(shower, e)
      if (e.draws || claims.has(e.id)) throw new RangeError('Expected an active generated entry')
      const { motion } = get(e)
      const light = geometricIntensity(observer, motion, motion.peakMs)
      if (light > flux) {
        best = e
        flux = light
      }
      yield (i + 1) / entries.length
    }
    return best ? { entry: best, intensity: flux } : null
  }
  return {
    exposure,
    peaks,
    brightest,
    stats: () => ({ bytes, solves, hits, evictions, traces: cache.size }),
  }
}
export interface ExposureWindow {
  startMs: number
  endMs: number
  ids: string[]
  traces: MotionTrace[]
}
