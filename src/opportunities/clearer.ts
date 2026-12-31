import { minute, observingNight } from './calendar'
import { comaContrast } from './comets'
import { frameOpportunity } from './framing'
import { sampleAt } from './sample'
import { evaluate, type Opening } from './search'
import { openingScore } from './selection'
import type { DiscoveryRequest, Opportunity } from './types'
import { assessConditions, hiddenLayers } from './visibility'

// Spend a fixed amount of work on the most promising obstructed views,
// independent of the search horizon. A replay or an instant has its own
// timing and cannot be replaced with a nearby still.
export function candidatesForClearing(pool: readonly Opportunity[], req: DiscoveryRequest) {
  if (
    (!req.conditions?.weather && !req.terrain) ||
    (req.landscapeId && req.landscapeId !== 'open-sky' && !req.terrain)
  )
    return []
  return pool
    .filter(
      (o) =>
        o.origin === 'local' &&
        o.visibility !== 'clear' &&
        !o.playback &&
        o.endUtcMs - o.startUtcMs >= 5 * minute &&
        !hiddenLayers(o, req).length,
    )
    .sort((a, b) => openingScore(b, req) - openingScore(a, req) || a.utcMs - b.utcMs)
    .slice(0, 3)
}

export function clearerOpening(original: Opportunity, req: DiscoveryRequest): Opening | undefined {
  const { site, place, utcMs, startUtcMs, endUtcMs, key, family } = original
  const night = observingNight(utcMs, place.zone)
  const first = Math.max(startUtcMs, night.startUtcMs) + 2 * minute
  const last = Math.min(endUtcMs, night.endUtcMs - 1) - 2 * minute
  let budget = 32
  function clear(at: number) {
    if (budget-- <= 0) return
    const sky = sampleAt(site, at, req.conditions)
    const item = evaluate(sky, family).find((c) => c.key === key)
    if (!item || item.quality < original.quality - 0.06) return
    if (assessConditions(item, sky, req).visibility !== 'clear') return
    if (
      family === 'comets' &&
      [comaContrast(item, sky), comaContrast(item, sky, req)].some(
        (c) => c === 'obscured' || c === 'difficult',
      )
    )
      return
    return item
  }

  // Try the nearest five-minute openings first, preferring later on ties.
  // Insist on nine clear samples across four minutes, using the unchanged
  // weather epoch and fresh positions at every sample.
  for (let offset = 5; offset <= 60 && budget > 0; offset += 5) {
    for (const sign of [1, -1]) {
      const at = utcMs + sign * offset * minute
      if (at < first || at > last) continue
      const candidate = clear(at)
      if (!candidate || !frameOpportunity(candidate, req.viewport)) continue
      if (![2, -2, 1, -1, 0.5, -0.5, 1.5, -1.5].every((m) => clear(at + m * minute))) continue
      // Preserve the still-view wording when a rise or twilight did not
      // qualify for a replay. Other cues can contain time-specific geometry.
      const still = family === 'twilight' || (family === 'moonlight' && key === 'rising')
      return {
        candidate: still ? { ...candidate, cue: original.cue } : candidate,
        utcMs: at,
        startUtcMs,
        endUtcMs,
      }
    }
  }
}
