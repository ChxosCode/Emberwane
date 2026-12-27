import { observingConditions } from '../simulation/visibility/environment'
import { observeAt } from '../astronomy/observation'
import { enuToHorizontal, type Horizontal } from '../astronomy/frames'
import { resolveTime, type Scenario, type ScenarioOpening, type ScenarioTime } from '../scenarios'
import { resolveOpeningTime } from '../scenarios/time'
import { auroraScience } from '../simulation/aurora/config'
import { resolveClouds } from '../simulation/clouds/config'
import { flightObserver, visibleSources } from '../simulation/flights/observer'
import { showerRegistry } from '../simulation/showers'
import { environment, type ObservingConditions } from '../simulation/visibility/environment'
import { assessSolution, environmentAtPeak } from '../simulation/visibility/sightings'
import type { AuthoredSky, AppliedMeteor } from './authoredSky'
import { skyProjection } from './celestialGeometry'
import { flightDirection, watchFraming } from './inspectionView'
import { obstructionFor, type Terrain } from './terrain'
import { locateAurora } from './useAurora'
import { defaultLeadSeconds } from './openingSession'
import { minFov, maxFov, type View } from './view'

export const shapes = {
  current: 'Current',
  desktop: 'Desktop',
  portrait: 'Portrait',
  landscape: 'Landscape',
}
export type Shape = keyof typeof shapes
export function frameAspect(shape: Shape, current: number) {
  return shape === 'current'
    ? current
    : shape === 'desktop'
      ? 16 / 9
      : shape === 'portrait'
        ? 390 / 844
        : 844 / 390
}

export function timeRule(at: number, epoch: number, kind: ScenarioTime['kind']): ScenarioTime {
  return kind === 'absolute' ? { kind, utcMs: at } : { kind, offsetMs: at - epoch }
}

export function openingForm(opening: ScenarioOpening, epoch: number) {
  const at = resolveTime(epoch, opening.time)
  const iso = new Date(Math.floor(at)).toISOString()
  return {
    kind: opening.time.kind,
    date: iso.split('T')[0]!,
    clock: iso.split('T')[1]!.slice(0, -1),
    seconds: String((opening.time.kind === 'relative' ? opening.time.offsetMs : at - epoch) / 1000),
    azimuth: String(opening.view.azimuth),
    altitude: String(opening.view.altitude),
    fov: String(opening.view.fov),
    rate: opening.rate,
    autoplay: opening.autoplay,
  }
}
export type OpeningForm = ReturnType<typeof openingForm>

function numeric(text: string) {
  return /^[+-]?(?:\d+(?:\.\d*)?|\.\d+)(?:[Ee][+-]?\d+)?$/.test(text.trim()) ? Number(text) : NaN
}

// Formatted UTC text is millisecond precision. Editing a different field
// must retain sub-millisecond openings and the exact original rule.
export function readOpening(input: OpeningForm, original: ScenarioOpening, epoch: number) {
  const base = openingForm(original, epoch)
  const errors: Partial<Record<keyof OpeningForm, string>> = {}
  const at = resolveTime(epoch, original.time)
  let time = original.time
  if (input.kind === 'relative') {
    if (input.seconds !== base.seconds)
      time = { kind: 'relative', offsetMs: numeric(input.seconds) * 1000 }
    else if (time.kind !== input.kind) time = timeRule(at, epoch, input.kind)
  } else if (input.date !== base.date || input.clock !== base.clock) {
    const date = input.date.trim()
    const day = Date.parse(date + 'T00:00:00.000Z')
    if (
      !/^\d{4}-\d\d-\d\d$/.test(date) ||
      !Number.isFinite(day) ||
      new Date(day).toISOString().split('T')[0] !== date
    )
      errors.date = 'Enter a valid UTC date.'
    const clock = input.clock.trim()
    if (!/^([01]\d|2[0-3]):[0-5]\d(?::[0-5]\d(?:\.\d{1,3})?)?$/.test(clock))
      errors.clock = 'Use HH:MM:SS.sss in UTC.'
    time = { kind: 'absolute', utcMs: Date.parse(date + 'T' + clock + 'Z') }
  } else if (time.kind !== input.kind) time = timeRule(at, epoch, input.kind)
  if (!errors.date && !errors.clock) {
    try {
      resolveOpeningTime(epoch, time)
    } catch {
      errors[input.kind === 'absolute' ? 'date' : 'seconds'] =
        'Choose a time inside the supported UTC range.'
    }
  }
  function angle(key: 'azimuth' | 'altitude' | 'fov', min: number, max: number) {
    const value = numeric(input[key])
    if (!(value >= min && value <= max)) errors[key] = 'Enter ' + min + '° to ' + max + '°.'
    return value
  }
  const view = {
    azimuth: angle('azimuth', 0, 360) % 360,
    altitude: angle('altitude', 0, 90),
    fov: angle('fov', minFov, maxFov),
  }
  const opening: ScenarioOpening = { time, view, rate: input.rate, autoplay: input.autoplay }
  return { errors, opening: Object.keys(errors).length ? null : opening }
}

function conditions(s: Scenario): ObservingConditions {
  const aurora = s.aurora && auroraScience(s.aurora)
  return observingConditions(
    s.sky,
    aurora,
    resolveClouds(s.clouds, s.sky.epochUtcMs, s.sky.site.elevationM),
  )
}

export function openingAurora(s: Scenario, utcMs: number, terrain: Terrain) {
  if (!s.aurora?.enabled) return null
  const { sky } = s
  const shower = showerRegistry.get(sky.shower.id, sky.shower.version)
  const skyAt = observeAt(sky, Math.floor((utcMs - sky.epochUtcMs) / 1000), shower)
  return locateAurora(environment(skyAt, conditions(s)), utcMs, obstructionFor(terrain))
}

// Evaluate once per sky/site, independently of clock, framing and screen size.
// The opening assessment describes the luminous path, never the reference
// observer's draw. Include received peak and individual branch extrema.
export function compositionEvents(s: Scenario, authored: AuthoredSky, terrain: Terrain) {
  const observer = flightObserver(s.sky.site)
  const blocked = obstructionFor(terrain)
  const sky = conditions(s)
  return authored.events.map((event) => {
    const { solution, entry } = event
    const env = environmentAtPeak(solution, s.sky.site, sky, event.shower)
    const estimate = assessSolution(solution, observer, env, blocked)
    const hidden = !solution.light.peak
      ? 'No emitted light'
      : estimate.cloudObscured
        ? 'Hidden by clouds'
        : Number.isFinite(estimate.receivedMag)
          ? ''
          : Number.isFinite(assessSolution(solution, observer, env).receivedMag)
            ? 'Hidden by terrain'
            : 'Below the horizon'
    const points: Horizontal[] = []
    // The peak can be off camera even if another part of the path is in frame.
    // Keep all visible heads at that instant, independent of the preview view.
    const peakDirections: Horizontal[] = []
    let obstructed = false
    const intervals = solution.light.intervals
    const start = intervals.length ? entry.utcMs + intervals[0]!.startS * 1000 : solution.onsetMs
    const end = intervals.length ? entry.utcMs + intervals.at(-1)!.endS * 1000 : solution.endMs
    if (!hidden) {
      if (solution.system) {
        const sources = visibleSources(
          observer,
          solution.system,
          estimate.receivedMs,
          sky.extinction,
          blocked,
          env.clouds?.optics.beam,
        )
        for (const source of sources) peakDirections.push(source.dir)
      }
      const times = new Set([estimate.receivedMs, solution.peakMs])
      for (const i of intervals)
        for (let n = 0; n <= 48; n++)
          times.add(entry.utcMs + 1000 * (i.startS + ((i.endS - i.startS) * n) / 48))
      for (const time of times) {
        const point = flightDirection(solution, observer, time, blocked)
        if (point) {
          points.push(point)
          if (!solution.system && time === estimate.receivedMs) peakDirections.push(point)
        } else if (time > start && time < end) obstructed = true
      }
      for (const branch of solution.system?.branches ?? []) {
        const peak = branch.sampleMotion(branch.peakMs)
        if (!peak?.intensity) continue
        const { enu, occluded } = observer.direction(peak.position)
        const dir = enuToHorizontal(enu)
        if (!occluded && !blocked(dir)) points.push(dir)
      }
    }
    const faint = estimate.probability < 0.1
    let difficult = ''
    if (faint && !hidden) {
      difficult =
        sky.sunlight && env.sky.sun.altitudeDeg > 0
          ? 'Difficult in daylight'
          : 'Low contrast under these conditions'
      if (sky.aurora && sky.limit === null) {
        const clear = environmentAtPeak(
          solution,
          s.sky.site,
          observingConditions(s.sky, null, sky.weather),
          event.shower,
        )
        if (
          assessSolution(solution, observer, clear, blocked).probability >
          estimate.probability + 0.001
        )
          difficult = 'The aurora reduces contrast along this path'
      }
    }
    return {
      event,
      start,
      end,
      points,
      peakDirections,
      hidden,
      obstructed,
      difficult,
      estimate,
      frame: (aspect: number, fov: number) =>
        hidden
          ? null
          : watchFraming(solution, observer, aspect, fov, blocked, estimate.receivedMs).fit,
    }
  })
}

export type EventStudy = ReturnType<typeof compositionEvents>[number]
export function frameTime(study: EventStudy, epoch: number, seconds: number) {
  if (!Number.isFinite(seconds) || seconds < 0) return null
  const time = timeRule(study.start - seconds * 1000, epoch, study.event.definition.time.kind)
  try {
    resolveOpeningTime(epoch, time)
    return time
  } catch {
    return null
  }
}

export function frameEvent(
  study: EventStudy,
  opening: ScenarioOpening,
  epoch: number,
  aspect: number,
  seconds = defaultLeadSeconds,
) {
  const time = frameTime(study, epoch, seconds)
  if (!time) return null
  const view = study.frame(aspect, opening.view.fov)
  if (!view) return null
  return { ...opening, view, time, rate: 1 }
}

export function inView(view: Readonly<View>, point: Horizontal, aspect: number) {
  const p = skyProjection(view, point, aspect)
  return !!p && Math.max(Math.abs(p.x), Math.abs(p.y)) <= 1
}
export function framing(study: EventStudy, view: Readonly<View>, aspect: number) {
  if (study.hidden) return study.hidden
  const hits = study.points.filter((p) => inView(view, p, aspect)).length
  return !hits ? 'Outside frame' : hits < study.points.length ? 'Partly in frame' : 'In frame'
}

export function eventLabel(event: AppliedMeteor) {
  return event.definition.name || event.shower.singular
}
export function fromOpening(diff: number) {
  return (diff > 0 ? '+' : '') + (diff / 1000).toFixed(3) + ' s'
}

export function summarizeEvents(
  studies: EventStudy[],
  at: number,
  view: Readonly<View>,
  aspect: number,
) {
  return studies.map((study, i) => {
    const { event, start, end, hidden, difficult, obstructed } = study
    const timing = end < at ? 'Before opening' : start < at ? 'Already in progress' : ''
    const overlap = studies.some(
      (other) =>
        other !== study &&
        other.start < end &&
        start < other.end &&
        !!other.event.solution.light.peak,
    )
    const notes = [
      timing,
      obstructed && 'Partly obscured',
      difficult,
      overlap && !!event.solution.light.peak && 'Overlaps another meteor',
    ].filter((note): note is string => !!note)
    const offset = event.entry.utcMs - at
    const label = eventLabel(event)
    const status = framing(study, view, aspect)
    const description = [
      label,
      'Event ' + (i + 1),
      'Entry ' + fromOpening(offset),
      status,
      ...notes,
    ].join(' · ')
    return { study, event, hidden, label, status, offset, description, notes }
  })
}
