import { ecefToEnu, type ObserverSite } from '../astronomy/earth'
import { eciToEquatorial, enuToHorizontal, rotate } from '../astronomy/frames'
import type { SkySnapshot } from '../astronomy/observation'
import { createArrivals, entryRegion, type Entry } from '../simulation/arrivals'
import { meanStream } from '../simulation/arrivals/kinematics'
import {
  geminidShower,
  modelReason,
  streamMetrics,
  type ShowerDefinition,
} from '../simulation/showers'
import { brightestEntry } from './flights'

export const REGION_KM = 150
export const MARKER_MS = 12_000
export const MINUTE_MS = 60_000
export const ENTRY_SEED = 837294

// An optional calendar can cover a different interval from the physical
// stream. Inspection uses the selected entry's population even at a boundary.
export function streamSky(
  sky: SkySnapshot,
  shower: ShowerDefinition = sky.shower,
  populationId?: string,
): SkySnapshot {
  const id = populationId ?? shower.primaryPopulationId
  const population = shower.populations.find((p) => p.id === id)
  if (!population) throw new RangeError('Unknown radiant population ' + id)
  const longitude = sky.solarLongitudeJ2000Deg
  let radiant = null
  if (populationId !== undefined || streamMetrics(shower, longitude, 0).flux > 0) {
    const direction = meanStream(population.motion, longitude).radiant
    radiant = {
      ...eciToEquatorial(direction),
      ...enuToHorizontal(rotate(direction, sky.eciToEnu)),
    }
  }
  return { ...sky, shower, radiant, geminids: shower.id === geminidShower.id ? radiant : null }
}

export function directionOf(entry: Entry, site: ObserverSite) {
  return enuToHorizontal(ecefToEnu(entry.positionEcefKm, site))
}

/** Retain just the displayed minute and the marker history that precedes it.
 * Jumping to any UTC minute is independent of how far the clock moved. */
export function createEntryView(
  site: ObserverSite,
  epochUtcMs: number,
  seed: number,
  empirical = true,
  shower: ShowerDefinition = geminidShower,
  excluded: readonly string[] = [],
) {
  const model = createArrivals(seed, shower)
  const rank = empirical && !modelReason(shower, 'empirical')
  const region = entryRegion(site, REGION_KM)
  let cachedStart = NaN
  let cachedMinimumMg = NaN
  let cachedEarliest = NaN
  let entries: Entry[] = []
  let timeline: Entry[] = []
  let brightest: Entry | undefined
  return (utcMs: number, longitude: number, minimumMg: number, earliestUtcMs = epochUtcMs) => {
    const startMs = epochUtcMs + Math.floor((utcMs - epochUtcMs) / MINUTE_MS) * MINUTE_MS
    // A pre-start selection can reveal part of the preceding minute. Keep
    // the clock grid fixed and bound the choices within that minute.
    const lower = Math.max(startMs, earliestUtcMs)
    if (startMs !== cachedStart) {
      entries = model.between(startMs - MARKER_MS, startMs + MINUTE_MS, region)
      if (excluded.length) entries = entries.filter((e) => !excluded.includes(e.id))
    }
    if (startMs !== cachedStart || cachedMinimumMg !== minimumMg || cachedEarliest !== lower) {
      timeline = entries.filter((entry) => entry.utcMs >= lower && entry.massMg >= minimumMg)
      brightest = rank ? brightestEntry(timeline, site, shower) : undefined
      cachedMinimumMg = minimumMg
      cachedEarliest = lower
      cachedStart = startMs
    }
    return {
      startMs,
      epochUtcMs,
      earliestUtcMs,
      utcMs,
      timeline,
      brightest,
      recent: entries.filter(
        (entry) =>
          entry.massMg >= minimumMg &&
          entry.utcMs <= utcMs &&
          entry.utcMs > utcMs - MARKER_MS &&
          (utcMs >= epochUtcMs || entry.utcMs >= earliestUtcMs),
      ),
      ...streamMetrics(shower, longitude, minimumMg),
    }
  }
}

export type EntryWindow = ReturnType<ReturnType<typeof createEntryView>>
