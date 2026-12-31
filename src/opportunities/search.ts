import type { ObserverSite } from '../astronomy/earth'
import type { ObservingConditions } from '../simulation/visibility/environment'
import type { Sample, Candidate, Family } from './types'
import { hour, minute, type Span } from './calendar'
import { lightCandidates } from './light'
import { planetCandidates } from './planets'
import { meteorCandidates, milkyWayCandidates, stellarCandidates } from './subjects'
import { cometCandidates } from './comets'
import { sampleAt } from './sample'
import { interest } from './selection'

export interface Opening extends Span {
  candidate: Candidate
  utcMs: number
}
interface Seed extends Opening {
  stride: number
}

export function evaluate(sample: Sample, family?: Family) {
  if (sample.sky.sun.altitudeDeg > -2) return []
  const candidates: Candidate[] = []
  if (!family || family === 'comets') candidates.push(...cometCandidates(sample))
  if (!family || family === 'moon-planet' || family === 'planets')
    candidates.push(...planetCandidates(sample))
  if (!family || family === 'meteors') candidates.push(...meteorCandidates(sample))
  if (!family || family === 'stars') candidates.push(...stellarCandidates(sample))
  if (!family || family === 'milky-way') candidates.push(...milkyWayCandidates(sample))
  if (!family || family === 'dark' || family === 'twilight' || family === 'moonlight')
    candidates.push(...lightCandidates(sample, family))
  return family ? candidates.filter((x) => x.family === family) : candidates
}

// Keep adjacent passes separate. A gap, including a lunar overlap, must
// not become part of a recommended window just because both ends look good.
function scan(
  site: ObserverSite,
  span: Span,
  stride: number,
  family?: Family,
  source?: ObservingConditions,
) {
  const windows: Seed[] = []
  const current = new Map<string, Seed>()
  const first = Math.ceil(span.startUtcMs / minute) * minute
  for (let at = first; at < span.endUtcMs; at += stride) {
    const sample = sampleAt(site, at, source)
    for (const candidate of evaluate(sample, family)) {
      const key = candidate.family + '-' + candidate.key
      const prior = current.get(key)
      if (!prior || at - prior.endUtcMs > stride || at - prior.startUtcMs >= 24 * hour) {
        const seed = { candidate, utcMs: at, startUtcMs: at, endUtcMs: at, stride }
        current.set(key, seed)
        windows.push(seed)
      } else {
        prior.endUtcMs = at
        if (candidate.quality > prior.candidate.quality) {
          prior.candidate = candidate
          prior.utcMs = at
        }
      }
    }
  }
  return windows
}

function rank(seed: Seed) {
  return interest(seed.candidate) + 0.07 * Math.min(1, (seed.endUtcMs - seed.startUtcMs) / hour)
}

// Refine only promising passes. Report supported sample times, never
// extrapolate an edge through an unsampled interval or outside the query.
function refine(site: ObserverSite, seed: Seed, span: Span, source?: ObservingConditions): Opening {
  const { family, key, quality } = seed.candidate
  const match = (utcMs: number) => {
    if (utcMs < span.startUtcMs || utcMs >= span.endUtcMs) return
    return evaluate(sampleAt(site, utcMs, source), family).find(
      (x) => x.key === key && x.quality >= quality - 0.18,
    )
  }
  let best = seed.candidate,
    utcMs = seed.utcMs
  const tight = family === 'moon-planet' || family === 'planets' || family === 'comets'
  const step = (tight ? 2 : 5) * minute
  let lower = utcMs,
    upper = utcMs
  // Test in both directions from the same seed. Recheck the entire
  // shortlisted pass, not only its extrema. Limit circumpolar spans.
  for (const dir of [-1, 1]) {
    const bound = dir < 0 ? seed.startUtcMs : seed.endUtcMs
    let pos = seed.utcMs
    while (Math.abs(pos - seed.utcMs) < 6 * hour && (pos - bound) * dir < seed.stride) {
      const next = pos + dir * step
      const item = match(next)
      if (!item) break
      pos = next
      if (item.quality > best.quality) {
        best = item
        utcMs = pos
      }
    }
    for (let i = 1; i < step / minute; i++) {
      if (!match(pos + dir * minute)) break
      pos += dir * minute
    }
    if (dir < 0) lower = pos
    else upper = pos
  }
  // Leave time to look around when a small move away from the sampled
  // optimum buys a longer view. Keep an exceptional brief encounter.
  const preferred = Math.max(
    lower,
    Math.min(upper - 20 * minute, Math.max(lower + 12 * minute, utcMs)),
  )
  if (preferred !== utcMs) {
    const item = match(preferred)
    if (item && item.quality >= best.quality - 0.06) {
      utcMs = preferred
      best = item
    }
  }
  return { candidate: best, utcMs, startUtcMs: lower, endUtcMs: upper }
}

/** Bounded shortlist per distinct subject. Do not build daily ephemeris
 * tables or carry thousands of snapshots to the rendering thread. */
export function searchWindows(
  site: ObserverSite,
  span: Span,
  stride: number,
  family?: Family,
  perSubject = 2,
  source?: ObservingConditions,
) {
  if (span.endUtcMs <= span.startUtcMs || family === 'geography') return []
  const seeds = scan(site, span, stride, family, source)
  const included = new Map<string, number>()
  const result: Opening[] = []
  for (const seed of seeds.sort((a, b) => rank(b) - rank(a) || a.utcMs - b.utcMs)) {
    const { candidate: c } = seed
    const key = c.family + '-' + c.key
    const n = included.get(key) ?? 0
    if (n >= perSubject) continue
    if (
      n &&
      result.some((o) => o.candidate.key === c.key && Math.abs(o.utcMs - seed.utcMs) < 18 * hour)
    )
      continue
    const opening = refine(site, seed, span, source)
    if (opening.endUtcMs - opening.startUtcMs < 5 * minute) continue
    included.set(key, n + 1)
    result.push(opening)
  }
  return result
}
