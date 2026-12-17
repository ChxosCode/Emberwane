import { resolveMaterial, type MaterialProfileId } from '../materials'
import type { ObservedGeminid } from './observed'
import { quantile, summarizeTrials, thermalTrial, type Trial } from './sensitivity'

// Treat each observed meteor as one independent unit, irrespective of its
// frame count. The draw index varies material only, never the observations.
export function materialTrials(event: ObservedGeminid, profile: MaterialProfileId, draws: number) {
  if (!Number.isSafeInteger(draws) || draws < 1 || draws > 256)
    throw new RangeError('Use 1–256 material draws per meteor')
  const trials: Trial[] = []
  const density: number[] = []
  const families: Record<string, number> = {}
  for (let index = 0; index < (profile === 'reference' ? 1 : draws); index++) {
    const body = resolveMaterial({ id: event.code }, profile, index)
    families[body.familyId] = (families[body.familyId] ?? 0) + 1
    density.push(body.thermal.bulkDensityKgM3)
    trials.push(thermalTrial(event, { name: body.familyName, material: body.thermal }))
  }
  const summary = summarizeTrials(trials)
  const rms = trials.flatMap((t) => (t.metrics ? [t.metrics.magRms] : []))
  // Summarize all draws. A single poor realization must not be dropped in
  // favor of the draw that happens to match this meteor most closely.
  const spread = summary.metrics
    ? {
        low: quantile(rms, 0.1),
        high: quantile(rms, 0.9),
        expectedSquaredError: rms.reduce((n, x) => n + x * x, 0) / rms.length,
      }
    : null
  return {
    code: event.code,
    massMg: event.massMg,
    draws: trials.length,
    density: quantile(density),
    families,
    summary,
    spread,
  }
}

export function summarizeMeteors(events: readonly ReturnType<typeof materialTrials>[]) {
  const summary = summarizeTrials(events.map((e) => e.summary))
  if (!summary.metrics) return { summary, expectedRms: null }
  const mean = events.reduce((n, e) => n + e.spread!.expectedSquaredError, 0) / events.length
  return { summary, expectedRms: Math.sqrt(mean) }
}

/** Influence of individual events on the development median at fixed
 * profile. No fit is made on the reduced sample. */
export function leaveOneOut(events: readonly ReturnType<typeof materialTrials>[]) {
  if (events.length < 2 || events.some((e) => !e.code.startsWith('22c13')))
    throw new RangeError('Leave-one-out requires at least two development meteors')
  if (events.some((e) => !e.summary.metrics)) return null
  const medians = events.map((_, i) =>
    quantile(events.filter((_, j) => j !== i).map((e) => e.summary.metrics!.magRms)),
  )
  return { low: Math.min(...medians), high: Math.max(...medians) }
}
