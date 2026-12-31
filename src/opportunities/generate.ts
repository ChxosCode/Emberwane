import { inRange, civil, validZone } from '../exploration/civil'
import { placeForSite } from '../exploration/places'
import { MS_PER_DAY, firstUtcMs, afterLastUtcMs } from '../astronomy/time'
import { landscapes } from '../landscapes/registry'
import { validCometSite } from '../observer/cometSuggestion'
import { searchSpan, nightOn, observingNight, minute, type Span } from './calendar'
import { trackTargets } from './track'
import { candidatesForClearing, clearerOpening } from './clearer'
import { frameOpportunity } from './framing'
import { comaContrast, cometOpenings } from './comets'
import { sampleAt } from './sample'
import { searchWindows, type Opening } from './search'
import { lingeringTwilight, polarOpenings, withMotion } from './transitions'
import { selectOpportunities } from './selection'
import { worldSamples } from './sites'
import { lunarOpportunities, queryEclipses } from './lunarDiscovery'
import { assessConditions, obstructed } from './visibility'
import {
  families,
  horizons,
  type Opportunity,
  type DiscoveryRequest,
  type DiscoveryResult,
} from './types'

function checkRequest(req: DiscoveryRequest) {
  const { place, site, utcMs, limit, landscapeId, viewport } = req
  if (
    !place?.name.trim() ||
    !validZone(place.zone) ||
    !site ||
    !validCometSite(site) ||
    !inRange(utcMs)
  )
    throw new RangeError('Choose a supported place and time.')
  if (
    !horizons.includes(req.horizon) ||
    (req.family !== undefined && !families.includes(req.family))
  )
    throw new RangeError('Unknown discovery scope.')
  if (limit !== undefined && (!Number.isInteger(limit) || limit < 1 || limit > 64))
    throw new RangeError('Choose 1 to 64 results.')
  if (landscapeId && !Object.hasOwn(landscapes, landscapeId))
    throw new RangeError('Unknown landscape.')
  if (
    viewport &&
    !(
      Number.isFinite(viewport.width) &&
      viewport.width > 0 &&
      Number.isFinite(viewport.height) &&
      viewport.height > 0
    )
  )
    throw new RangeError('Invalid preview dimensions.')
}

function compose(
  req: DiscoveryRequest,
  origin: Opportunity['origin'],
  opening: Opening & Partial<Pick<Opportunity, 'playback'>>,
  brief = false,
): Opportunity | null {
  const { utcMs, startUtcMs, endUtcMs, playback } = opening
  const candidate = playback
    ? {
        ...opening.candidate,
        framingTargets: trackTargets(opening.candidate, req.site, utcMs, playback.endUtcMs),
      }
    : opening.candidate
  const { site, place } = req
  const view = frameOpportunity(candidate, req.viewport)
  if (!view) return null
  const sample = sampleAt(site, utcMs, req.conditions)
  const report = assessConditions(candidate, sample, req)
  if (playback && candidate.framingTargets && (req.conditions?.weather || req.terrain)) {
    const { framingTargets } = candidate
    const dim = framingTargets.some((point, i) => {
      const at = utcMs + ((playback.endUtcMs - utcMs) * (i + 1)) / framingTargets.length
      const sky = sampleAt(site, at, req.conditions)
      return obstructed(point, sky, req)
    })
    if (dim) {
      report.warnings.push('Terrain or clouds may obscure part of the transition.')
      if (report.visibility === 'clear') report.visibility = 'limited'
    }
  }
  if (candidate.family === 'comets') {
    const natural = comaContrast(candidate, sample)
    if (natural === 'obscured' || natural === 'difficult') return null
    const shown = comaContrast(candidate, sample, req)
    if (shown === 'obscured') {
      report.visibility = 'blocked'
      report.warnings.push('The coma is obscured at this site.')
    } else if (shown === 'difficult' && report.visibility === 'clear') {
      report.visibility = 'limited'
      report.warnings.push('The coma has very low contrast.')
    }
  }
  if (brief)
    report.warnings.push('Brief viewing window. The contrast may change within ten minutes.')
  if (playback && req.conditions?.sunlight === false && candidate.family === 'milky-way') {
    report.warnings.push('Turn on sunlight to see the sky brighten at dawn.')
    if (report.visibility === 'clear') report.visibility = 'limited'
  }
  if (Math.abs(site.latitudeDeg) > 89)
    report.warnings.push('Bearings very near the pole are approximate.')
  const id = [
    candidate.family,
    candidate.key,
    site.latitudeDeg,
    site.longitudeDeg,
    site.elevationM,
    observingNight(utcMs, place.zone).date,
  ].join('/')
  const kind = playback
    ? 'transition'
    : candidate.family === 'moon-planet' ||
        candidate.family === 'planets' ||
        endUtcMs === startUtcMs
      ? 'moment'
      : 'window'
  return {
    ...candidate,
    ...report,
    id,
    site,
    place,
    utcMs,
    startUtcMs,
    endUtcMs,
    origin,
    kind,
    view,
    landscapeId: req.landscapeId ?? 'open-sky',
    ...(playback ? { playback } : {}),
  }
}

function collect(
  req: DiscoveryRequest,
  span: Span,
  origin: 'local' | 'world',
  step: number,
  perKey: number,
) {
  const { site, family } = req
  const windows = searchWindows(site, span, step * minute, family, perKey, req.conditions)
  const results: Opportunity[] = []
  for (const window of windows) {
    const shot = withMotion(site, window, span, req.conditions)
    // A path may not fit a narrow viewport even at the widest zoom.
    // Preserve a genuine still window when acceleration is impractical.
    const item = compose(req, origin, shot) ?? (shot.playback ? compose(req, origin, window) : null)
    if (item) results.push(item)
  }
  if (!family || family === 'geography') {
    for (const shot of polarOpenings(site, span)) {
      const item = compose(req, origin, shot)
      if (item) results.push(item)
    }
  }
  if (
    (!family || family === 'twilight') &&
    !windows.some((w) => w.candidate.family === 'twilight')
  ) {
    const shot = lingeringTwilight(site, span)
    const item = shot && compose(req, origin, shot)
    if (item) results.push(item)
  }
  return results
}

// Dates are search seeds for the existing model, not hard-coded times
// or claims of observed contacts. Every site must pass local checks.
const highlights = [
  ['1969-06-13', 'planets'],
  ['2020-12-21', 'planets'],
  ['2026-05-19', 'moon-planet'],
  ['2026-06-10', 'planets'],
  ['2026-10-06', 'moon-planet'],
  ['2060-03-21', 'planets'],
  ['2099-01-12', 'planets'],
] as const
function dated(req: DiscoveryRequest) {
  const output: Opportunity[] = []
  for (const [date, family] of highlights) {
    if (req.family && req.family !== family) continue
    const t = Date.parse(date + 'T00:00Z')
    output.push(
      ...collect(
        { ...req, family },
        { startUtcMs: t - MS_PER_DAY, endUtcMs: t + MS_PER_DAY },
        'local',
        10,
        1,
      ),
    )
  }
  return output
}

function worldwide(req: DiscoveryRequest) {
  const year = Math.max(
    1900,
    Math.min(2100, Number(civil(req.utcMs, req.place.zone).date.slice(0, 4))),
  )
  const result: Opportunity[] = []
  for (const { site, place, month, day, subject } of worldSamples) {
    const family = req.family ?? subject
    if (family === 'comets') continue
    const t = Date.UTC(year, month - 1, day, 12)
    const days = family === 'milky-way' || family === 'moonlight' || family === 'dark' ? 14 : 3
    // A family filter can widen a December sample beyond New Year.
    const span = {
      startUtcMs: Math.max(nightOn(year + '-01-01', place.zone).startUtcMs, t - days * MS_PER_DAY),
      endUtcMs: Math.min(nightOn(year + '-12-31', place.zone).startUtcMs, t + days * MS_PER_DAY),
    }
    const query: DiscoveryRequest = {
      site,
      place,
      utcMs: t,
      horizon: 'world',
      family,
      ...(req.viewport ? { viewport: req.viewport } : {}),
    }
    const choices = collect(query, span, 'world', 30, 1)
    // Prefer a southern landmark where it can be seen.
    const cross = choices.find((o) => o.key === 'southern-cross')
    const top = cross ?? selectOpportunities(choices, query)[0]
    if (top) result.push(top)
  }
  return result
}

function apparitions(req: DiscoveryRequest) {
  if (req.family && req.family !== 'comets') return []
  const world = req.horizon === 'world'
  return cometOpenings(world ? undefined : req.site, world ? undefined : req.conditions).flatMap(
    ({ site, candidate, utcMs, brief }) => {
      const destination: DiscoveryRequest = world
        ? {
            horizon: 'world',
            site,
            place: placeForSite(site),
            utcMs,
            ...(req.viewport ? { viewport: req.viewport } : {}),
          }
        : req
      const opening = { candidate, utcMs, startUtcMs: utcMs, endUtcMs: utcMs }
      const item = compose(destination, world ? 'historical' : 'local', opening, brief)
      return item ? [item] : []
    },
  )
}

/** Pure synchronous entry point for the disposable search worker. */
export function generateOpportunities(req: DiscoveryRequest): DiscoveryResult {
  checkRequest(req)
  const horizon = req.horizon
  if (req.eclipse)
    return {
      startUtcMs: firstUtcMs,
      endUtcMs: afterLastUtcMs,
      horizon,
      items: queryEclipses(req, req.eclipse),
    }
  const span = searchSpan(req.utcMs, req.place.zone, horizon)
  const eclipses = lunarOpportunities(req, span)
  if (req.family === 'lunar-eclipse')
    return { ...span, horizon, items: selectOpportunities(eclipses, req) }
  const pool =
    horizon === 'world'
      ? [...worldwide(req), ...apparitions(req)]
      : horizon === 'highlights'
        ? [...dated(req), ...apparitions(req)]
        : collect(
            req,
            span,
            'local',
            horizon === 'night' ? 5 : horizon === 'year' ? 30 : 15,
            req.family ? Math.min(12, req.limit ?? 8) : 2,
          )
  for (const original of candidatesForClearing(pool, req)) {
    const opening = clearerOpening(original, req)
    const item = opening && compose(req, 'local', opening)
    if (item?.visibility === 'clear' && item.id === original.id)
      pool[pool.indexOf(original)] = { ...item, original }
  }
  return { ...span, horizon, items: selectOpportunities([...pool, ...eclipses], req) }
}
