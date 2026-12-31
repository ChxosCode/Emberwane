import { randomStream } from '../simulation/arrivals/sampling'
import type { ObserverSite } from '../astronomy/earth'
import { hour } from './calendar'
import type { Candidate, DiscoveryRequest, Opportunity } from './types'

const bonus: Record<Candidate['family'], number> = {
  'lunar-eclipse': 0.12,
  'moon-planet': 0.2,
  planets: 0.18,
  geography: 0.25,
  comets: 0.22,
  meteors: 0.17,
  'milky-way': 0.13,
  stars: 0.01,
  dark: 0,
  twilight: 0,
  moonlight: 0.02,
}
export function interest(c: Candidate) {
  return c.quality + bonus[c.family]
}

function sameSite(a: ObserverSite, b: ObserverSite) {
  return (
    a.latitudeDeg === b.latitudeDeg &&
    a.longitudeDeg === b.longitudeDeg &&
    a.elevationM === b.elevationM
  )
}
function sameSubject(a: Opportunity, b: Opportunity) {
  return a.family === b.family && a.key === b.key
}
function overlap(a: Opportunity, b: Opportunity) {
  return Math.min(a.endUtcMs, b.endUtcMs) >= Math.max(a.startUtcMs, b.startUtcMs)
}
const order = (a: Opportunity, b: Opportunity) => (a.id < b.id ? -1 : a.id > b.id ? 1 : 0)
const status = { clear: 0, limited: 1, blocked: 2 }

// Rank the whole observing night consistently on either side of midnight.
// The clock determines which night to search, not whether the visit rewinds.
export function openingScore(x: Opportunity, req: DiscoveryRequest) {
  let value = interest(x)
  // Keep a viable trio over a nearly equivalent pair.
  if (x.family === 'planets' && x.targets.length === 3) value += 0.09
  const minutes = (x.endUtcMs - x.utcMs) / 60000
  if (x.kind !== 'moment') value += 0.09 * Math.min(1, minutes / 35)
  if (req.horizon === 'world' && sameSite(x.site, req.site)) value -= 0.2
  return value
}

export function selectOpportunities(pool: readonly Opportunity[], req: DiscoveryRequest) {
  // Long itineraries can admit a rare eclipse without squeezing out a
  // conventional stop. Preserve the short night and explicit size limits.
  const additional = !req.family && pool.some((x) => x.eclipse) ? 1 : 0
  const cap = req.limit ?? (req.horizon === 'night' ? 5 : 8 + additional)
  const remaining = pool.slice()
  const chosen: Opportunity[] = []
  function rank(x: Opportunity) {
    let value = openingScore(x, req)
    // Only break close contests for the lead. Never displace a clear
    // subject with a compromised one, or dilute a standout encounter.
    if (!chosen.length && req.recentSubjects) {
      const history = req.recentSubjects
      const seen = history.lastIndexOf(x.key)
      if (seen >= 0) {
        // When someone has already visited this subject on several
        // nights, let its visual quality stand without the rarity bonus.
        const repeats = history.filter((key) => key === x.key).length - 1
        const familiarity = 0.12 + bonus[x.family] * Math.min(1, repeats / 2)
        value -= familiarity * 0.65 ** (history.length - seen - 1)
      }
    }
    for (const y of chosen) {
      if (y.family === x.family) value -= 0.29
      if (sameSubject(x, y)) value -= 0.2
      if (sameSite(x.site, y.site)) {
        if (req.horizon === 'world') value -= 0.3
        if (Math.abs(x.utcMs - y.utcMs) < hour * 0.75) value -= 0.22
      }
    }
    return value
  }
  // Keep the original recommendation available for comparison even if
  // a different direction now offers a clearer view.
  const natural = remaining
    .slice()
    .sort(
      (a, b) =>
        openingScore(b.original ?? b, req) - openingScore(a.original ?? a, req) ||
        a.utcMs - b.utcMs ||
        order(a, b),
    )[0]
  while (remaining.length && chosen.length < cap) {
    const best = remaining
      .map((item) => ({ item, score: rank(item) }))
      .sort(
        (a, b) =>
          status[a.item.visibility] - status[b.item.visibility] ||
          b.score - a.score ||
          a.item.utcMs - b.item.utcMs ||
          order(a.item, b.item),
      )[0]!.item
    chosen.push(best)
    for (let i = remaining.length - 1; i >= 0; i--) {
      const x = remaining[i]!
      if (!sameSite(x.site, best.site)) continue
      const repeat =
        sameSubject(best, x) && (!req.family || Math.abs(x.utcMs - best.utcMs) < 36 * hour)
      const duplicatePair =
        x.family === best.family &&
        ['moon-planet', 'planets'].includes(x.family) &&
        overlap(x, best) &&
        x.targets.some((p) => best.targets.some((t) => p.name === t.name && p.name !== 'Moon'))
      if (repeat || duplicatePair || x.id === best.id) remaining.splice(i, 1)
    }
  }
  if (
    cap > 1 &&
    natural &&
    natural.visibility !== 'clear' &&
    !chosen.some((x) => x.id === natural.id)
  ) {
    if (chosen.length === cap) chosen.pop()
    chosen.push(natural)
  }
  return chosen
}

/** The caller owns the session history. Never shuffle raw sites or
 * invent extra events. An empty eligible pool has no surprise. */
export function surprise(
  items: readonly Opportunity[],
  options: {
    seed: number
    recent?: readonly string[]
    site?: ObserverSite
    /** Give the starting site and travel equal chances when both qualify. */
    balanceAt?: ObserverSite
    previousFamily?: Candidate['family']
  },
): Opportunity | null {
  const history = options.recent ?? []
  const eligible = items.filter(
    (x) => x.visibility !== 'blocked' && (!options.site || sameSite(options.site, x.site)),
  )
  if (!eligible.length) return null
  const encounters = new Map<string, Opportunity>()
  for (const item of eligible) {
    const prior = encounters.get(item.id)
    if (!prior || status[item.visibility] < status[prior.visibility]) encounters.set(item.id, item)
  }
  const unique = [...encounters.values()]
  const fresh = unique.filter((x) => !history.includes(x.id))
  const pool = fresh.length ? fresh : unique.filter((x) => x.id !== history.at(-1))
  if (!pool.length) return unique[0]!
  const clear = pool.filter((x) => x.visibility === 'clear')
  const visible = clear.length ? clear : pool
  const last = options.previousFamily ?? items.find((x) => x.id === history.at(-1))?.family
  const newFamily = visible.filter((x) => x.family !== last)
  let choices = newFamily.length ? newFamily : visible
  const draw = randomStream('opportunity', options.seed, ...history.slice(-20))
  const home = options.balanceAt
  if (home) {
    const local = choices.filter((o) => sameSite(o.site, home))
    const away = choices.filter((o) => !sameSite(o.site, home))
    if (local.length && away.length) choices = draw() < 0.5 ? local : away
  }
  // Reward legible, visually distinctive scenes without excluding quiet skies.
  const weights = choices.map((o) => 0.25 + interest(o) + (o.playback ? 0.12 : 0))
  let ticket = draw() * weights.reduce((sum, x) => sum + x, 0)
  return choices.find((_, i) => (ticket -= weights[i]!) < 0) ?? choices.at(-1)!
}
