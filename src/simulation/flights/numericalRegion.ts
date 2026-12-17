import { geodeticToEcef, WGS84, type ObserverSite } from '../../astronomy/earth'
import { add, dot, magnitude, subtract, type Vec3 } from '../../astronomy/vector'
import { BLOCK_MS, createArrivals, ENTRY_KM, type Entry, type EntryRegion } from '../arrivals'
import type { Kinematics } from '../arrivals/kinematics'
import {
  geminidShower,
  prepareShower,
  resolveDefaults,
  type ProfileChoice,
  type StructureChoice,
  type ShowerDefinition,
} from '../showers'
import { STRETCH, blockMotion, entryOrder, type PopulationArrivals } from './discovery'
import { standard1976 } from '../atmosphere'
import { resolveMaterial, type MaterialProfileId } from '../materials'
import { structuralSettings, type Structure } from '../fragmentation/settings'
import type { Aerodynamics } from '../physics/body'
import { entryPath, scale } from '../physics/path'
import { referenceLimits } from '../physics/propagate'

// The standard collinear models and atmosphere share these solver limits.
// See docs/numerical-region.md for the inequalities.
const HISTORY_MS = referenceLimits.maxTimeS * 1000
const LIMIT = referenceLimits.minSpeedMS / 1000
const STEP = referenceLimits.stepS
const R = WGS84.equatorialRadiusKm
const OUTER = R + STRETCH * ENTRY_KM
const TANGENT = Math.sqrt(OUTER ** 2 - R ** 2)
const SAFETY = 0.95 // minimum relative speed and mass at every RK4 stage

function dragFactor(m: Aerodynamics) {
  return (m.dragCoefficient * m.shapeFactor) / Math.cbrt(m.bulkDensityKgM3) ** 2
}

function stretch(p: Vec3) {
  return { ...p, z: p.z * STRETCH }
}

function horizon(site: ObserverSite) {
  // Below sea level the sky uses a local horizontal through the true site,
  // but occlusion is checked from the corresponding surface location.
  const actual = geodeticToEcef(site)
  const origin = site.elevationM < 0 ? geodeticToEcef({ ...site, elevationM: 0 }) : actual
  const o = stretch(origin)
  const below = (STRETCH * Math.max(0, -site.elevationM)) / 1000
  const radius = magnitude(o)
  const tangent = Math.sqrt(Math.max(0, radius ** 2 - R ** 2))
  const range = tangent + Math.sqrt(TANGENT ** 2 + 2 * R * below) + 0.01

  // A descending line of sight may reach a nearby point before hitting
  // Earth. Include both the near cap and directions clear of the tangent
  // cone. Their maximum is convex, so checking both ends encloses a ray.
  function possible(p: Vec3) {
    const d = subtract(p, o)
    return dot(d, o) + tangent * Math.max(tangent, magnitude(d)) >= -R * (below + 0.001)
  }

  return { origin, o, radius, range, possible }
}

type Horizon = ReturnType<typeof horizon>
type Bound = { latestMs: number; region: EntryRegion }
type Candidate = { entry: Entry; latestMs: number; riseMs: number; setMs: number }
type Block = Bound & { candidates?: Candidate[] }

function boundBlock(
  startMs: number,
  site: Horizon,
  stream: Kinematics,
  arrivals: PopulationArrivals,
): Bound | null {
  const motion = blockMotion(startMs, stream, arrivals)
  if (!motion) return null
  const { source, turn } = motion
  const center = dot(source, site.o)
  const error = site.range + site.radius * turn
  if (center + error < -TANGENT) return null

  // Bound the WHOLE chord before ground/exit, even when the observable
  // part and the intrinsic optical maximum occur at different times.
  const b = center - error
  const reach = b > TANGENT ? b - Math.sqrt(b * b - TANGENT * TANGENT) : 2 * TANGENT
  return {
    latestMs: startMs + BLOCK_MS + Math.ceil(1000 * (STEP + reach / (SAFETY * LIMIT))),
    region: {
      centerEcefKm: add(site.origin, scale(source, reach / 2)),
      radiusKm: site.range + reach * (0.5 + turn),
    },
  }
}

// Resolution affects false positives and CPU cost only.
const CELLS = 192
const BANDS = 24
const air = (km: number) => standard1976.densityAt(Math.max(0, Math.min(120000, 1000 * km)))

// Enclose cumulative drag, not a fitted lifetime percentile. The speed
// history cannot fall below a given fraction of the starting speed too
// early without exhausting its available log speed drop before the end.
function createBounds(profile: MaterialProfileId, realization: number, structure: Structure) {
  const lower = new Float64Array(CELLS + 1)
  const upper = new Float64Array(CELLS + 1)
  const first = new Int32Array(BANDS)
  const weights = new Float64Array(BANDS)

  return (entry: Entry, site: Horizon): Candidate | null => {
    const path = entryPath(entry)
    const p = stretch(entry.positionEcefKm)
    const u = stretch(path.direction)
    const length = path.endDistanceM / 1000
    const possibleAt = (km: number) => site.possible(add(p, scale(u, km)))
    const above = site.possible(p)
    const endsAbove = possibleAt(length)
    if (!above && !endsAbove) return null
    // A ray with just one eligible end crosses the convex shadow only
    // once. Keep the bracketing cell. A ray with two eligible ends can
    // enter and leave the shadow, so retain its full span in that case.
    let riseKm = 0,
      setKm = length
    if (above !== endsAbove) {
      let left = 0,
        right = length
      for (let n = 0; n < 10; n++) {
        const midpoint = (left + right) / 2
        if (possibleAt(midpoint) === above) left = midpoint
        else right = midpoint
      }
      if (above) setKm = right
      else riseKm = left
    }
    const vv = dot(u, u),
      pv = dot(p, u),
      pp = dot(p, p)
    const closest = -pv / vv
    const z = (km: number) => Math.sqrt(pp + km * (2 * pv + km * vv)) - R
    const dx = length / CELLS
    const speed = entry.relativeKmS
    const maxLoss = Math.log(speed / LIMIT)
    // A compact body can penetrate farther than the 3D reference. Use the
    // weaker possible drag of this entry's two models for the shared bound.
    const material = resolveMaterial(entry, profile, realization)
    const breakup = structuralSettings(entry, structure, profile, realization)
    // A lineage never gains mass or speed. For a grain the shape is
    // inherited but compaction changes the area. Bound both the weakest
    // future drag and the strongest drag earlier along the same ray.
    const parent = dragFactor(material.thermal)
    const grain =
      breakup && breakup.mode !== 'split'
        ? dragFactor({ ...material.thermal, bulkDensityKgM3: material.grainDensityKgM3 })
        : parent
    const minDrag = Math.min(dragFactor(material.classical), parent, grain)
    const relativeDrag = Math.max(dragFactor(material.classical), parent, grain) / minDrag
    const columnLimit = (maxLoss * Math.cbrt(path.massKg)) / (1000 * minDrag * dx)
    const pad = STRETCH * STEP * speed + 1e-5
    let previous = z(0)
    let duration = 0,
      visibleDuration = 0
    first.fill(0)
    for (let k = 1; k < BANDS; k++) {
      weights[k] = Math.exp((maxLoss * (k + 1)) / BANDS) - Math.exp((maxLoss * k) / BANDS)
    }
    for (let i = 1; i <= CELLS; i++) {
      const here = z(i * dx)
      const peak = Math.max(previous, here)
      const valley =
        (i - 1) * dx < closest && closest < i * dx ? z(closest) : Math.min(previous, here)
      previous = here
      // Geodetic height lies in [z/stretch, z]. Pad for RK4 stage locations.
      lower[i] = lower[i - 1]! + SAFETY * air(peak + pad)
      upper[i] = upper[i - 1]! + (relativeDrag * air(valley / STRETCH - pad)) / SAFETY ** (4 / 3)

      // If the last nonterminal state is in cell i, each k bounds how
      // many earlier cells must have been traversed above speed band k.
      let time = (i * speed) / LIMIT
      for (let k = 1; k < BANDS; k++) {
        let j = first[k]!
        while (j < i - 1 && lower[j + 1]! + (BANDS / k - 1) * upper[j + 1]! < lower[i - 1]!) j++
        first[k] = j
        time -= weights[k]! * j
      }
      duration = Math.max(duration, time)
      if ((i - 1) * dx <= setKm) visibleDuration = duration
      if (lower[i]! > columnLimit) {
        // Even the heaviest possible remaining mass cannot reach this
        // boundary above the speed cutoff. Allow one final terminal step.
        if (riseKm > i * dx + pad) return null
        break
      }
    }
    const deadline = (units: number) =>
      entry.utcMs + Math.ceil(1000 * (STEP + (units * dx) / (speed * SAFETY))) + 1
    return {
      entry,
      latestMs: deadline(duration),
      riseMs: entry.utcMs + Math.floor(1000 * (riseKm / speed - STEP)) - 1,
      setMs: deadline(visibleDuration),
    }
  }
}

/** Camera-independent superset for closed numerical trajectory intervals
 * or intrinsic peak queries. The caller includes any prior exposure history.
 * Use exposureOnly to exclude times outside the possible viewing window
 * for rendering only. Score full flights for peak-based sighting reports.
 * Filter exact endpoints and visibility after integrating the candidates. */
export function createNumericalRegion(
  site: ObserverSite,
  seed: number,
  profile: ProfileChoice = 'population',
  realization = 0,
  structure: StructureChoice = 'population',
  definition: ShowerDefinition = geminidShower,
) {
  const observer = horizon(site)
  const shower = prepareShower(definition)
  const arrivals = createArrivals(seed, shower)
  const queries = shower.populations.map(({ id, motion }) => {
    const settings = resolveDefaults(shower, id, profile, structure)
    const bound = createBounds(settings.profile, realization, settings.structure)
    return populationQuery(observer, arrivals.forPopulation(id), motion, bound)
  })
  function* steps(
    fromMs: number,
    toMs: number,
    exposureOnly = false,
  ): Generator<number, readonly Entry[]> {
    if (queries.length === 1) return yield* queries[0]!(fromMs, toMs, exposureOnly)
    const groups: Entry[][] = []
    for (const query of queries) groups.push(yield* query(fromMs, toMs, exposureOnly))
    return groups.flat().sort(entryOrder)
  }
  // Synchronous scientific queries and the worker use the same algorithm.
  function discover(fromMs: number, toMs: number, exposureOnly = false) {
    const iterator = steps(fromMs, toMs, exposureOnly)
    let result = iterator.next()
    while (!result.done) result = iterator.next()
    return result.value
  }
  return Object.assign(discover, { steps })
}

function populationQuery(
  observer: Horizon,
  arrivals: PopulationArrivals,
  stream: Kinematics,
  bound: ReturnType<typeof createBounds>,
) {
  const blocks = new Map<number, Block | null>()
  return function* (
    fromMs: number,
    toMs: number,
    exposureOnly: boolean,
  ): Generator<number, Entry[]> {
    if (
      !Number.isFinite(fromMs) ||
      !Number.isFinite(toMs) ||
      toMs < fromMs ||
      fromMs < -8.64e15 + HISTORY_MS + BLOCK_MS ||
      toMs > 8.64e15 - BLOCK_MS
    )
      throw new RangeError('Expected an ordered finite numerical interval')
    const result: Entry[] = []
    const first = Math.floor((fromMs - HISTORY_MS) / BLOCK_MS) * BLOCK_MS
    for (let start = first; start <= toMs; start += BLOCK_MS) {
      // Zero signals a cancellation checkpoint before the denominator is
      // known. It never counts as new progress on the worker's stall timer.
      if (start !== first) yield 0
      let block = blocks.get(start)
      if (block === undefined) {
        block = boundBlock(start, observer, stream, arrivals)
        if (blocks.size >= HISTORY_MS / BLOCK_MS + 16) blocks.delete(blocks.keys().next().value!)
        blocks.set(start, block)
      }
      if (!block) continue
      if (block.latestMs < fromMs) {
        // Remember the tight deadline even after dropping the entries.
        if (block.candidates && block.latestMs < fromMs - 30_000) delete block.candidates
        continue
      }
      if (!block.candidates) {
        // The bound calculation owns scratch arrays until it returns.
        // Only publish a complete block to other interleaved queries.
        const candidates: Candidate[] = []
        let latestMs = start
        let count = 0
        for (const entry of arrivals.between(start, start + BLOCK_MS, block.region)) {
          const candidate = bound(entry, observer)
          if (candidate) {
            latestMs = Math.max(latestMs, candidate.latestMs)
            candidates.push(candidate)
          }
          if (++count % 32 === 0) yield 0
        }
        block.latestMs = Math.min(block.latestMs, latestMs)
        if (latestMs < fromMs - 30_000) continue
        block.candidates = candidates
      }
      for (const { entry, latestMs, riseMs, setMs } of block.candidates) {
        if (entry.utcMs > toMs) break
        if (latestMs >= fromMs && (!exposureOnly || (riseMs <= toMs && setMs >= fromMs)))
          result.push(entry)
      }
    }
    return result
  }
}
