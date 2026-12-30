import { arrivalStreams, type ArrivalStream } from './streams'
import type { EntryIdentity } from './identity'
import { ephemerisAt } from '../../astronomy/ephemeris'
import { assertFiniteVector, type Vec3 } from '../../astronomy/vector'
import { intersectEntry, planeBounds, streamPlane, type EntryRegion } from './geometry'
import { meanStream, sampleStream } from './kinematics'
import { geminids, resolvePopulations, type Shower } from './profile'
import { arrivalFractions, blockStreams, massFractionAbove, sampleMass } from './sampling'

export { geminids, type Shower, type Population } from './profile'
export { ENTRY_KM, entryRegion, type EntryRegion } from './geometry'

const GENERATOR = 'v1'
const TILE_KM = 100
export const BLOCK_MS = 10_000
const HOUR_MS = 3_600_000
const TILE_EXPOSURE = (TILE_KM ** 2 * BLOCK_MS) / HOUR_MS

/** The same token used in every generated entry ID, independent of shower calibration. */
export function arrivalGeneratorVersion() {
  return GENERATOR
}

export type Entry = NonNullable<ReturnType<typeof intersectEntry>> &
  EntryIdentity & {
    readonly showerId: string
    readonly showerVersion: number
    readonly populationId: string
    readonly utcMs: number
    readonly massMg: number
    readonly geocentricKmS: number
    readonly radiantEci: Vec3
    readonly offsetDeg: number
  }

function checkInterval(fromMs: number, toMs: number) {
  if (!Number.isSafeInteger(fromMs) || !Number.isSafeInteger(toMs) || toMs < fromMs) {
    throw new RangeError('Expected ordered UTC millisecond timestamps')
  }
}

/** A block always has the same endpoints, wherever a caller starts playback. */
function* blocks(fromMs: number, toMs: number) {
  checkInterval(fromMs, toMs)
  if (toMs === fromMs) return
  let startMs = Math.floor(fromMs / BLOCK_MS) * BLOCK_MS
  let start = ephemerisAt(startMs)
  for (; startMs < toMs; startMs += BLOCK_MS) {
    const end = ephemerisAt(startMs + BLOCK_MS)
    yield { startMs, start, end }
    start = end
  }
}

type Block = {
  startMs: number
  start: ReturnType<typeof ephemerisAt>
  end: ReturnType<typeof ephemerisAt>
}

function generateBlock(
  events: Entry[],
  shower: Shower,
  stream: ArrivalStream,
  prefix: string,
  block: Block,
  fromMs: number,
  toMs: number,
  region?: EntryRegion,
  cellOnly?: { x: number; y: number },
) {
  prefix += stream.suffix
  const { startMs, start, end } = block
  const longitude = start.solarLongitudeJ2000Deg
  const a = stream.flux(longitude) * TILE_EXPOSURE
  const b = stream.flux(end.solarLongitudeJ2000Deg) * TILE_EXPOSURE
  if (a + b === 0) return
  const mean = meanStream(stream.motion, longitude)
  const plane = streamPlane(mean.radiant, stream.motion.maxOffsetDeg)
  const { u, v, margin, limit } = planeBounds(plane, start, BLOCK_MS / 1000, region)
  const x0 = Math.floor(Math.max(-limit, u - margin) / TILE_KM),
    x1 = Math.floor(Math.min(limit, u + margin) / TILE_KM)
  const y0 = Math.floor(Math.max(-limit, v - margin) / TILE_KM),
    y1 = Math.floor(Math.min(limit, v + margin) / TILE_KM)

  if (cellOnly && (cellOnly.x < x0 || cellOnly.x > x1 || cellOnly.y < y0 || cellOnly.y > y1)) return
  const draw = blockStreams(prefix, stream.id, startMs)
  // The projected search ball and Earth lie in disks bounded by margin
  // and limit respectively. A full tile width of padding exceeds the
  // center-to-corner distance. Keep global and exact replay scans unpruned.
  const reachSquared = (margin + TILE_KM) ** 2
  const earthSquared = (limit + TILE_KM) ** 2
  for (let x = cellOnly?.x ?? x0; x <= (cellOnly?.x ?? x1); x++) {
    const centerU = (x + 0.5) * TILE_KM
    const du = centerU - u
    for (let y = cellOnly?.y ?? y0; y <= (cellOnly?.y ?? y1); y++) {
      const centerV = (y + 0.5) * TILE_KM
      const dv = centerV - v
      if (
        region &&
        (du * du + dv * dv > reachSquared || centerU * centerU + centerV * centerV > earthSquared)
      )
        continue
      // Time denotes the shell crossing. Sampling it directly avoids moving
      // events between UTC blocks as a function of their distance to the plane.
      const times = arrivalFractions(a, b, draw(x, y, 'time'))
      for (const [index, fraction] of times.entries()) {
        const utcMs = startMs + Math.floor(fraction * BLOCK_MS)
        if (utcMs < fromMs || utcMs >= toMs) continue
        if (stream.keep < 1 && draw(x, y, index, 'activity')() >= stream.keep) continue
        const position = draw(x, y, index, 'position')
        const velocity = sampleStream(
          stream.motion,
          mean,
          draw(x, y, index, 'radiant'),
          draw(x, y, index, 'velocity'),
        )
        const entry = intersectEntry(
          plane,
          start,
          (utcMs - startMs) / 1000,
          velocity.radiant,
          velocity.geocentricKmS,
          (x + position()) * TILE_KM,
          (y + position()) * TILE_KM,
          region,
        )
        if (!entry) continue
        events.push({
          ...entry,
          showerId: shower.id,
          showerVersion: shower.version,
          id: [prefix, stream.id, (startMs / BLOCK_MS).toString(36), x, y, index].join('.'),
          utcMs,
          populationId: stream.id,
          radiantEci: velocity.radiant,
          geocentricKmS: velocity.geocentricKmS,
          offsetDeg: velocity.offsetDeg,
          massMg: sampleMass(stream.mass, draw(x, y, index, 'mass')),
        })
      }
    }
  }
}

// Reproduce a returned crossing from its exact generator cell without
// searching a region or running the physical solver a second time. Only one
// block's orientations are retained, even during long playback.
export function createEntryLookup(seed: number, shower: Shower) {
  const prefix = [shower.id, shower.version, GENERATOR, seed].join('.')
  const streams = arrivalStreams(shower, resolvePopulations(shower))
  let block: Block | undefined
  return ({ id, populationId, utcMs }: Pick<Entry, 'id' | 'populationId' | 'utcMs'>) => {
    if (!Number.isSafeInteger(utcMs)) return
    const startMs = Math.floor(utcMs / BLOCK_MS) * BLOCK_MS
    const cellKey = (stream: ArrivalStream) =>
      [prefix + stream.suffix, populationId, (startMs / BLOCK_MS).toString(36), ''].join('.')
    const stream = streams.find((p) => p.id === populationId && id.startsWith(cellKey(p)))
    if (!stream) return
    const cell = cellKey(stream)
    const [x, y] = id.slice(cell.length).split('.').map(Number)
    if (x === undefined || y === undefined || !Number.isSafeInteger(x) || !Number.isSafeInteger(y))
      return
    if (block?.startMs !== startMs)
      block = { startMs, start: ephemerisAt(startMs), end: ephemerisAt(startMs + BLOCK_MS) }
    const result: Entry[] = []
    generateBlock(result, shower, stream, prefix, block, utcMs, utcMs + 1, undefined, { x, y })
    return result.find((entry) => entry.id === id)
  }
}

/** Fully addressable simulation. A regional request restricts the result, never the seed. */
export function createArrivals(seed: number, shower: Shower = geminids) {
  if (!Number.isSafeInteger(seed)) throw new RangeError('Seed must be a safe integer')
  const prefix = [shower.id, shower.version, GENERATOR, seed].join('.')
  const populations = arrivalStreams(shower, resolvePopulations(shower))
  function query(streams: readonly ArrivalStream[]) {
    function flux(longitudeDeg: number, minimumMg = 0) {
      if (!Number.isFinite(minimumMg) || minimumMg < 0)
        throw new RangeError('Invalid mass threshold')
      return streams.reduce(
        (sum, stream) =>
          sum + stream.keep * stream.flux(longitudeDeg) * massFractionAbove(stream.mass, minimumMg),
        0,
      )
    }

    /** Expected arrivals through a perpendicular collecting area, without generating particles. */
    function expectedCount(fromMs: number, toMs: number, areaKm2: number, minimumMg = 0) {
      if (!Number.isFinite(areaKm2) || areaKm2 < 0) throw new RangeError('Invalid collecting area')
      if (!Number.isFinite(minimumMg) || minimumMg < 0)
        throw new RangeError('Invalid mass threshold')
      let expected = 0
      for (const { startMs, start, end } of blocks(fromMs, toMs)) {
        const lo = Math.max(0, (fromMs - startMs) / BLOCK_MS)
        const hi = Math.min(1, (toMs - startMs) / BLOCK_MS)
        const a = flux(start.solarLongitudeJ2000Deg, minimumMg)
        const b = flux(end.solarLongitudeJ2000Deg, minimumMg)
        const average = a + ((b - a) * (lo + hi)) / 2
        expected += ((average * (hi - lo) * BLOCK_MS) / HOUR_MS) * areaKm2
      }
      return expected
    }

    /** Exact generated crossings in [fromMs, toMs). Without a region this queries all of Earth. */
    function between(fromMs: number, toMs: number, region?: EntryRegion) {
      if (region) {
        assertFiniteVector(region.centerEcefKm)
        if (!(region.radiusKm > 0 && Number.isFinite(region.radiusKm)))
          throw new RangeError('Invalid region radius')
      }
      const events: Entry[] = []
      for (const block of blocks(fromMs, toMs)) {
        for (const stream of streams)
          generateBlock(events, shower, stream, prefix, block, fromMs, toMs, region)
      }
      return events.sort((a, b) => a.utcMs - b.utcMs || (a.id < b.id ? -1 : a.id === b.id ? 0 : 1))
    }

    /** A finite marker lifetime ending at the requested instant, including that millisecond. */
    function recent(utcMs: number, lifetimeMs: number, region?: EntryRegion) {
      return between(utcMs - lifetimeMs + 1, utcMs + 1, region)
    }

    return { seed, flux, expectedCount, between, recent }
  }
  return {
    ...query(populations),
    // Filter after resolving weights. Resolving a one-population shower here
    // would give each member the entire shared flux and reroll its events.
    forPopulation(id: string) {
      const selected = populations.filter((p) => p.id === id)
      if (!selected.length) throw new RangeError('Unknown population: ' + id)
      return query(selected)
    },
  }
}
