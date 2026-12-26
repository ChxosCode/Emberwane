import type { ObserverSite } from '../../astronomy/earth'
import { DEG, enuToHorizontal, horizontalToEnu, type Horizontal } from '../../astronomy/frames'
import { observeAt } from '../../astronomy/observation'
import { dot, magnitude, subtract, type Vec3 } from '../../astronomy/vector'
import { geminidShower, prepareShower, type ShowerDefinition } from '../showers'
import { intensityAt, magnitudeFromIntensity, positionAt, type Flight } from '../flights/model'
import {
  apertureFlux,
  flightObserver,
  receivedIntensity,
  relativeCloudFlux,
  visibleSources,
  type FlightObserver,
} from '../flights/observer'
import { createFlightQuery } from '../flights/region'
import { cloudDirection, cloudExtinctionMag } from '../clouds/direct'
import { previousUtc } from '../solutions/interpolation'
import type { FlightSolution, MotionSolution } from '../solutions'
import { extinctionMag, transmission } from './atmosphere'
import {
  environment,
  luminance,
  stellarLimit,
  type ObservingConditions as Conditions,
  type Environment,
} from './environment'
import { observerDraw, perceptionProbability } from './perception'

export const FIELD_ALTITUDE_DEG = 50
export const FIELD_RADIUS_DEG = 52.5
const fieldCosine = Math.cos(FIELD_RADIUS_DEG * DEG)
export interface Obstruction {
  (direction: Horizontal): boolean
  /** Optional probes around terrain transitions. Pure point queries and
   * level-horizon studies retain their original search. */
  crossings?: (
    startMs: number,
    endMs: number,
    direction: (utcMs: number) => Horizontal | null,
    visit: (utcMs: number) => void,
    /** Short shutter slices can request finer brackets than sighting searches. */
    precisionMs?: number,
  ) => void
}

export interface Sighting {
  readonly flight: Flight
  /** Brightest received light. Magnitude is +Infinity for a fully hidden flight. */
  readonly receivedMs: number
  readonly receivedMag: number
  /** Best contrast anywhere above the horizon. Conditional on watching that region. */
  readonly bestMs: number
  readonly probability: number
  /** Best contrast restricted to the reference observer's fixed circular field. */
  readonly inField: boolean
  readonly referenceMs: number
  readonly referenceProbability: number
  readonly seen: boolean
  /** Every sampled luminous path transmitted at most one part in 100 million. */
  readonly cloudObscured?: true
}

function peakSecond(flight: Pick<Flight, 'peakMs'>) {
  return Math.floor(flight.peakMs / 1000) * 1000
}

/** Freeze the slowly varying Sun and Moon for one flight, even on rewind. */
export function environmentAtPeak(
  flight: Pick<Flight, 'peakMs'>,
  site: ObserverSite,
  conditions: Conditions,
  shower: ShowerDefinition = geminidShower,
) {
  return environment(
    observeAt({ site, epochUtcMs: peakSecond(flight) }, 0, shower),
    conditions,
    flight.peakMs,
  )
}

/** A report retains all positive probabilities and one brightest path.
 * Cloud integration is expensive enough to warrant a conservative rejection
 * test. This never shortens the search on a retained flight. */
export function weatherReportFilter(observer: FlightObserver, conditions: Conditions) {
  const { extinction: k, sensitivity, limit, skyMag } = conditions
  // The minimum natural glow over scattering masses [1,5] occurs at an
  // endpoint. Even opaque clouds retain 45% of this floor. Ignore every
  // other positive contribution to give each event its best possible sky.
  const floor = 0.45 * luminance(Math.max(22, skyMag)) * Math.min(1, 5 * transmission(4 * k))
  const maximumLimit = limit === null ? stellarLimit(floor) + 0.2 + sensitivity : limit + k
  let winner = Infinity
  return {
    include(flight: Flight | MotionSolution) {
      if (!Number.isFinite(winner)) return true
      // All components share the entry line. For a multi-component system
      // use the brightest and closest possible endpoints of every branch.
      const numerical = 'sampleMotion' in flight
      let flux = 0
      for (const part of numerical ? (flight.system?.branches ?? [flight]) : [flight]) {
        let start: Vec3, end: Vec3
        if ('sampleMotion' in part) {
          const last =
            part.termination === 'split' || part.termination === 'release'
              ? previousUtc(part.endMs)
              : part.endMs
          const a = part.sampleMotion('startMs' in part ? part.startMs : part.onsetMs)
          const b = part.sampleMotion(last)
          if (!a || !b) return true
          start = a.position
          end = b.position
        } else {
          start = positionAt(part, part.onsetMs)
          end = positionAt(part, part.endMs)
        }
        const a = observer.direction(start).enu,
          b = observer.direction(end).enu
        const up = Math.max(a.z, b.z)
        if (up < 0) continue
        const delta = subtract(b, a),
          length2 = dot(delta, delta)
        const t = length2 ? Math.max(0, Math.min(1, -dot(a, delta) / length2)) : 0
        const distance = Math.hypot(a.x + t * delta.x, a.y + t * delta.y, a.z + t * delta.z)
        if (!distance) return true
        const altitude = Math.asin(Math.min(1, up / distance)) / DEG
        const intensity =
          'peakIntensity' in part ? part.peakIntensity : part.sampleMotion(part.peakMs)?.intensity
        if (intensity === undefined) return true
        flux += receivedIntensity(intensity, distance) * transmission(extinctionMag(altitude, k))
      }
      // Include the fade-out bin of the visual probability curve and a
      // rounding guard. A tie for brightest must preserve chronological order.
      return magnitudeFromIntensity(flux) <= Math.max(winner, maximumLimit + 0.6) + 1e-6
    },
    record(receivedMag: number) {
      winner = Math.min(winner, receivedMag)
    },
  }
}

/** Score an entire luminous flight once. Display gain, exposure and camera
 * orientation are intentionally absent. See docs/sightings.md. */
export function assessFlight(
  flight: Flight,
  observer: FlightObserver,
  env: Environment,
  blocked?: Obstruction,
): Sighting {
  return { flight, ...assessSolution(flight, observer, env, blocked) }
}

/** Observation and inspection score the whole flight with one shared observer draw. */
export function assessSolution(
  flight: FlightSolution | MotionSolution | Flight,
  observer: FlightObserver,
  env: Environment,
  blocked?: Obstruction,
): Omit<Sighting, 'flight'> {
  const { onsetMs, peakMs, endMs } = flight
  const layout = 'sampleMotion' in flight ? flight.system : undefined
  // A threshold never reached retains the exact intact search and rounding.
  const system =
    layout?.branches.length === 1 && layout.branches[0]!.kind === 'parent' ? undefined : layout
  const { azimuthDeg, observerSeed, extinction } = env.conditions
  const optics = env.clouds?.optics
  if (!Number.isSafeInteger(observerSeed)) throw new RangeError('Invalid observer seed')
  const center = horizontalToEnu({ azimuthDeg, altitudeDeg: FIELD_ALTITUDE_DEG })
  let receivedMs = peakMs
  let receivedMag = Infinity
  let bestMs = peakMs
  let bestDelta = -Infinity
  let referenceMs = peakMs
  let referenceDelta = -Infinity
  let minimumCloudLoss = Infinity

  // Each component follows a straight ECEF line, so up is monotone along
  // its own path. Switching leaders can make the aggregate direction reverse.
  function at(t: number) {
    const p = 'sampleMotion' in flight ? flight.sampleMotion(t)!.position : positionAt(flight, t)
    return observer.direction(p).enu
  }
  const last =
    'termination' in flight && (flight.termination === 'split' || flight.termination === 'release')
      ? previousUtc(endMs)
      : endMs
  // A trigger already reached at entry leaves an empty parent interval.
  if (last < onsetMs)
    return {
      receivedMs,
      receivedMag,
      bestMs,
      probability: 0,
      inField: false,
      referenceMs,
      referenceProbability: 0,
      seen: false,
    }
  const a = at(onsetMs)
  const b = at(last)
  const change = subtract(b, a)
  type Search = 'light' | 'contrast' | 'field'
  function depth(enu: Vec3, range: number, utc: number) {
    const ray = cloudDirection({ x: enu.x / range, y: enu.y / range, z: enu.z / range })
    return optics!.depth(ray, utc, range)
  }
  function sample(utcMs: number, search: Search = 'light') {
    if (system) {
      const sources = visibleSources(observer, system, utcMs, extinction, blocked)
      if (!sources.length) return
      const commonLoss = optics ? relativeCloudFlux(sources, optics, utcMs) : 0
      minimumCloudLoss = Math.min(minimumCloudLoss, commonLoss)
      if (search === 'light') {
        let sum = 0
        for (const s of sources) sum += s.flux
        const mag = magnitudeFromIntensity(sum) + commonLoss
        if (mag < receivedMag) {
          receivedMs = utcMs
          receivedMag = mag
        }
      }
      // Resolve separated heads for perception. Apertures can overlap:
      // maximize contrast, never sum probabilities over groups or instants.
      // Reject light outside the reference field before forming its groups.
      const focused = sources.filter((s) => dot(s.enu, center) >= fieldCosine * s.range)
      for (const source of sources) {
        const threshold =
          (env.conditions.limit ?? env.sample(source.dir, utcMs).limit) + extinction - commonLoss
        const delta = threshold - magnitudeFromIntensity(apertureFlux(source, sources))
        if (search !== 'field' && delta > bestDelta) {
          bestMs = utcMs
          bestDelta = delta
        }
        if (focused.includes(source)) {
          const fieldDelta =
            focused.length === sources.length
              ? delta
              : threshold - magnitudeFromIntensity(apertureFlux(source, focused))
          if (fieldDelta > referenceDelta) {
            referenceMs = utcMs
            referenceDelta = fieldDelta
          }
        }
      }
      return commonLoss
    }
    let enu: Vec3, intrinsic: number
    if ('sampleMotion' in flight) {
      const motion = flight.sampleMotion(utcMs)
      if (!motion || !(motion.intensity > 0)) return
      enu = observer.direction(motion.position).enu
      intrinsic = motion.intensity
    } else {
      const t = (utcMs - onsetMs) / (endMs - onsetMs)
      if (t <= 0 || t >= 1) return
      enu = { x: a.x + change.x * t, y: a.y + change.y * t, z: a.z + change.z * t }
      intrinsic = intensityAt(flight, utcMs)
    }
    if (enu.z < 0) return
    const range = magnitude(enu)
    if (!range) return
    const focused = dot(enu, center) >= fieldCosine * range
    if (search === 'field' && !focused) return
    const dir = enuToHorizontal(enu)
    if (blocked?.(dir)) return
    const geometric = receivedIntensity(intrinsic, range)
    const loss = optics ? cloudExtinctionMag(depth(enu, range, utcMs)) : 0
    minimumCloudLoss = Math.min(minimumCloudLoss, loss)
    const mag =
      magnitudeFromIntensity(geometric) + extinctionMag(dir.altitudeDeg, extinction) + loss
    // The stellar limit is on the catalog scale. Translate to the eye's
    // received scale by including a zenith column once on the stellar side.
    const limit = env.conditions.limit ?? env.sample(dir, utcMs).limit
    const delta = limit + extinction - mag
    if (search === 'light' && mag < receivedMag) {
      receivedMs = utcMs
      receivedMag = mag
    }
    if (search !== 'field' && delta > bestDelta) {
      bestMs = utcMs
      bestDelta = delta
    }
    if (focused && delta > referenceDelta) {
      referenceMs = utcMs
      referenceDelta = delta
    }
    return loss
  }

  if (flight.peakIntensity > 0 && endMs > onsetMs && (system || a.z >= 0 || b.z >= 0)) {
    const numerical = 'sampleMotion' in flight && flight.model !== 'empirical'
    let start = onsetMs,
      stop = last
    if (!system && (a.z < 0 || b.z < 0)) {
      // Clip to the local horizontal plane. On a decelerating track, find
      // the last above-horizon bracket endpoint at sub-millisecond precision.
      let crossing = onsetMs - (a.z / change.z) * (endMs - onsetMs)
      if (numerical) {
        let hidden = a.z < 0 ? onsetMs : last
        crossing = a.z < 0 ? last : onsetMs
        for (let i = 0; i < 48 && Math.abs(hidden - crossing) > 0.01; i++) {
          const mid = (hidden + crossing) / 2
          if (at(mid).z >= 0) crossing = mid
          else hidden = mid
        }
      }
      if (a.z < 0) start = crossing
      else stop = crossing
    }
    const arcDeg =
      Math.acos(Math.min(1, Math.max(-1, dot(a, b) / (magnitude(a) * magnitude(b))))) / DEG
    const coarse = numerical
      ? Math.min(1024, Math.max(16, Math.ceil(arcDeg * 8), Math.ceil((stop - start) / 5)))
      : Math.min(256, Math.max(6, Math.ceil(arcDeg * 4)))
    // Cloud gaps can fall between the clear-sky samples. Bound the initial
    // spacing to 1 ms on ordinary flights, then probe changing columns.
    const count = optics ? Math.max(coarse, Math.min(4096, Math.ceil(stop - start))) : coarse
    const step = (stop - start) / count
    sample(peakMs)
    // A numerical cutoff can retain nonzero optical power. Also include
    // measured bright shoulders even on minute-long grazing passes.
    if (numerical) {
      sample(start)
      sample(stop)
      const span = flight.light.halfMaximum
      if (span) {
        sample(flight.entry.utcMs + 1000 * span.startS)
        sample(flight.entry.utcMs + 1000 * span.endS)
      }
    }
    if (!system) {
      blocked?.crossings?.(start, stop, (t) => enuToHorizontal(at(t)), sample)
    } else {
      // Probe each branch even if its whole life lies between ordinary
      // samples. Both sides of release and termination are significant.
      const probes = new Set<number>()
      for (const track of system.branches) {
        const lo = track.startMs
        const hi =
          track.termination === 'split' || track.termination === 'release'
            ? previousUtc(track.endMs)
            : track.endMs
        if (hi < lo) continue
        probes.add(previousUtc(lo))
        probes.add(lo)
        probes.add(track.peakMs)
        probes.add((lo + hi) / 2)
        probes.add(hi)
        probes.add(-previousUtc(-hi))
        const direction = (at: number) => {
          const point = track.sampleMotion(at)
          return point && enuToHorizontal(observer.direction(point.position).enu)
        }
        blocked?.crossings?.(lo, hi, direction, (t) => probes.add(t))
        const up = (at: number) => {
          const point = track.sampleMotion(at)
          return point && observer.direction(point.position).enu.z >= 0
        }
        const firstVisible = up(lo)
        if (firstVisible !== up(hi)) {
          let hidden = firstVisible ? hi : lo
          let clear = firstVisible ? lo : hi
          for (let i = 0; i < 48 && Math.abs(hidden - clear) > 0.01; i++) {
            const mid = (hidden + clear) / 2
            if (up(mid)) clear = mid
            else hidden = mid
          }
          probes.add(clear)
        }
      }
      for (const instant of probes) if (instant >= start && instant <= stop) sample(instant)
    }
    // Include the outermost slivers when the field or terrain cuts a shoulder.
    const edge = Math.min(0.25, step / 4)
    sample(start + edge)
    sample(stop - edge)
    let previous: number | undefined
    for (let i = 0; i < count; i++) {
      const t = start + step * (i + 0.5)
      const loss = sample(t)
      if (
        optics &&
        loss !== undefined &&
        previous !== undefined &&
        Math.abs(loss - previous) > 0.1
      ) {
        for (let j = 1; j < 4; j++) sample(t - (step * j) / 4)
      }
      previous = loss
    }

    // Refine each maximum independently. A change in background cannot
    // move the light maximum, and field direction cannot affect either.
    function refine(when: () => number, search: Search) {
      for (let offset = step / 2; offset >= (optics ? 0.015625 : 0.25); offset /= 2) {
        const t = when()
        sample(t - offset, search)
        sample(t + offset, search)
      }
    }
    if (Number.isFinite(receivedMag)) {
      refine(() => receivedMs, 'light')
      if (bestMs !== receivedMs) refine(() => bestMs, 'contrast')
      if (Number.isFinite(referenceDelta) && referenceMs !== bestMs)
        refine(() => referenceMs, 'field')
    }
  }

  const probability = perceptionProbability(bestDelta)
  const referenceProbability = Math.min(probability, perceptionProbability(referenceDelta))
  const seen =
    referenceProbability > 0 && observerDraw(flight.entry, observerSeed) < referenceProbability
  return {
    ...(probability === 0 &&
      Number.isFinite(minimumCloudLoss) &&
      minimumCloudLoss >= 20 && { cloudObscured: true }),
    receivedMs,
    receivedMag,
    bestMs,
    probability,
    inField: Number.isFinite(referenceDelta),
    referenceMs,
    referenceProbability,
    seen,
  }
}

/** Query all candidates by intrinsic peak in [fromMs, toMs). Includes fully
 * hidden events to support side-by-side comparison of observing conditions. */
export function createSightings(
  site: ObserverSite,
  seed: number,
  blocked?: Obstruction,
  definition: ShowerDefinition = geminidShower,
) {
  const steps = createSightingSteps(site, seed, blocked, definition)
  return (fromMs: number, toMs: number, conditions: Conditions, minimumMg = 0): Sighting[] =>
    Array.from(steps(fromMs, toMs, conditions, minimumMg))
}

/** Let the report worker yield between expensive clouded paths. Callers
 * that need the full population should use createSightings above. */
export function createSightingSteps(
  site: ObserverSite,
  seed: number,
  blocked?: Obstruction,
  definition: ShowerDefinition = geminidShower,
) {
  const shower = prepareShower(definition)
  const query = createFlightQuery(site, seed, shower)
  const observer = flightObserver(site)
  return function* (
    fromMs: number,
    toMs: number,
    conditions: Conditions,
    minimumMg = 0,
    include?: (flight: Flight) => boolean,
  ): Generator<Sighting> {
    if (!(minimumMg >= 0 && Number.isFinite(minimumMg)))
      throw new RangeError('Invalid mass threshold')
    const events = query(fromMs, toMs)
      .filter((f) => f.peakMs >= fromMs && f.peakMs < toMs && f.entry.massMg >= minimumMg)
      .sort((a, b) => a.peakMs - b.peakMs || (a.entry.id < b.entry.id ? -1 : 1))
    let env: Environment | undefined
    for (const flight of events) {
      if (include && !include(flight)) continue
      if (!env || env.sky.utcMs !== peakSecond(flight))
        env = environmentAtPeak(flight, site, conditions, shower)
      yield assessFlight(flight, observer, env, blocked)
    }
  }
}
