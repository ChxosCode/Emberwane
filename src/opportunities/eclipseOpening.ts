import type { ObserverSite } from '../astronomy/earth'
import { lunarAt } from '../astronomy/lunar'
import { secondAfter, typeName, windowEnd, windowStart } from '../astronomy/lunarCatalog'
import { eclipseAt, type EclipseEvent } from '../astronomy/lunarEclipse'
import { localCircumstances } from '../astronomy/lunarVisibility'
import { observeAt } from '../astronomy/observation'
import { landscapes } from '../landscapes/registry'
import { minute, type Span } from './calendar'
import { frameOpportunity } from './framing'
import { sampleAt } from './sample'
import type { DiscoveryRequest, EclipseVisit, Opportunity, Target, Viewport } from './types'
import { assessConditions } from './visibility'

type Source = Omit<DiscoveryRequest, 'horizon'>
const second = (t: number) => Math.round(t / 1000) * 1000
const fraction = (n: number) => Math.max(0, Math.min(n, 1))

function sightline(site: ObserverSite, utcMs: number) {
  const sky = observeAt({ site, epochUtcMs: utcMs }, 0)
  const { altitudeDeg, azimuthDeg, diameterDeg } = lunarAt(sky)
  const target: Target = { name: 'Moon', altitudeDeg, azimuthDeg, radiusDeg: diameterDeg / 2 }
  return { target, sun: sky.sun.altitudeDeg }
}

// The clear-sky score describes visual interest, never a probability.
// A deep partial in a dark sky can outrank totality at a bright horizon.
function interest(event: EclipseEvent, site: ObserverSite, t: number) {
  const { target, sun } = sightline(site, t)
  if (target.altitudeDeg < 0) return 0
  const shadow = eclipseAt(t)
  const depth =
    shadow.phase === 'total'
      ? 0.55
      : shadow.phase === 'partial'
        ? 0.16 + 0.35 * Math.sqrt(shadow.coverage)
        : 0.15 * (1 - shadow.light)
  const night = fraction(-sun / 15)
  const height = fraction(target.altitudeDeg / 28)
  const peak = fraction(1 - Math.abs(event.peak - t) / (90 * minute))
  return depth + 0.18 * night + 0.17 * height + 0.1 * peak
}

/** Focus on the deepest locally accessible phase. Leave room to watch
 * when the global peak is inaccessible or at the horizon. */
function opening(event: EclipseEvent, site: ObserverSite, spans: readonly Span[]) {
  const peak = second(event.peak)
  let best = peak,
    score = -1
  for (const span of spans) {
    for (const [a, b] of [
      [event.u2, event.u3],
      [event.u1, event.u4],
      [event.p1, event.p4],
    ] as const) {
      if (a === null || b === null) continue
      const lo = Math.max(span.startUtcMs, secondAfter(a))
      const hi = Math.min(span.endUtcMs, secondAfter(b))
      if (hi <= lo) continue
      // Use the central third for a clipped phase. Even a sub-minute
      // opportunity gets a real instant, independent of search cadence.
      const pad = Math.min(10 * minute, Math.floor((hi - lo) / 3000) * 1000)
      const preferred = Math.max(lo + pad, Math.min(hi - pad - 1000, peak))
      for (const t of new Set([preferred, lo + pad, hi - pad - 1000])) {
        const quality = interest(event, site, t)
        if (quality > score) {
          score = quality
          best = t
        }
      }
      break
    }
  }
  return { utcMs: best, quality: Math.max(0, score) }
}

function cue(e: EclipseVisit, utcMs: number, below: boolean) {
  const { event } = e
  if (below)
    return e.intervals.length
      ? 'The Moon is below the horizon at this time. Try another stage.'
      : 'The Moon stays below the horizon here. Try another location.'
  if (e.intervals.length > 1)
    return 'The Moon dips below the horizon and rises again during this eclipse.'
  if (e.setUtcMs !== undefined && e.setUtcMs <= event.peak)
    return 'Look low before moonset. The Moon will have set by greatest eclipse.'
  if (e.riseUtcMs !== undefined && e.riseUtcMs >= event.peak)
    return 'Look for the already eclipsed Moon as it rises after greatest eclipse.'
  if (event.kind === 'penumbral')
    return 'Look for subtle shading along one side of the Moon. The outer shadow can be hard to see.'
  if (event.kind === 'partial')
    return event.coverage > 0.9
      ? 'A sliver of sunlight remains at greatest eclipse. Compare the bright edge with the shadow.'
      : 'Watch the curved edge of Earth’s shadow move across part of the Moon.'
  if (e.visibleTotalityMs && e.visibleTotalityMs < 30 * minute)
    return 'Totality is brief. Watch slows down during the passage through the central shadow.'
  if (utcMs < event.p1 || utcMs >= event.p4)
    return 'Compare the full Moon with the copper color at totality.'
  return 'Watch the stars emerge as Earth’s shadow turns the Moon copper.'
}

function compose(
  eclipse: EclipseVisit,
  source: Source,
  origin: Opportunity['origin'],
  utcMs: number,
  quality: number,
): Opportunity {
  const { site, place } = source
  const { event, intervals } = eclipse
  const { target, sun } = sightline(site, utcMs)
  const { altitudeDeg, azimuthDeg } = target
  const fov = 72
  const aim = { azimuthDeg, altitudeDeg: Math.max(0, altitudeDeg - 20) }
  const targets = [target]
  const view = frameOpportunity({ aim, targets, fov }, source.viewport) ?? {
    azimuth: azimuthDeg,
    altitude: aim.altitudeDeg,
    fov,
  }
  const sample = sampleAt(site, utcMs)
  const candidate = {
    family: 'lunar-eclipse' as const,
    key: event.id,
    title: typeName(event),
    quality,
    fov,
    aim,
    targets,
    cue: cue(eclipse, utcMs, altitudeDeg < 0),
    metrics: { moonAltitudeDeg: altitudeDeg, solarAltitudeDeg: sun, coverage: event.coverage },
  }
  const conditions = source.conditions && { ...source.conditions, lunarEclipses: 1 as const }
  // The canonical silhouette maximum can certify a high Moon without
  // loading another site's terrain file. Near the skyline retain the
  // normal unknown-obstruction warning if the mask is unavailable.
  const landscapeId = source.landscapeId ?? 'open-sky'
  const aboveMask =
    altitudeDeg - (target.radiusDeg ?? 0) > landscapes[landscapeId].previewHighestDeg + 0.01
  const report = assessConditions(candidate, sample, {
    ...source,
    landscapeId: aboveMask && !source.terrain ? 'open-sky' : landscapeId,
    horizon: 'night',
    ...(conditions && { conditions }),
  })
  if (altitudeDeg < 0) {
    report.visibility = 'blocked'
    report.warnings = ['The Moon is below the horizon.']
  } else {
    if (event.kind === 'total' && !eclipse.visibleTotalityMs)
      report.warnings.push('Totality is below the horizon at this location.')
    else if (
      event.u1 !== null &&
      event.u4 !== null &&
      !intervals.some((i) => i.startUtcMs < event.u4! && i.endUtcMs > event.u1!)
    )
      report.warnings.push('Only the subtle outer shadow is above the horizon here.')
    if (altitudeDeg < 5) report.warnings.push('The Moon is very low. Check the skyline.')
    if (sun > -7) report.warnings.push('Twilight can make the shadow hard to see.')
    if (Math.abs(site.latitudeDeg) > 89)
      report.warnings.push('Bearings very near the pole are approximate.')
    if (report.warnings.length && report.visibility === 'clear') report.visibility = 'limited'
  }
  const span = intervals.find((s) => s.startUtcMs <= utcMs && utcMs < s.endUtcMs) ?? intervals[0]
  let playback: Opportunity['playback']
  if (span) {
    const early = windowStart(event),
      late = windowEnd(event)
    const startUtcMs =
      span.startUtcMs === secondAfter(event.p1) && sightline(site, early).target.altitudeDeg >= 0
        ? early
        : span.startUtcMs
    const endUtcMs =
      span.endUtcMs === secondAfter(event.p4) && sightline(site, late).target.altitudeDeg >= 0
        ? late
        : span.endUtcMs
    playback = { startUtcMs, endUtcMs, speed: 600 }
  }
  const id = [
    'lunar-eclipse',
    event.id,
    site.latitudeDeg,
    site.longitudeDeg,
    site.elevationM,
    origin === 'local' ? 'local' : 'away',
  ].join('/')
  return {
    ...candidate,
    ...report,
    id,
    eclipse,
    site,
    place,
    origin,
    utcMs,
    view,
    kind: playback ? 'transition' : 'moment',
    landscapeId,
    startUtcMs: span?.startUtcMs ?? utcMs,
    endUtcMs: span?.endUtcMs ?? utcMs,
    ...(playback && { playback }),
  }
}

/** Re-aim a specific visit, preserving the event and site across a day
 * boundary. The original recommendation remains in the held guide. */
export function atEclipseTime(
  item: Opportunity,
  utcMs: number,
  viewport?: Viewport,
  source?: Source,
): Opportunity {
  if (!item.eclipse) return item
  const selected = {
    ...(item.origin === 'local' ? source : {}),
    site: item.site,
    place: item.place,
    utcMs,
    landscapeId: item.landscapeId,
    ...(viewport && { viewport }),
  }
  return compose(item.eclipse, selected, item.origin, utcMs, item.quality)
}

export function eclipseOpening(
  event: EclipseEvent,
  source: Source,
  origin: Opportunity['origin'],
  bounds?: Span,
): Opportunity | null {
  const local = localCircumstances(event, source.site)
  const intervals = bounds
    ? local.intervals
        .map((i) => ({
          startUtcMs: Math.max(i.startUtcMs, secondAfter(bounds.startUtcMs)),
          endUtcMs: Math.min(i.endUtcMs, bounds.endUtcMs),
        }))
        .filter((i) => i.startUtcMs < i.endUtcMs)
    : local.intervals
  if (bounds && !intervals.length) return null
  const { utcMs, quality } = opening(event, source.site, intervals)
  const legacy = origin === 'local' && source.conditions && !source.conditions.lunarEclipses
  const eclipse = {
    event,
    ...local,
    ...(legacy && { legacy: true }),
    ...(intervals.length && { bestUtcMs: utcMs }),
  }
  const original = compose(eclipse, source, origin, utcMs, quality)
  if (
    origin !== 'local' ||
    !intervals.length ||
    (!source.terrain && !source.conditions?.weather) ||
    source.conditions?.moonlight === false ||
    original.visibility === 'clear'
  )
    return original
  // Test a bounded set of less obstructed sightlines within the same
  // local stage. Keep the original event, site and simulated weather.
  const stage = eclipseAt(utcMs).phase
  for (let step = 1; step <= 12; step++)
    for (const sign of [1, -1]) {
      const at = utcMs + sign * step * 5 * minute
      if (
        !intervals.some((i) => at >= i.startUtcMs && at < i.endUtcMs) ||
        eclipseAt(at).phase !== stage
      )
        continue
      const score = interest(event, source.site, at)
      if (score < quality - 0.12) continue
      const choice = compose(eclipse, source, origin, at, score)
      if (choice.visibility === 'clear')
        return { ...choice, eclipse: { ...eclipse, bestUtcMs: at }, original }
    }
  return original
}
