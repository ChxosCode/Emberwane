import { eclipsesInSpan, eventById, eventsInYear, secondAfter } from '../astronomy/lunarCatalog'
import type { EclipseEvent } from '../astronomy/lunarEclipse'
import { afterLastUtcMs, MS_PER_DAY } from '../astronomy/time'
import { civil } from '../exploration/civil'
import type { Destination } from '../exploration/places'
import { searchKey } from '../exploration/searchKey'
import { hour, type Span } from './calendar'
import { eclipseOpening } from './eclipseOpening'
import { observingSites } from './sites'
import type { DiscoveryRequest, EclipseQuery, Opportunity } from './types'

// The dates identify events, never hard-coded local circumstances.
const examples = [
  ['2025-03-14', 'Chicago'],
  ['2018-07-27', 'Johannesburg'],
  ['2015-04-04', 'Honolulu'],
  ['2026-03-03', 'New York'],
  ['2026-08-28', 'Atacama'],
] as const

const sites: readonly Destination[] = [
  ...observingSites,
  {
    place: { name: 'New York', zone: 'America/New_York' },
    region: 'United States',
    site: { latitudeDeg: 40.7128, longitudeDeg: -74.006, elevationM: 10 },
  },
  {
    place: { name: 'Johannesburg', zone: 'Africa/Johannesburg' },
    region: 'South Africa',
    site: { latitudeDeg: -26.2041, longitudeDeg: 28.0473, elevationM: 1753 },
  },
]

function away(
  req: DiscoveryRequest,
  event: EclipseEvent,
  destination: Destination,
  featured = false,
) {
  const { site, place } = destination
  return eclipseOpening(
    event,
    {
      site,
      place,
      utcMs: event.peak,
      landscapeId: featured && place.name === 'Chicago' ? 'open-prairie' : 'open-sky',
      ...(req.viewport && { viewport: req.viewport }),
    },
    featured ? 'historical' : 'world',
  )
}

function featured(req: DiscoveryRequest) {
  return examples.flatMap(([id, name]) => {
    const item = away(
      req,
      eventById(id)!,
      sites.find((s) => s.place.name === name)!,
      true,
    )
    return item ? [item] : []
  })
}

function score(item: Opportunity) {
  const duration = Math.min(1, (item.endUtcMs - item.startUtcMs) / (3 * hour))
  return (
    item.quality +
    0.08 * duration -
    (item.visibility === 'blocked' ? 0.5 : item.visibility === 'limited' ? 0.1 : 0)
  )
}

function rank(a: Opportunity, b: Opportunity) {
  return score(b) - score(a) || a.utcMs - b.utcMs
}

function locations(req: DiscoveryRequest, event: EclipseEvent) {
  const options = sites
    .flatMap((s) => {
      if (
        Math.abs(s.site.latitudeDeg - req.site.latitudeDeg) < 0.01 &&
        Math.abs(s.site.longitudeDeg - req.site.longitudeDeg) < 0.01
      )
        return []
      const item = away(req, event, s)
      return item?.playback ? [item] : []
    })
    .sort(rank)
  const best = options[0]
  if (!best) return []
  const result = [best]
  const edge = options
    .filter(
      (item) =>
        item !== best && item.quality > 0.4 && (item.eclipse?.riseUtcMs || item.eclipse?.setUtcMs),
    )
    .sort((a, b) => a.targets[0]!.altitudeDeg - b.targets[0]!.altitudeDeg)[0]
  if (edge) result.push(edge)
  // Prefer another hemisphere for a different orientation when possible.
  const others = options.filter((item) => !result.includes(item))
  const opposite = others.find(
    (item) =>
      Math.sign(item.site.latitudeDeg) !== Math.sign(best.site.latitudeDeg) && item.quality > 0.45,
  )
  if (opposite) result.push(opposite)
  return [...new Set([...result, ...others])].slice(0, 3)
}

// A rolling five years is a recommendation horizon, never a cut-off for
// the next visible event. Search starts at the instant held by Explore.
function local(req: DiscoveryRequest, kind?: EclipseEvent['kind']) {
  const from = new Date(req.utcMs)
  const until = Math.min(afterLastUtcMs, from.setUTCFullYear(from.getUTCFullYear() + 5))
  const choices: Opportunity[] = []
  for (const event of eclipsesInSpan(req.utcMs, afterLastUtcMs)) {
    if (choices.length && event.p1 >= until) break
    if (kind && event.kind !== kind) continue
    // Search for the named phase still ahead of this observer. An eclipse
    // can continue for hours after totality, or rise as the shading fades.
    // Limit the opening search only. Watch and the clock use the full event.
    const [start, end] =
      kind === 'total'
        ? [event.u2, event.u3]
        : kind === 'partial'
          ? [event.u1, event.u4]
          : [event.p1, event.p4]
    if (start === null || end === null || end <= req.utcMs) continue
    const item = eclipseOpening(event, req, 'local', {
      startUtcMs: Math.max(req.utcMs, start),
      endUtcMs: Math.min(secondAfter(end), afterLastUtcMs),
    })
    if (item) choices.push(item)
  }
  const best = choices
    .filter((item) => item.utcMs < until && item.quality >= 0.45 && item.visibility !== 'blocked')
    .sort(rank)[0]
  const next = choices[0]
  return [...new Set([next, best, ...choices])].flatMap((item) => {
    if (!item?.eclipse) return []
    const eclipse = {
      ...item.eclipse,
      // A geometric opening remains inspectable when the configured sky
      // blocks it, but should not carry the "Next visible here" label.
      ...(next === item && item.visibility !== 'blocked' && { next: true }),
      ...(best === item && { recommended: true }),
    }
    return [{ ...item, eclipse, ...(item.original && { original: { ...item.original, eclipse } }) }]
  })
}

const months = [
  'january',
  'february',
  'march',
  'april',
  'may',
  'june',
  'july',
  'august',
  'september',
  'october',
  'november',
  'december',
]
function dateMatches(date: string, tokens: string[]) {
  const [y, m, d] = date.split('-').map(Number)
  // Match each component at most once. "March 3" must never match
  // every March simply because the month is already number three.
  const numbers: number[] = []
  let named = false
  for (const token of tokens) {
    if (/^\d{4}$/.test(token)) {
      if (Number(token) !== y) return false
    } else if (/^\d{1,2}$/.test(token)) numbers.push(Number(token))
    else if (token.length >= 3 && months[m! - 1]!.startsWith(token) && !named) named = true
    else return false
  }
  if (!numbers.length) return true
  if (named) return numbers.length === 1 && numbers[0] === d
  if (numbers.length === 1) return numbers[0] === m
  if (numbers.length !== 2) return false
  const [a, b] = numbers
  return (m === a && d === b) || (!/^\d{4}$/.test(tokens[0]!) && d === a && m === b)
}

function search(req: DiscoveryRequest, q: EclipseQuery) {
  const words = searchKey(q.query ?? '')
    .replace(/\bbloodmoon\b/g, 'blood moon')
    .split(' ')
    .filter(Boolean)
  const year = q.year ?? Number(words.find((w) => /^\d{4}$/.test(w)))
  if (year && (year < 1900 || year > 2100)) return []
  const kind =
    q.kind ??
    (words.includes('blood')
      ? 'total'
      : (['total', 'partial', 'penumbral'] as const).find((k) => words.includes(k)))
  const tokens = words.filter(
    (w) =>
      ![
        'total',
        'partial',
        'penumbral',
        'lunar',
        'eclips',
        'eclipse',
        'eclipses',
        'moon',
        'blood',
        'next',
        'here',
        'from',
        'visible',
        'in',
        'at',
        'on',
        'utc',
      ].includes(w),
  )
  const visible = year
    ? [...eclipsesInSpan(Date.UTC(year, 0, 1) - MS_PER_DAY, Date.UTC(year + 1, 0, 1) + MS_PER_DAY)]
        .filter((e) => !kind || e.kind === kind)
        .flatMap((event) => {
          const item = eclipseOpening(event, req, 'local')
          return item ? [item] : []
        })
    : local(req, kind)
  // The first page in Find is short. Give someone asking for an eclipse
  // a nearby choice and at least one guided example even in a busy decade.
  const pool =
    words.includes('next') && !year
      ? visible.slice(0, 1)
      : year
        ? [...visible, ...featured(req)]
        : [...visible.slice(0, 2), ...featured(req), ...visible.slice(2)]
  const matches = pool.filter((item) => {
    const event = item.eclipse!.event
    if (kind && event.kind !== kind) return false
    const site = searchKey(item.place.name).split(' ')
    const dates = tokens.filter((word) => !site.includes(word))
    const keys = [event.p1, event.peak, event.p4].flatMap((t) => [
      new Date(t).toISOString().slice(0, 10),
      civil(t, item.place.zone).date,
    ])
    return keys.some((date) => (!year || date.startsWith(String(year))) && dateMatches(date, dates))
  })
  return matches.filter(
    (item, index) =>
      matches.findIndex(
        (other) => other.key === item.key && other.place.name === item.place.name,
      ) === index,
  )
}

export function queryEclipses(req: DiscoveryRequest, q: EclipseQuery): Opportunity[] {
  if (q.kind && !['total', 'partial', 'penumbral'].includes(q.kind))
    throw RangeError('Choose an eclipse type.')
  const year = q.year ?? Number(civil(req.utcMs, req.place.zone).date.slice(0, 4))
  let items: Opportunity[]
  switch (q.mode) {
    case 'year':
      items = eventsInYear(year).flatMap((event) => {
        const item = eclipseOpening(event, req, 'local')
        return item ? [item] : []
      })
      break
    case 'featured':
      items = featured(req)
      break
    case 'locations': {
      const event = q.eventId && eventById(q.eventId)
      items = event ? locations(req, event) : []
      break
    }
    case 'local':
      items = local(req, q.kind)
      break
    case 'search':
      items = search(req, q)
      break
    default:
      throw RangeError('Choose a lunar eclipse collection.')
  }
  return items
    .filter((item) => !q.kind || item.eclipse?.event.kind === q.kind)
    .slice(0, req.limit ?? 64)
}

/** The mixed guide only needs the strongest relevant views. Direct
 * lookup above retains even a hidden or very shallow penumbral event. */
export function lunarOpportunities(req: DiscoveryRequest, span: Span): Opportunity[] {
  if (req.family && req.family !== 'lunar-eclipse') return []
  if (req.horizon === 'world') {
    const year = Math.max(
      1900,
      Math.min(2100, Number(civil(req.utcMs, req.place.zone).date.slice(0, 4))),
    )
    const trips = eventsInYear(year).flatMap((event) => {
      const top = locations(req, event).find((item) =>
        civil(item.utcMs, item.place.zone).date.startsWith(String(year)),
      )
      return top ? [top] : []
    })
    return req.family ? trips : trips.filter((o) => o.quality > 0.45)
  }
  const dates =
    req.horizon === 'highlights'
      ? examples.map(([id]) => eventById(id)!)
      : eclipsesInSpan(span.startUtcMs, span.endUtcMs)
  const local: Opportunity[] = []
  for (const event of dates) {
    const item = eclipseOpening(event, req, 'local', span)
    if (item && (req.family || item.quality >= 0.35 || req.horizon === 'night')) local.push(item)
  }
  return local
}
