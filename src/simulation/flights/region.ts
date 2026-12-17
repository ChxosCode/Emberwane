import { geodeticToEcef, WGS84, type ObserverSite } from '../../astronomy/earth'
import { dot, magnitude, subtract } from '../../astronomy/vector'
import { BLOCK_MS, createArrivals, ENTRY_KM, type EntryRegion } from '../arrivals'
import type { Kinematics } from '../arrivals/kinematics'
import {
  geminidShower,
  empiricalCalibration,
  modelReason,
  prepareShower,
  type EmpiricalCalibration,
  type ShowerDefinition,
} from '../showers'
import { STRETCH, blockMotion, lowerSpeed, entryOrder, type PopulationArrivals } from './discovery'
import { createFlight, positionAt, type Flight } from './model'

const A = WGS84.equatorialRadiusKm

function tangentDistance(radius: number, surface: number) {
  return Math.sqrt(radius * radius - surface * surface)
}

/** Stretching Z maps the WGS 84 solid to a sphere of radius A. Distances
 * can only increase, so its two tangent lengths bound the visible range. */
function sightVolume(site: ObserverSite, maxHeightKm: number) {
  const origin = geodeticToEcef(site)
  const scaled = { ...origin, z: origin.z * STRETCH }
  const radius = magnitude(scaled)
  const surface = Math.min(radius, A)
  const range =
    tangentDistance(radius, surface) + tangentDistance(A + maxHeightKm * STRETCH, surface)
  return { origin, scaled, radius, range }
}

type SightVolume = ReturnType<typeof sightVolume>
type Block = { latestMs: number; region: EntryRegion; flights?: Flight[] }

// Minimize range over the complete luminous segment. A grazer's closest
// approach may occur between endpoints that both lie beyond the horizon.
function inRange(flight: Flight, site: SightVolume) {
  const { positionEcefKm, velocityEcefKmS, relativeKmS, utcMs } = flight.entry
  const towardObserver = subtract(site.origin, positionEcefKm)
  const closestMs = utcMs + (1000 * dot(towardObserver, velocityEcefKmS)) / relativeKmS ** 2
  const time = Math.max(flight.onsetMs, Math.min(closestMs, flight.endMs))
  return magnitude(subtract(positionAt(flight, time), site.origin)) <= site.range
}

function boundBlock(
  startMs: number,
  site: SightVolume,
  stream: Kinematics,
  arrivals: PopulationArrivals,
  calibration: EmpiricalCalibration,
): Block | null {
  const motion = blockMotion(startMs, stream, arrivals)
  if (!motion) return null
  const { source, turn, minSpeed } = motion
  const { minHeightKm, maxFlightKm } = calibration
  const center = dot(source, site.scaled)
  const error = site.range * STRETCH + site.radius * turn
  if (center + error < (-maxFlightKm * STRETCH) / 2) return null

  // For a visible point P and reverse unit direction u, the entry lies at
  // P + d u. Bound d from above by solving |P + d u|² ≤ outer radius²
  // with the smallest possible |P| and P·u. Steep arrivals need little history.
  const b = center - error
  const depth = (A + ENTRY_KM * STRETCH) ** 2 - (A + minHeightKm) ** 2
  const reach = Math.min(maxFlightKm, Math.sqrt(b * b + depth) - b)
  const half = reach / 2
  const { x, y, z } = site.origin
  return {
    latestMs: startMs + BLOCK_MS + Math.ceil((1000 * reach) / minSpeed),
    region: {
      centerEcefKm: { x: x + source.x * half, y: y + source.y * half, z: z + source.z * half },
      radiusKm: site.range + half + reach * turn,
    },
  }
}

/** Candidate flights overlapping the closed UTC exposure interval, including
 * any earlier wake samples requested by the renderer. Camera and precise Earth
 * occlusion are applied downstream. A seek rebuilds only the relevant blocks. */
export function createFlightQuery(
  site: ObserverSite,
  seed: number,
  definition: ShowerDefinition = geminidShower,
) {
  const shower = prepareShower(definition)
  const reason = modelReason(shower, 'empirical')
  if (reason) throw new RangeError(reason)
  const arrivals = createArrivals(seed, shower)
  const queries = shower.populations.map(({ id, motion }) => {
    const calibration = empiricalCalibration(shower, id)
    if (!calibration) throw new RangeError('Missing empirical calibration for ' + id)
    return populationQuery(site, shower, arrivals.forPopulation(id), motion, calibration)
  })
  if (queries.length === 1) return queries[0]!
  return (fromMs: number, toMs: number): readonly Flight[] =>
    queries.flatMap((query) => query(fromMs, toMs)).sort((a, b) => entryOrder(a.entry, b.entry))
}

function populationQuery(
  site: ObserverSite,
  shower: ShowerDefinition,
  arrivals: PopulationArrivals,
  stream: Kinematics,
  calibration: EmpiricalCalibration,
) {
  const volume = sightVolume(site, calibration.maxHeightKm)
  const slowest = lowerSpeed(
    stream,
    stream.geocentricKmS - 180 * Math.abs(stream.speedDriftKmSPerDeg),
  )
  // The full atmospheric chord is also a safe ceiling when a calibration
  // supplies an unnecessarily generous bound for the luminous path.
  const chordKm = 2 * tangentDistance(A + ENTRY_KM * STRETCH, A)
  const historyMs = Math.ceil((1000 * Math.min(calibration.maxFlightKm, chordKm)) / slowest)
  const maxBlocks = Math.ceil(historyMs / BLOCK_MS) + 4
  const cache = new Map<number, Block | null>()

  return (fromUtcMs: number, toUtcMs: number): readonly Flight[] => {
    if (
      !Number.isFinite(fromUtcMs) ||
      !Number.isFinite(toUtcMs) ||
      fromUtcMs > toUtcMs ||
      fromUtcMs < -8.64e15 + historyMs + BLOCK_MS ||
      toUtcMs > 8.64e15 - BLOCK_MS
    )
      throw new RangeError('Expected an ordered finite exposure interval')
    const result: Flight[] = []
    const first = Math.floor((fromUtcMs - historyMs) / BLOCK_MS) * BLOCK_MS
    for (let start = first; start <= toUtcMs; start += BLOCK_MS) {
      let block = cache.get(start)
      if (block === undefined) {
        block = boundBlock(start, volume, stream, arrivals, calibration)
        if (cache.size === maxBlocks) cache.delete(cache.keys().next().value!)
        cache.set(start, block)
      }
      if (!block || block.latestMs < fromUtcMs) continue
      if (!block.flights) {
        block.flights = []
        for (const entry of arrivals.between(start, start + BLOCK_MS, block.region)) {
          const flight = createFlight(entry, shower)
          if (flight && inRange(flight, volume)) block.flights.push(flight)
        }
      }
      for (const flight of block.flights) {
        if (flight.onsetMs <= toUtcMs && flight.endMs >= fromUtcMs) result.push(flight)
      }
    }
    return result
  }
}
