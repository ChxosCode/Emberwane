import type { ObserverSite } from '../astronomy/earth'
import { flightObserver } from '../simulation/flights/observer'
import type { ObservingConditions as Conditions } from '../simulation/visibility/environment'
import { assessSolution, environmentAtPeak } from '../simulation/visibility/sightings'
import type { AppliedMeteor, AuthoredSky } from './authoredSky'
import { MINUTE_MS } from './entries'
import { summarize, type SkyReport, type ReportSighting, type SkyRequest } from './skyReport'
import { obstructionFor, type Terrain } from './terrain'
import { sameSettings } from './sameSettings'

type Counts = Pick<SkyReport, 'expected' | 'seen'> & { candidates: number }
export interface ObservationReport extends SkyReport {
  sources?: { generated: Counts; authored: Counts }
}
function totals(report: SkyReport): Counts {
  return { candidates: report.candidates.length, expected: report.expected, seen: report.seen }
}
function peakOrder(a: ReportSighting, b: ReportSighting) {
  const x = a.flight,
    y = b.flight
  return x.peakMs - y.peakMs || (x.entry.id < y.entry.id ? -1 : x.entry.id > y.entry.id ? 1 : 0)
}

/** The worker has already removed replacements and validated the generated
 * sample. Its only possible winner outside the candidate list is a received
 * peak with zero path probability. Keep it in the final ranking exactly once. */
export function combineReports(
  generated: SkyReport,
  authored: readonly ReportSighting[],
): ObservationReport {
  const peaks = [...generated.candidates, ...authored]
  if (generated.brightest?.probability === 0) peaks.push(generated.brightest)
  const combined = summarize(generated.startMs, peaks.sort(peakOrder))
  return {
    ...combined,
    obscured: !combined.brightest && (generated.obscured || combined.obscured),
    sources: {
      generated: totals(generated),
      authored: totals(summarize(generated.startMs, authored)),
    },
  }
}

// Share each assessment across searches and live reports. A sky owns at
// most 32 applied solutions. Keep one set of conditions per solution, with
// no new trajectory copies. The site, obstruction and collection are fixed.
export function createAuthoredReports(sky: AuthoredSky, site: ObserverSite, terrain: Terrain) {
  const observer = flightObserver(site)
  const blocked = obstructionFor(terrain)
  const cache = new Map<AppliedMeteor, { conditions: Conditions; sighting: ReportSighting }>()
  function assess(event: AppliedMeteor, conditions: Conditions): ReportSighting {
    const prior = cache.get(event)
    if (prior && sameSettings(conditions, prior.conditions)) return prior.sighting
    const { solution, entry, shower } = event
    const { peakMs, onsetMs, endMs } = solution
    const env = environmentAtPeak(solution, site, conditions, shower)
    const sighting = {
      flight: { entry, peakMs, onsetMs, endMs },
      ...assessSolution(solution, observer, env, blocked),
    }
    cache.set(event, { conditions: { ...conditions }, sighting })
    return sighting
  }
  function* compose(request: SkyRequest, generated: SkyReport): Generator<void, ObservationReport> {
    const { startMs, conditions } = request
    if (startMs !== generated.startMs || !sameSettings(request.site, site))
      throw Error('Inconsistent observation')
    const from = Math.max(startMs, request.earliestUtcMs ?? startMs)
    const authored: ReportSighting[] = []
    for (const event of sky.events) {
      const { peakMs, light } = event.solution
      if (!light.peak || peakMs < from || peakMs >= startMs + MINUTE_MS) continue
      authored.push(assess(event, conditions))
      yield
    }
    return combineReports(generated, authored)
  }
  return { sky, site, terrain, compose }
}
export type AuthoredReports = ReturnType<typeof createAuthoredReports>
