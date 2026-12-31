import { enuToHorizontal, horizontalToEnu } from '../astronomy/frames'
import { placeForSite } from '../exploration/places'
import { civil, displayDate } from '../exploration/civil'
import { resolveTime, type Scenario, type ScenarioOpening } from '../scenarios'
import { resolveOpeningTime } from '../scenarios/time'
import { intensityAt, positionAt } from '../simulation/flights/model'
import type { SkyFlight } from '../simulation/flights/exposure'
import { flightObserver, visibleSources } from '../simulation/flights/observer'
import { fitDirections, type LastSighting } from './inspectionView'
import { defaultLeadSeconds } from './openingSession'
import { obstructionFor, type Terrain } from './terrain'
import { wideFov } from './view'
import type { Vec3 } from '../astronomy/vector'

export function localMoment(utc: number, zone = 'UTC') {
  const t = civil(utc, zone)
  const fraction = Math.floor(utc) % 1000
  return {
    day: displayDate(t.date),
    short: t.clock.slice(0, 5),
    time:
      t.clock +
      (fraction ? '.' + String((fraction + 1000) % 1000).padStart(3, '0') : '') +
      ' ' +
      t.short,
  }
}
export function observationPlace(sky: Scenario['sky']) {
  return sky.exploration ?? placeForSite(sky.site)
}
export function playbackLabel(playing?: boolean, rate?: number) {
  if (rate === undefined) return playing ? 'Plays on open' : 'Opens paused'
  return playing ? 'Plays at ' + rate + '×' : 'Opens paused · ' + rate + '× on play'
}
export function openingMoment(s: Scenario) {
  return localMoment(resolveTime(s.sky.epochUtcMs, s.opening.time), observationPlace(s.sky).zone)
}
function sampled(flight: LastSighting['flight']): flight is SkyFlight {
  return 'onsetMs' in flight && 'peakMs' in flight
}

/** The sky and its absolute clock stay put. Only the portable opening changes.
 * Sample the witnessed solution, including numerical populations and branches. */
export function crossingOpening(
  s: Scenario,
  hit: LastSighting | null,
  terrain: Terrain | null,
  aspect: number,
  replay?: SkyFlight | null,
) {
  const candidate = replay ?? hit?.flight
  if (!s.presentation.flights || !candidate || !sampled(candidate) || !terrain) return null
  const flight: SkyFlight = candidate
  const held = resolveTime(s.sky.epochUtcMs, s.opening.time)
  if (!replay && (!hit || held < hit.instant || held > flight.endMs + 30000)) return null
  const intervals = 'light' in flight ? flight.light.intervals : []
  const first = intervals.length ? flight.entry.utcMs + intervals[0]!.startS * 1000 : flight.onsetMs
  const end = intervals.length ? flight.entry.utcMs + intervals.at(-1)!.endS * 1000 : flight.endMs
  const start = first - defaultLeadSeconds * 1000
  try {
    resolveOpeningTime(s.sky.epochUtcMs, { kind: 'absolute', utcMs: start })
  } catch {
    return null
  }
  const blocked = obstructionFor(terrain)
  const observer = flightObserver(s.sky.site)
  const rays: Vec3[] = []
  function sample(at: number) {
    const point =
      'sampleMotion' in flight
        ? flight.sampleMotion(at)
        : { position: positionAt(flight, at), intensity: intensityAt(flight, at) }
    if (point) {
      const { enu, occluded } = observer.direction(point.position)
      const direction = enuToHorizontal(enu)
      if (!occluded && !blocked(direction)) rays.push(horizontalToEnu(direction))
    }
    if (!point && 'system' in flight && flight.system) {
      const parts = visibleSources(observer, flight.system, at, 0, blocked)
      if (parts.length) rays.push(horizontalToEnu(parts[0]!.dir))
    }
    return { at, light: point?.intensity ?? 0 }
  }
  if (!(first < end)) return null
  const light = Array.from({ length: 65 }, (_, i) => sample(first + ((end - first) * i) / 64))
  light.push(sample(flight.peakMs))
  if (!replay && hit) sample(hit.instant)
  const view = fitDirections(rays, aspect, Math.min(wideFov, s.opening.view.fov))
  if (!view) return null
  const peak = Math.max(...light.map((v) => v.light))
  const curve = light
    .sort((a, b) => a.at - b.at)
    .map(({ at, light }) => ({ x: (at - start) / (end - start), y: peak ? light / peak : 0 }))
  const opening: ScenarioOpening = {
    time: { kind: 'absolute', utcMs: start },
    rate: 1,
    autoplay: false,
    view,
  }
  return { opening, curve, first, end, peak: flight.peakMs }
}
