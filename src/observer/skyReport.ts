import type { ProfileChoice, StructureChoice, ShowerModel } from '../simulation/showers'
import type { ObserverSite } from '../astronomy/earth'
import type { ObservingConditions as Conditions } from '../simulation/visibility/environment'
import type { Sighting } from '../simulation/visibility/sightings'
import { MINUTE_MS } from './entries'

export type SkyModel = ShowerModel
export type SkyPeak = Pick<Sighting['flight'], 'entry' | 'peakMs'>
export type ReportSighting = Omit<Sighting, 'flight'> & {
  flight: SkyPeak & Pick<Sighting['flight'], 'onsetMs' | 'endMs'>
}

export interface SkyRequest {
  /** Ignore peaks before an explicitly selected pre-start instant. */
  earliestUtcMs?: number
  showerKey?: string
  model: SkyModel
  profile: ProfileChoice
  structure: StructureChoice
  site: ObserverSite
  seed: number
  conditions: Conditions
  minimumMg: number
  startMs: number
}

export interface SkyReport {
  startMs: number
  candidates: ReportSighting[]
  brightest: ReportSighting | null
  /** The query found luminous flights but none had an unobstructed path. */
  obscured: boolean
  easiest: ReportSighting | null
  expected: number
  seen: number
}

// The atmosphere and the field of attention are separate filters. A
// bright meteor outside the field still belongs on the all-sky timeline.
export function summarize(startMs: number, peaks: readonly ReportSighting[]): SkyReport {
  let brightest: ReportSighting | null = null
  let easiest: ReportSighting | null = null
  let expected = 0
  let seen = 0
  const candidates: ReportSighting[] = []
  for (const peak of peaks) {
    if (peak.receivedMag < (brightest?.receivedMag ?? Infinity)) brightest = peak
    if (
      peak.probability > (easiest?.probability ?? 0) ||
      (easiest &&
        peak.probability === easiest.probability &&
        peak.receivedMag < easiest.receivedMag)
    )
      easiest = peak
    if (peak.probability > 0) candidates.push(peak)
    expected += peak.referenceProbability
    if (peak.seen) seen++
  }
  // Both queries supply only luminous peaks. Preserve the distinction
  // between all paths blocked and no luminous flights before discarding them.
  const obscured = peaks.length > 0 && !brightest
  return { startMs, candidates, brightest, obscured, easiest, expected, seen }
}

export type Search = 'previous' | 'next' | 'sighting' | 'crossing'
export const SEARCH_MINUTES = 10

export function neighbor(report: SkyReport, direction: Search, time: number, selectedId?: string) {
  // The Guided search looks anywhere above the horizon. Prefer the best
  // contrast left in this minute, without a fixed gaze or observer draw.
  if (direction === 'crossing') {
    let best: ReportSighting | undefined
    for (const candidate of report.candidates) {
      if (candidate.bestMs <= time || candidate.probability < 0.5 || candidate.cloudObscured)
        continue
      if (
        !best ||
        candidate.probability > best.probability ||
        (candidate.probability === best.probability && candidate.receivedMag < best.receivedMag)
      )
        best = candidate
    }
    return best
  }
  const at = report.candidates.findIndex((s) => s.flight.entry.id === selectedId)
  if (direction === 'previous') {
    for (let i = report.candidates.length - 1; i >= 0; i--) {
      const candidate = report.candidates[i]!
      if (
        at >= 0
          ? i < at
          : candidate.flight.peakMs < time ||
            (selectedId &&
              candidate.flight.peakMs === time &&
              candidate.flight.entry.id < selectedId)
      )
        return candidate
    }
  } else {
    return report.candidates.find(
      (candidate, i) =>
        (at >= 0
          ? i > at
          : candidate.flight.peakMs > time ||
            (selectedId &&
              candidate.flight.peakMs === time &&
              candidate.flight.entry.id > selectedId)) &&
        (direction !== 'sighting' || candidate.seen),
    )
  }
}

export function neighborStart(startMs: number, direction: Search) {
  return startMs + (direction === 'previous' ? -MINUTE_MS : MINUTE_MS)
}
