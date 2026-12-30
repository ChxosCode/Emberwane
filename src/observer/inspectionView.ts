import { DEG, enuToHorizontal, horizontalToEnu, type Horizontal } from '../astronomy/frames'
import { add, dot, magnitude, subtract, type Vec3 } from '../astronomy/vector'
import { LIGHT_HISTORY_MS } from '../simulation/flights/exposure'
import { cloudDirection, cloudExtinctionMag } from '../simulation/clouds/direct'
import type { SkyFlight } from '../simulation/flights/exposure'
import { magnitudeFromIntensity } from '../simulation/flights/model'
import { apertureFlux, receivedIntensity, visibleSources } from '../simulation/flights/observer'
import type { FlightObserver } from '../simulation/flights/observer'
import { scale } from '../simulation/physics/path'
import { previousUtc } from '../simulation/solutions/interpolation'
import type { FlightSolution } from '../simulation/solutions'
import { extinctionMag } from '../simulation/visibility/atmosphere'
import type { Environment } from '../simulation/visibility/environment'
import { terrainBlocks, type Terrain } from './terrain'
import { guideSegment, type SkyPoint } from './flights'
import { wideFov, maxFov } from './view'

export type Project = (h: Horizontal) => SkyPoint | null

export function longestTrack(solutions: readonly FlightSolution[]) {
  let best: FlightSolution | null = null
  let length = -1
  for (const s of solutions) {
    const distance = guideSegment(s)?.length2 ?? -1
    if (distance > length) {
      length = distance
      best = s
    }
  }
  return best
}

export function flightDirection(
  solution: FlightSolution,
  observer: FlightObserver,
  utcMs: number,
  blocked?: (dir: Horizontal) => boolean,
) {
  const state = solution.sampleMotion(utcMs)
  if (!state) return null
  const { enu, occluded } = observer.direction(state.position)
  if (!occluded) {
    const dir = enuToHorizontal(enu)
    if (!blocked?.(dir)) return dir
  }
  if (!solution.system) return null
  // A hidden representative point need not imply a hidden event.
  const sources = visibleSources(observer, solution.system, utcMs, 0, blocked)
  return sources.sort((a, b) => b.flux - a.flux)[0]?.dir ?? null
}

// Every current model follows the incident ray. The visible directions
// occupy one great-circle arc. Include whichever solution travels farthest.
export function fitTrajectory(
  solutions: readonly FlightSolution[],
  observer: FlightObserver,
  aspect: number,
) {
  const ends: Vec3[] = []
  for (const solution of solutions) {
    const segment = guideSegment(solution)
    if (!segment) continue
    // Clip in distance, independent of the speed or which piece leads.
    // An initially hidden grazer can rise through the local horizon.
    const a = observer.direction(segment.start).enu
    const b = observer.direction(segment.end).enu
    if (a.z < 0 && b.z < 0) continue
    const crossing = () => add(a, scale(subtract(b, a), a.z / (a.z - b.z)))
    for (const end of [a.z >= 0 ? a : crossing(), b.z >= 0 ? b : crossing()]) {
      const r = magnitude(end)
      if (r > 0) ends.push(scale(end, 1 / r))
    }
  }
  return fitDirections(ends, aspect, wideFov)
}

// Watch uses the luminous arc, not the invisible portion from the top of
// the atmosphere. Probe the strongest received instant even if terrain leaves
// only a brief gap. Keep the parked observation's zoom whenever it fits.
export function watchFraming(
  solution: FlightSolution,
  observer: FlightObserver,
  aspect: number,
  fov: number,
  blocked: (dir: Horizontal) => boolean,
  receivedMs: number,
) {
  const spans = solution.light.intervals
  const start = spans.length ? solution.entry.utcMs + spans[0]!.startS * 1000 : solution.onsetMs
  const end = spans.length ? solution.entry.utcMs + spans.at(-1)!.endS * 1000 : solution.endMs
  const rays: Vec3[] = []
  function probe(time: number) {
    const dir = flightDirection(solution, observer, time, blocked)
    if (dir) rays.push(horizontalToEnu(dir))
  }
  probe(receivedMs)
  probe(solution.peakMs)
  for (let i = 0; i <= 48; i++) probe(start + ((end - start) * i) / 48)
  const fit = fitDirections(rays, aspect, fov)
  if (fit && fit.fov === maxFov && rays.length) {
    const peak = enuToHorizontal(rays[0]!)
    fit.azimuth = peak.azimuthDeg
    fit.altitude = Math.max(0, peak.altitudeDeg)
  }
  return { fit, start: Math.min(start, receivedMs) - 3000 }
}

export function fitDirections(ends: Vec3[], aspect: number, minimum: number) {
  if (!ends.length) return null
  let separation = 1,
    midpoint = ends[0]!
  for (const a of ends)
    for (const b of ends) {
      const cosine = dot(a, b)
      if (cosine < separation) {
        separation = cosine
        midpoint = add(a, b)
      }
    }
  if (magnitude(midpoint) < 1e-8) return null
  const { azimuthDeg, altitudeDeg } = enuToHorizontal(midpoint)
  const half = Math.acos(Math.max(-1, separation)) / 2
  const fov = (2 * Math.atan((1.14 * Math.tan(half)) / Math.min(1, Math.max(0.1, aspect)))) / DEG
  return {
    azimuth: azimuthDeg,
    altitude: Math.max(0, altitudeDeg),
    fov: Math.min(maxFov, Math.max(minimum, fov)),
  }
}

export function solutionPath(
  solution: FlightSolution,
  observer: FlightObserver,
  project: Project,
  mask: Terrain,
  fov = wideFov,
) {
  let path = '',
    connected = false
  let begin: SkyPoint | null = null,
    end: SkyPoint | null = null
  const segment = guideSegment(solution)
  // At telescope scales the entire viewport can fit between two samples
  // of the ordinary guide. Keep sampling density proportional to zoom.
  const intervals = Math.ceil(48 * Math.max(1, wideFov / Math.max(1, fov)))
  for (let i = 0; segment && i <= intervals; i++) {
    const { enu, occluded } = observer.direction(segment.at(i / intervals))
    const dir = occluded ? null : enuToHorizontal(enu)
    const point = dir && !terrainBlocks(mask, dir) ? project(dir) : null
    if (point) {
      path += (connected ? 'L' : 'M') + point.x + ',' + point.y
      if (i === 0) begin = point
      if (i === intervals) end = point
    }
    connected = !!point
  }
  return { id: solution.entry.id, selected: true, path, begin, end }
}

// A sighting outlives the projected hit and needs neither screen coordinates nor a trace.
// Legacy workspaces identify the crossing but lack a witnessed time and magnitude.
export interface LastSighting {
  readonly flight: Pick<SkyFlight, 'entry' | 'endMs'>
  readonly instant: number
  readonly mag: number | undefined
}
export interface ViewedFlight extends SkyPoint {
  readonly flight: SkyFlight
  readonly instant: number
  readonly mag: number
}

/** The nearest sample chooses the event. Keep the established inspection
 * instant at its brightest qualifying sample inside the same hit area. A
 * cluster of fragments still supplies just one candidate for its root. */
export function pickFlight(
  hits: readonly ViewedFlight[],
  x: number,
  y: number,
  width: number,
  height: number,
) {
  const closest = new Map<string, { hit: ViewedFlight; distance: number }>()
  for (const hit of hits) {
    const distance = Math.hypot(x - (hit.x * width) / 100, y - (hit.y * height) / 100)
    if (distance >= 20) continue
    const id = hit.flight.entry.id
    const best = closest.get(id)
    if (!best) {
      closest.set(id, { hit, distance })
      continue
    }
    best.distance = Math.min(best.distance, distance)
    if (hit.mag < best.hit.mag || (hit.mag === best.hit.mag && hit.instant > best.hit.instant))
      best.hit = hit
  }
  return [...closest.values()].sort(
    (a, b) => a.distance - b.distance || compareHits(a.hit, b.hit),
  )[0]?.hit
}

function compareHits(a: ViewedFlight, b: ViewedFlight) {
  const x = a.flight.entry.id,
    y = b.flight.entry.id
  return a.mag - b.mag || (x < y ? -1 : x > y ? 1 : 0)
}

// Inspect only meteors encountered inside the current view. Sample the
// projected head over its shutter, including short flashes between frames.
export function viewedFlights(
  flights: readonly SkyFlight[],
  observer: FlightObserver,
  project: Project,
  mask: Terrain,
  env: Environment,
  at: number,
) {
  const hits: ViewedFlight[] = []
  for (const flight of flights) {
    const lo = Math.max(flight.onsetMs, at - LIGHT_HISTORY_MS)
    const hi = Math.min(at, flight.endMs)
    if (hi <= lo) continue
    const peak = Math.min(hi, Math.max(lo, flight.peakMs))
    const times = new Set([peak, hi, (lo + hi) / 2, lo])
    const system = 'sampleMotion' in flight ? flight.system : undefined
    if (system) {
      for (const branch of system.branches) {
        if (branch.startMs >= hi || branch.endMs <= lo) continue
        for (const t of [
          branch.startMs,
          branch.peakMs,
          previousUtc(branch.endMs),
          Math.min(hi, branch.endMs),
        ])
          if (t >= lo && t <= hi) times.add(t)
      }
    }
    for (const instant of times) {
      if (system) {
        const k = env.conditions.extinction
        // A bright neighbor just outside the viewport must not make an
        // otherwise invisible grain eligible for selection at the edge.
        const sources = visibleSources(
          observer,
          system,
          instant,
          k,
          (dir) => terrainBlocks(mask, dir),
          env.clouds?.optics.beam,
        ).flatMap((source) => {
          const point = project(source.dir)
          return point ? [{ ...source, point }] : []
        })
        for (const source of sources) {
          const mag = magnitudeFromIntensity(apertureFlux(source, sources))
          if (mag > env.sample(source.dir, instant).limit + k + 0.6) continue
          hits.push({ ...source.point, flight, instant, mag })
        }
        continue
      }
      let r: ReturnType<typeof enuToHorizontal>
      let apparentMag: number, range: number
      if ('sampleMotion' in flight) {
        const motion = flight.sampleMotion(instant)
        if (!motion?.intensity) continue
        const { enu, occluded } = observer.direction(motion.position)
        if (occluded) continue
        r = enuToHorizontal(enu)
        range = magnitude(enu)
        apparentMag = magnitudeFromIntensity(receivedIntensity(motion.intensity, range))
      } else {
        const measurement = observer.measure(flight, instant)
        if (!measurement.received) continue
        r = measurement
        range = measurement.rangeKm
        apparentMag = measurement.apparentMag
      }
      if (r.altitudeDeg < 0 || terrainBlocks(mask, r)) continue
      const point = project(r)
      if (!point) continue
      const k = env.conditions.extinction
      const loss = env.clouds
        ? cloudExtinctionMag(
            env.clouds.optics.depth(cloudDirection(horizontalToEnu(r)), instant, range),
          )
        : 0
      const mag = apparentMag + extinctionMag(r.altitudeDeg, k) + loss
      if (mag > env.sample(r, instant).limit + k + 0.6) continue
      hits.push({ ...point, flight, instant, mag })
    }
  }
  return hits.sort(compareHits)
}
