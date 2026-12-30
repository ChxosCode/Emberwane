import { randomStream } from '../simulation/arrivals/sampling'
import type { ObserverSite } from '../astronomy/earth'
import { hour } from './calendar'
import type { Candidate, DiscoveryRequest, Opportunity } from './types'

const bonus: Record<Candidate['family'], number> = {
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
export function selectOpportunities(pool: readonly Opportunity[], req: DiscoveryRequest) {
  const cap = req.limit ?? (req.horizon === 'night' ? 5 : 8)
  const remaining = pool.slice()
  const chosen: Opportunity[] = []
  // Keep a viable group of three over a nearly equivalent pair, but
  // don't let a barely visible extra planet win over a much clearer pair.
  function rank(x: Opportunity) {
    let value = interest(x)
    if (x.family === 'planets' && x.targets.length === 3) value += 0.09
    const minutes = (x.endUtcMs - x.utcMs) / 60000
    if (x.kind !== 'moment') value += 0.09 * Math.min(1, minutes / 35)
    if (req.horizon === 'night' && x.endUtcMs < req.utcMs) value -= 0.08
    if (req.horizon === 'world' && sameSite(x.site, req.site)) value -= 0.2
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
    .sort((a, b) => rank(b) - rank(a) || a.utcMs - b.utcMs || order(a, b))[0]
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
  if (cap > 1 && natural && natural.visibility !== 'clear' && !chosen.includes(natural)) {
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
  },
): Opportunity | null {
  const history = options.recent ?? []
  const eligible = items.filter(
    (x) => x.visibility !== 'blocked' && (!options.site || sameSite(options.site, x.site)),
  )
  if (!eligible.length) return null
  const unique = [...new Map(eligible.map((x) => [x.id, x])).values()]
  const fresh = unique.filter((x) => !history.includes(x.id))
  const pool = fresh.length ? fresh : unique.filter((x) => x.id !== history.at(-1))
  if (!pool.length) return unique[0]!
  const last = items.find((x) => x.id === history.at(-1))
  const newFamily = pool.filter((x) => x.family !== last?.family)
  const choices = newFamily.length ? newFamily : pool
  const draw = randomStream('opportunity', options.seed, ...history.slice(-20))
  return choices[Math.floor(draw() * choices.length)]!
}
