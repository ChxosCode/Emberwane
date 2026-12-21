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
import { magnitude, subtract, type Vec3 } from '../astronomy/vector'
import { entryOrder } from '../simulation/flights/discovery'
import type { AuthoredSky } from './authoredSky'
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

// A chord on the entry shell, distinct from the compass editor's ground distance.
export function inLocalRegion(region: ReturnType<typeof entryRegion>, position: Vec3) {
  return magnitude(subtract(position, region.centerEcefKm)) <= region.radiusKm
}

/** Retain just the displayed minute and the marker history that precedes it.
 * Jumping to any UTC minute is independent of how far the clock moved. */
export function createEntryView(
  site: ObserverSite,
  epochUtcMs: number,
  seed: number,
  empirical = true,
  shower: ShowerDefinition = geminidShower,
  authored?: AuthoredSky,
) {
  const model = createArrivals(seed, shower)
  const rank = empirical && !modelReason(shower, 'empirical')
  const region = entryRegion(site, REGION_KM)
  const nearby =
    authored?.events.filter(({ entry }) => inLocalRegion(region, entry.positionEcefKm)) ?? []
  const excluded = new Set(authored?.excluded)
  const passes = (e: Entry, cut: number) => !!e.draws || e.massMg >= cut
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
      const from = startMs - MARKER_MS,
        end = startMs + MINUTE_MS
      entries = model.between(from, end, region)
      if (excluded.size) entries = entries.filter((e) => !excluded.has(e.id))
      if (nearby.length) {
        for (const { entry } of nearby)
          if (entry.utcMs >= from && entry.utcMs < end) entries.push(entry)
        entries.sort(entryOrder)
      }
    }
    if (startMs !== cachedStart || cachedMinimumMg !== minimumMg || cachedEarliest !== lower) {
      timeline = entries.filter((entry) => entry.utcMs >= lower && passes(entry, minimumMg))
      brightest = rank ? brightestEntry(timeline, site, shower, authored) : undefined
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
          passes(entry, minimumMg) &&
          entry.utcMs <= utcMs &&
          entry.utcMs > utcMs - MARKER_MS &&
          (utcMs >= epochUtcMs || entry.utcMs >= earliestUtcMs),
      ),
      ...streamMetrics(shower, longitude, minimumMg),
    }
  }
}

export type EntryWindow = ReturnType<ReturnType<typeof createEntryView>>
