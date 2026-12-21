import { createEntryLookup, type Entry } from '../simulation/arrivals'
import { observerDraw } from '../simulation/visibility/perception'
import { structuralSettings } from '../simulation/fragmentation/settings'
import { geminidShower, resolveDefaults, showerKey } from '../simulation/showers'
import { referenceLimits } from '../simulation/physics/propagate'
import { MINUTE_MS } from './entries'
import { profileKey, resolveMaterial } from '../simulation/materials'
import { reportSource, type Configuration, type Job, type Response } from './skyProtocol'
import { summarize, type SkyReport, type SkyRequest, type ReportSighting } from './skyReport'
import { sameSettings } from './sameSettings'

function requireValid(ok: boolean): asserts ok {
  if (!ok) throw new RangeError('Inconsistent sky response')
}
type CheckEntry = (entry: Entry, minimum: number) => void

function checkReport(request: SkyRequest, report: SkyReport, verify: CheckEntry) {
  const { startMs, minimumMg, conditions } = request
  const from = Math.max(startMs, request.earliestUtcMs ?? startMs)
  const end = startMs + MINUTE_MS
  requireValid(report.startMs === startMs && Array.isArray(report.candidates))
  function check(s: ReportSighting) {
    const {
      flight: { entry, peakMs, onsetMs, endMs },
      receivedMs,
      bestMs,
      referenceMs,
      receivedMag,
      probability,
      referenceProbability,
      inField,
      seen,
    } = s
    requireValid(peakMs >= from && peakMs < end && Number.isFinite(receivedMag))
    verify(entry, minimumMg)
    // Peak ownership is half-open. Best contrast and received light can
    // belong to a shoulder of the flight outside this reporting minute.
    requireValid(
      Number.isFinite(onsetMs) &&
        Number.isFinite(endMs) &&
        onsetMs >= entry.utcMs &&
        endMs <= entry.utcMs + referenceLimits.maxTimeS * 1000,
    )
    for (const at of [peakMs, receivedMs, bestMs, referenceMs])
      requireValid(Number.isFinite(at) && at >= onsetMs && at <= endMs)
    requireValid(
      Number.isFinite(probability) &&
        Number.isFinite(referenceProbability) &&
        probability <= 1 &&
        referenceProbability >= 0 &&
        referenceProbability <= probability &&
        typeof inField === 'boolean' &&
        (inField || !referenceProbability) &&
        seen === observerDraw(entry, conditions.observerSeed) < referenceProbability,
    )
  }
  const ids = new Set<string>()
  let prior: ReportSighting | undefined
  for (const candidate of report.candidates) {
    check(candidate)
    const { entry, peakMs } = candidate.flight
    requireValid(
      candidate.probability > 0 &&
        !ids.has(entry.id) &&
        (!prior ||
          peakMs > prior.flight.peakMs ||
          (peakMs === prior.flight.peakMs && entry.id > prior.flight.entry.id)),
    )
    ids.add(entry.id)
    prior = candidate
  }
  const summary = summarize(startMs, report.candidates)
  requireValid(
    typeof report.obscured === 'boolean' &&
      (!report.obscured || report.brightest === null) &&
      summary.seen === report.seen &&
      summary.expected === report.expected &&
      sameSettings(summary.easiest, report.easiest),
  )
  // A bright event can have zero detection probability and therefore be
  // absent from candidates. Positive-probability winners must match exactly.
  if (report.brightest === null) requireValid(summary.brightest === null)
  else {
    check(report.brightest)
    if (report.brightest.probability > 0)
      requireValid(sameSettings(summary.brightest, report.brightest))
    else
      requireValid(
        !ids.has(report.brightest.flight.entry.id) &&
          report.brightest.receivedMag <= (summary.brightest?.receivedMag ?? Infinity),
      )
  }
}

export function validateSkyResponse(
  config: Configuration,
  job: Job,
  response: Response,
  revision = 0,
) {
  const { seed, model, shower = geminidShower, site, profile, structure } = config
  requireValid(job.kind === response.kind)
  if (response.kind === 'local' && job.kind === 'local') {
    requireValid(
      response.entryId === null
        ? !('intensity' in response)
        : Number.isFinite(response.intensity) &&
            response.intensity > 0 &&
            !config.excluded?.includes(response.entryId) &&
            job.entries.some((e) => !e.draws && e.id === response.entryId),
    )
    return
  }
  const lookup = createEntryLookup(seed, shower)
  const verify: CheckEntry = (entry, minimum) =>
    requireValid(
      !config.excluded?.includes(entry.id) &&
        entry.massMg >= minimum &&
        sameSettings(lookup(entry), entry),
    )
  if (response.kind === 'report' && job.kind === 'report') {
    const r = job.request
    requireValid(
      r.seed === seed &&
        r.model === model &&
        r.profile === profile &&
        r.structure === structure &&
        sameSettings(r.site, site) &&
        (r.showerKey ?? showerKey(geminidShower)) === showerKey(shower),
    )
    requireValid(response.report.source === reportSource(r, revision))
    checkReport(r, response.report, verify)
    return
  }
  requireValid(job.kind === 'exposure' && response.kind === 'exposure')
  const { traces, ids, startMs, endMs } = response.window
  requireValid(
    model !== 'empirical' &&
      startMs === job.startMs &&
      endMs === job.endMs &&
      Array.isArray(ids) &&
      Array.isArray(traces),
  )
  for (const trace of traces) {
    requireValid(trace.model === model)
    verify(trace.entry, job.minimumMg)
    const defaults = resolveDefaults(shower, trace.entry.populationId, profile, structure)
    requireValid(trace.materialKey === profileKey(defaults.profile) + ':0')
    const breakup =
      model === 'thermal'
        ? structuralSettings(trace.entry, defaults.structure, defaults.profile)
        : undefined
    requireValid(sameSettings(trace.layout?.settings, breakup))
    if (trace.layout) {
      const material = resolveMaterial(trace.entry, defaults.profile)
      for (const branch of trace.layout.branches)
        requireValid(
          branch.densityKgM3 ===
            (branch.kind === 'grain'
              ? material.grainDensityKgM3
              : material.thermal.bulkDensityKgM3),
        )
    }
  }
}
