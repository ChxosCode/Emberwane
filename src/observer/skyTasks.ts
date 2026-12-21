import { createNumericalSky } from '../simulation/flights/numericalSky'
import { flightObserver } from '../simulation/flights/observer'
import { geminidShower, prepareShower, showerKey } from '../simulation/showers'
import {
  assessSolution,
  createSightings,
  environmentAtPeak,
} from '../simulation/visibility/sightings'
import { MINUTE_MS } from './entries'
import { summarize, type ReportSighting } from './skyReport'
import {
  reportSource,
  type ComputedReport,
  type Configuration,
  type Job,
  type Response,
} from './skyProtocol'
import { obstructionFor, type Terrain } from './terrain'

export function createSkyTasks(
  {
    site,
    seed,
    model,
    profile,
    structure,
    terrain,
    shower: definition = geminidShower,
    excluded = [],
  }: Configuration,
  revision = 0,
) {
  const shower = prepareShower(definition)
  const identity = showerKey(shower)
  const observer = flightObserver(site)
  let blocked = obstructionFor(terrain)
  const numerical =
    model === 'empirical'
      ? null
      : createNumericalSky(site, seed, model, undefined, profile, 0, structure, shower, excluded)
  const sightings = () =>
    model === 'empirical' ? createSightings(site, seed, blocked, shower) : null
  let empirical = sightings()
  const reports = new Map<string, ComputedReport>()
  function* run(job: Job): Generator<number, Response> {
    if (job.kind === 'report') {
      if (
        (job.request.showerKey ?? showerKey(geminidShower)) !== identity ||
        job.request.site.latitudeDeg !== site.latitudeDeg ||
        job.request.site.longitudeDeg !== site.longitudeDeg ||
        job.request.site.elevationM !== site.elevationM ||
        job.request.profile !== profile ||
        job.request.structure !== structure ||
        job.request.model !== model ||
        job.request.seed !== seed
      )
        throw new Error('Report and sky configurations differ')
      const { startMs, minimumMg, conditions } = job.request
      const fromMs = Math.max(startMs, job.request.earliestUtcMs ?? startMs)
      const key = reportSource(job.request, revision)
      const cached = reports.get(key)
      if (cached) return { kind: 'report', report: cached }
      const endMs = startMs + MINUTE_MS
      const events: ReportSighting[] = []
      if (numerical) {
        const environments = new Map<number, ReturnType<typeof environmentAtPeak>>()
        yield* numerical.peaks({ startMs: fromMs, endMs, minimumMg }, (motion) => {
          const { entry, peakMs } = motion
          const second = Math.floor(peakMs / 1000)
          let env = environments.get(second)
          if (!env) {
            env = environmentAtPeak(motion, site, conditions, shower)
            environments.set(second, env)
          }
          events.push({
            flight: { entry, peakMs, onsetMs: motion.onsetMs, endMs: motion.endMs },
            ...assessSolution(motion, observer, env, blocked),
          })
        })
        events.sort(
          (a, b) =>
            a.flight.peakMs - b.flight.peakMs || (a.flight.entry.id < b.flight.entry.id ? -1 : 1),
        )
      } else if (empirical) {
        // Bound the work between cancellation points even when many new
        // aurora fields are needed for a minute. Use half-open peak bins.
        const span = conditions.aurora && conditions.limit === null ? 1000 : MINUTE_MS
        for (let from = fromMs; from < endMs; from += span) {
          if (from > fromMs) yield (from - startMs) / MINUTE_MS
          for (const event of empirical(from, Math.min(endMs, from + span), conditions, minimumMg))
            events.push(event)
        }
      }
      const report = {
        ...summarize(
          startMs,
          excluded.length ? events.filter((e) => !excluded.includes(e.flight.entry.id)) : events,
        ),
        source: key,
      }
      reports.set(key, report)
      if (reports.size > 16) reports.delete(reports.keys().next().value!)
      return { kind: 'report', report }
    }
    if (!numerical) throw new Error('Numerical sky is inactive')
    if (job.kind === 'local') {
      const best = yield* numerical.brightest(job.entries)
      return best
        ? { kind: 'local', entryId: best.entry.id, intensity: best.intensity }
        : { kind: 'local', entryId: null }
    }
    return { kind: 'exposure', window: yield* numerical.exposure(job, new Set(job.known)) }
  }
  function replaceTerrain(next: Terrain, nextRevision = revision + 1) {
    revision = nextRevision
    reports.clear()
    blocked = obstructionFor(next)
    empirical = sightings()
  }
  return Object.assign(run, { replaceTerrain })
}
