import { enuToHorizontal, type Horizontal } from '../astronomy/frames'
import type { ObserverSite } from '../astronomy/earth'
import { add, dot, subtract, type Vec3 } from '../astronomy/vector'
import { LIGHT_HISTORY_MS, type SkyFlight } from '../simulation/flights/exposure'
import { createFlight, positionAt, type Flight } from '../simulation/flights/model'
import type { Entry } from '../simulation/arrivals'
import type { AuthoredSky } from './authoredSky'
import type { LocalRank } from './skyProtocol'
import {
  flightObserver,
  geometricIntensity,
  type FlightObserver,
} from '../simulation/flights/observer'
import { createFlightQuery } from '../simulation/flights/region'
import { scale } from '../simulation/physics/path'
import type { FlightSolution, MotionSolution } from '../simulation/solutions'
import { wideFov } from './view'
import { previousUtc } from '../simulation/solutions/interpolation'
import { geminidShower, modelReason, type ShowerDefinition } from '../simulation/showers'

export type SkyPoint = { x: number; y: number }

export interface PathGuide {
  id: string
  selected: boolean
  path: string
  begin: SkyPoint | null
  end: SkyPoint | null
}

/** All descendants currently stay on the entry ray. The farthest point
 * can belong to a branch which expires before the event's final instant. */
export function guideSegment(flight: FlightSolution | MotionSolution) {
  const origin = flight.entry.positionEcefKm
  const start = flight.sampleMotion(flight.entry.utcMs) ?? flight.sampleMotion(flight.onsetMs)
  if (!start) return null
  let end = start.position
  let length2 = -1
  for (const branch of flight.system?.branches ?? [flight]) {
    const sample =
      branch.sampleMotion(branch.endMs) ?? branch.sampleMotion(previousUtc(branch.endMs))
    if (!sample) continue
    const displacement = subtract(sample.position, origin)
    const d2 = dot(displacement, displacement)
    if (d2 > length2) {
      end = sample.position
      length2 = d2
    }
  }
  const delta = subtract(end, start.position)
  return {
    start: start.position,
    end,
    length2,
    at: (t: number): Vec3 => add(start.position, scale(delta, t)),
  }
}

export function projectGuide(
  flight: SkyFlight,
  observer: FlightObserver,
  project: (h: Horizontal) => SkyPoint | null,
  selected: boolean,
  fov = wideFov,
): PathGuide {
  const line = 'sampleMotion' in flight && flight.system ? guideSegment(flight) : null
  const point = (fraction: number) => {
    const t = flight.onsetMs + (flight.endMs - flight.onsetMs) * fraction
    const position = line
      ? line.at(fraction)
      : 'sampleMotion' in flight
        ? flight.sampleMotion(t)?.position
        : positionAt(flight, t)
    if (!position) return null
    const { enu, occluded } = observer.direction(position)
    return occluded ? null : project(enuToHorizontal(enu))
  }
  // A straight line in space projects to a line. Intermediate samples clip
  // long paths at the edge of the field of view and the curved horizon.
  let path = ''
  let connected = false
  const intervals = Math.ceil(32 * Math.max(1, wideFov / Math.max(1, fov)))
  for (let i = 0; i <= intervals; i++) {
    const p = point(i / intervals)
    if (p) path += (connected ? 'L' : 'M') + p.x + ',' + p.y
    connected = !!p
  }
  return {
    id: flight.entry.id,
    selected,
    path,
    begin: point(0),
    end: point(1),
  }
}

export function createFlightView(
  site: ObserverSite,
  seed: number,
  shower: ShowerDefinition = geminidShower,
) {
  // The observer is also used for numerical playback, even when the shower
  // has no empirical calibration. Only construct the query if it is sampled.
  let query: ReturnType<typeof createFlightQuery> | undefined
  const observer = flightObserver(site)
  return {
    observer,
    sample(utcMs: number, minimumMg: number, enhanced: boolean) {
      query ??= createFlightQuery(site, seed, shower)
      const flights = query(utcMs - LIGHT_HISTORY_MS, utcMs).filter(
        (f) => f.entry.massMg >= minimumMg,
      )
      return { flights, observer, utcMs, enhanced }
    },
  }
}

/** Compare received light at each intrinsic maximum within the current bin.
 * This shortcut never changes the rate, seed, or event properties. */
export function brightestEntry(
  entries: readonly Entry[],
  site: ObserverSite,
  shower: ShowerDefinition = geminidShower,
  authored?: AuthoredSky,
  numerical?: LocalRank,
) {
  if (!numerical && modelReason(shower, 'empirical')) return undefined
  const observer = flightObserver(site)
  let best: Entry | undefined
  let flux = 0
  for (const entry of entries) {
    // Iterate in entry order so ties are independent of which source won
    // the generated ranking. Never fit a sky model to an applied trial.
    let received: number
    if (entry.draws) {
      const flight = authored?.find(entry.id)?.solution
      if (!flight?.light.peak) continue
      received = geometricIntensity(observer, flight, flight.peakMs)
    } else if (numerical) {
      if (numerical.entryId !== entry.id) continue
      received = numerical.intensity
    } else {
      const flight = createFlight(entry, shower)
      if (!flight) continue
      received = observer.measure(flight, flight.peakMs).received
    }
    if (received > flux) {
      best = entry
      flux = received
    }
  }
  return best
}

export function replayStart(flight: Flight) {
  return Math.max(flight.entry.utcMs, flight.onsetMs - 50)
}

/** Map elapsed time onto a selected flight. Loop skipping is a direct modulo
 * operation so resuming a backgrounded tab never replays intermediate loops. */
export function flightCursor(flight: Flight, utcMs: number, loop: boolean) {
  const start = flight.entry.utcMs
  const stop = flight.endMs + LIGHT_HISTORY_MS
  if (utcMs < stop) return { utcMs: Math.max(start, utcMs), finished: false }
  if (!loop) return { utcMs: stop, finished: true }
  const replay = replayStart(flight)
  return { utcMs: replay + ((utcMs - stop) % (stop - replay)), finished: false }
}
