import { expect, it } from 'vitest'
import { cometCatalog, covers } from '../astronomy/comets'
import { firstUtcMs, afterLastUtcMs } from '../astronomy/time'
import { civil } from '../exploration/civil'
import { chicago } from '../exploration/places'
import { clearHorizon } from '../landscapes/obstruction'
import { cloudField, defaultClouds } from '../simulation/clouds/config'
import { skyProjection } from '../observer/celestialGeometry'
import { generateOpportunities } from './generate'
import { planetCandidates } from './planets'
import { assessConditions } from './visibility'
import { sampleAt, naturalLight } from './sample'
import { observingSites } from './sites'
import { surprise } from './selection'
import { families, type DiscoveryRequest } from './types'

const home: DiscoveryRequest = {
  site: chicago.site,
  place: chicago.place,
  utcMs: Date.parse('2026-05-19T02:00:00Z'),
  horizon: 'night',
}
function find(settings: Partial<DiscoveryRequest> = {}) {
  return generateOpportunities({ ...home, ...settings }).items
}
it('rediscovers the Chicago alignment and morning transition from a held night, with reproducible openings', () => {
  const result = find()
  expect(result[0]?.key).toBe('Moon-Venus')
  const pair = result[0]!
  expect(pair.metrics?.separationDeg).toBeLessThan(3)
  expect(pair.startUtcMs).toBeLessThan(home.utcMs)
  expect(pair.endUtcMs).toBeGreaterThan(home.utcMs)
  expect(new Set(result.map((x) => x.family)).size).toBeGreaterThanOrEqual(4)
  const band = result.find((o) => o.family === 'milky-way')!
  expect(band.kind).toBe('transition')
  expect(civil(band.utcMs, band.place.zone).date).toBe('2026-05-19')
  expect(band.playback?.speed).toBe(600)
  expect(sampleAt(home.site, band.utcMs).sky.sun.altitudeDeg).toBeLessThan(-18)
  expect(sampleAt(home.site, band.playback!.endUtcMs).sky.sun.altitudeDeg).toBeGreaterThanOrEqual(
    -10,
  )
  expect(find()).toEqual(result)
  expect(find({ utcMs: Date.parse('2026-05-19T08:00Z') })).toEqual(result)
  expect(find({ viewport: { width: 390, height: 844 } }).map((o) => o.id)).toEqual(
    result.map((o) => o.id),
  )
  expect(result.every((o) => o.family !== 'meteors')).toBe(true)
})

it('returns a physically dark interval even when the observer has changed both light switches', () => {
  const normal = find({ family: 'dark' })
  const override = find({
    family: 'dark',
    conditions: { ...naturalLight, sunlight: false, moonlight: false },
  })
  expect(normal.map((x) => x.id)).toEqual(override.map((x) => x.id))
  const dark = normal[0]!
  for (const t of [dark.startUtcMs, dark.utcMs, dark.endUtcMs]) {
    const { sky, moon } = sampleAt(home.site, t)
    expect(sky.sun.altitudeDeg).toBeLessThan(-18)
    expect(moon.altitudeDeg + moon.diameterDeg / 2).toBeLessThan(0)
  }
})

const scattered = {
  ...naturalLight,
  weather: cloudField(
    { ...defaultClouds('scattered'), enabled: true },
    home.utcMs,
    home.site.elevationM,
  ),
}
it('keeps the original opening with its warning when another direction is clear but the layer is off', () => {
  const expected = find()[0]!
  for (const req of [
    { layers: { planets: false } },
    { conditions: { ...scattered, moonlight: false } },
  ]) {
    const skies = find(req)
    expect(skies[0]?.visibility).toBe('clear')
    expect(skies[0]!.id).not.toBe(expected.id)
    const retained = skies.find((x) => x.id === expected.id)!
    expect(retained.visibility).toBe('blocked')
    expect(retained.warnings.length).toBeGreaterThan(0)
    expect(retained.targets).toEqual(expected.targets)
    expect(retained.quality).toBe(expected.quality)
    expect(retained.original).toBeUndefined()
  }
})

it('opens the sustained gap ahead of the original without changing the weather or encounter', () => {
  const natural = find()[0]!
  const req = { ...home, conditions: scattered }
  const results = find(req)
  const lead = results[0]!
  const original = lead.original!
  expect(original.utcMs).toBe(Date.parse('2026-05-19T01:45:00Z'))
  expect(original.warnings.join(' ')).toContain('Venus')
  expect(original.visibility).toBe('blocked')
  expect({ ...original, visibility: 'clear', warnings: [] }).toEqual(natural)
  expect(lead.id).toBe(original.id)
  expect(lead.visibility).toBe('clear')
  expect(lead.warnings).toEqual([])
  expect(lead.startUtcMs).toBe(original.startUtcMs)
  expect(lead.endUtcMs).toBe(original.endUtcMs)
  expect(lead.utcMs).toBe(Date.parse('2026-05-19T02:30:00Z'))
  expect(lead.cue).toContain('2.3° below and left')
  expect(lead.view).not.toEqual(original.view)
  expect(results.filter((o) => o.id === lead.id)).toHaveLength(1)
  const at = (t: number) => {
    const sky = sampleAt(home.site, t)
    const pair = planetCandidates(sky).find((x) => x.key === original.key)!
    if (t === lead.utcMs) expect(pair.targets).toEqual(lead.targets)
    return assessConditions(pair, sky, req).visibility
  }
  // A nearer gap at 21:10 lasts too little time.
  expect(at(Date.parse('2026-05-19T02:10Z'))).toBe('clear')
  expect(at(Date.parse('2026-05-19T02:12Z'))).not.toBe('clear')
  for (let seconds = -120; seconds <= 120; seconds += 10)
    expect(at(lead.utcMs + seconds * 1000)).toBe('clear')
  expect(find({ ...req, family: 'moon-planet', limit: 1 })[0]).toEqual(lead)
})

it('never substitutes a still for a timed replay or a false clearing under solid cover', () => {
  const conditions = {
    ...scattered,
    weather: { ...scattered.weather, low: { ...scattered.weather.low, coverage: 100, depth: 100 } },
  }
  const pair = find({ conditions, family: 'moon-planet' })[0]!
  expect(pair.visibility).toBe('blocked')
  expect(pair.original).toBeUndefined()
  const band = find({ conditions: scattered, family: 'milky-way' })[0]!
  expect(band.visibility).not.toBe('clear')
  expect(band.original).toBeUndefined()
  expect(band.playback).toEqual(find({ family: 'milky-way' })[0]!.playback)
})

it('resolves both calibrated showers, stellar and planetary subjects without inventing extra crossings', () => {
  const year = find({ horizon: 'year', limit: 32 })
  const keys = year.map((o) => o.key)
  expect(keys).toEqual(
    expect.arrayContaining(['GEM', 'PER', 'galactic', 'Venus-Jupiter', 'Moon-Jupiter']),
  )
  expect(new Set(keys).size).toBe(year.length)
  const meteors = year.filter((o) => o.family === 'meteors')
  expect(meteors).toHaveLength(2)
  for (const o of meteors) {
    expect(o.metrics!.activity).toBeGreaterThan(0.65)
    expect(o.cue).toContain('Quiet')
  }
  expect(find({ family: 'meteors' })).toEqual([])
  expect(find({ family: 'comets' })).toEqual([])
  expect(
    find({ family: 'moon-planet', utcMs: Date.parse('2026-10-06T09:00Z') }).every(
      (o) => o.key !== 'Moon-Jupiter' || o.startUtcMs > Date.parse('2026-10-06T09:00Z'),
    ),
  ).toBe(true)
})

it('checks actual local nights across the retroactive and forward windows', () => {
  for (const horizon of ['recent', 'upcoming'] as const) {
    const { items, startUtcMs, endUtcMs } = generateOpportunities({ ...home, horizon, limit: 15 })
    expect(items.length).toBeGreaterThan(1)
    for (const item of items) {
      expect(item.site).toEqual(home.site)
      expect(item.startUtcMs).toBeGreaterThanOrEqual(startUtcMs)
      expect(item.endUtcMs).toBeLessThan(endUtcMs)
      expect(item.utcMs).toBeGreaterThanOrEqual(item.startUtcMs)
      expect(item.utcMs).toBeLessThanOrEqual(item.endUtcMs)
    }
  }
})

it('keeps calculated world skies in the chosen year and the three historical comet visits on their real dates', () => {
  expect(observingSites.length).toBe(18)
  const items = find({
    utcMs: Date.UTC(1997, 3, 30),
    horizon: 'world',
    limit: 64,
    landscapeId: 'mountain-valley',
    layers: { milkyWay: false, planets: false },
  })
  const world = items.filter((o) => o.origin === 'world')
  expect(world.length).toBeGreaterThanOrEqual(8)
  for (const item of world) {
    expect(item.landscapeId).toBe('open-sky')
    expect(civil(item.utcMs, item.place.zone).date.startsWith('1997-')).toBe(true)
    expect(item.visibility).toBe('clear')
  }
  for (const c of cometCatalog) {
    const comet = items.find((o) => o.origin === 'historical' && o.key === c.id)!
    expect(covers(c, comet.utcMs)).toBe(true)
    expect(comet.metrics?.comaDiameterDeg).toBeGreaterThan(0)
  }
})

it('uses the selected site for sampled highlights across decades', () => {
  const out = find({ horizon: 'highlights', limit: 32 })
  expect(out.every((o) => o.origin === 'local' && o.site === home.site)).toBe(true)
  expect(out.some((o) => o.utcMs < Date.UTC(2000, 0))).toBe(true)
  expect(out.some((o) => o.utcMs > Date.UTC(2050, 0))).toBe(true)
  expect(out.some((o) => o.key === 'hale-bopp')).toBe(true)
})
it('covers all families and keeps target directions in the actual lens', () => {
  const found = new Set<string>()
  for (const items of [
    find({ limit: 32 }),
    find({ horizon: 'world', limit: 64 }),
    find({ horizon: 'upcoming', limit: 32 }),
  ]) {
    for (const o of items) {
      found.add(o.family)
      expect(o.quality).toBeGreaterThanOrEqual(0)
      expect(o.quality).toBeLessThanOrEqual(1)
      for (const target of [...o.targets, ...(o.framingTargets ?? [])]) {
        const p = skyProjection(o.view, target, 1.6)!
        expect(Math.max(Math.abs(p.x), Math.abs(p.y))).toBeLessThan(1)
      }
    }
  }
  expect([...found].sort()).toEqual([...families].sort())
})

it('recognizes a single encounter across search horizons without conflating different nights or places', () => {
  const scopes = [
    find({ horizon: 'upcoming' }),
    find({ horizon: 'year' }),
    find({ horizon: 'highlights' }),
    find({ utcMs: Date.parse('2026-06-09T02:00Z') }),
  ]
  const encounters = scopes.map((items) => items.find((i) => i.key === 'Venus-Jupiter')!)
  const first = encounters[0]!
  expect(new Set(encounters.map((i) => i.id)).size).toBe(1)
  expect(
    encounters.every((i) => i.startUtcMs === first.startUtcMs && i.endUtcMs === first.endUtcMs),
  ).toBe(true)
  const differentNight = find({ utcMs: Date.parse('2026-06-10T02:00Z') }).find(
    (i) => i.key === first.key,
  )!
  const otherSite = find({ utcMs: first.utcMs, site: { ...first.site, elevationM: 300 } }).find(
    (i) => i.key === first.key,
  )!
  expect(new Set([first.id, differentNight.id, otherSite.id]).size).toBe(3)
  expect(surprise([first, { ...first, visibility: 'limited' }], { seed: 1 })?.visibility).toBe(
    'clear',
  )
  expect(surprise([...encounters, differentNight], { seed: 2, recent: [first.id] })?.id).toBe(
    differentNight.id,
  )
})

it('varies comparable leads while preserving standouts and single-subject searches', () => {
  const ordinary = { utcMs: Date.parse('2026-01-09T03:00Z') }
  const first = find(ordinary)[0]!
  expect(first.key).toBe('dipper-bowl')
  const visited = { ...ordinary, recentSubjects: [first.key] }
  const varied = find(visited)
  expect(varied[0]!.key).toBe('orion-belt')
  expect(varied.some((i) => i.id === first.id)).toBe(true)
  expect(find(visited)).toEqual(varied)
  // A single visit cannot displace the much brighter near-full Moon.
  const moon = { utcMs: Date.parse('2026-01-03T03:00Z') }
  expect(find(moon)[0]!.key).toBe('moonlit')
  expect(find({ ...moon, recentSubjects: ['moonlit'] })[0]!.key).toBe('moonlit')
  const peak = {
    utcMs: Date.parse('2026-11-16T03:00Z'),
    recentSubjects: Array(4).fill('Mars-Jupiter'),
  }
  expect(find(peak)[0]!.key).toBe('Mars-Jupiter')
  expect(find({ family: 'moon-planet', recentSubjects: ['Moon-Venus'] })[0]!.key).toBe('Moon-Venus')
  expect(
    find({ layers: { planets: false }, recentSubjects: ['summer-triangle', 'galactic'] })[0]
      ?.visibility,
  ).toBe('clear')
})

it('samples reproducibly without repeats, blocked views or travel when restricted to this site', () => {
  const base = find({ layers: { planets: false } })
  const pool = [...base, ...find({ horizon: 'world' })]
  const history: string[] = []
  const clear = base.filter((x) => x.visibility !== 'blocked')
  for (let i = 0; i < clear.length; i++) {
    const options = { seed: 17, recent: history, site: home.site }
    const item = surprise(pool, options)!
    expect(item.id).toBe(surprise(pool, options)?.id)
    expect(item.site).toEqual(home.site)
    expect(item.visibility).not.toBe('blocked')
    expect(history).not.toContain(item.id)
    history.push(item.id)
  }
  expect(
    surprise(
      base.filter((x) => x.visibility === 'blocked'),
      { seed: 3 },
    ),
  ).toBeNull()
  expect(surprise([], { seed: 0 })).toBeNull()
})

it('clips searches at supported boundaries and declines impossible or invalid requests', () => {
  expect(find({ utcMs: firstUtcMs, horizon: 'recent' })).toEqual([])
  expect(find({ utcMs: afterLastUtcMs - 1, horizon: 'year' })).toEqual([])
  for (const utcMs of [firstUtcMs, afterLastUtcMs - 1]) {
    for (const item of find({ utcMs, terrain: clearHorizon })) {
      expect(item.startUtcMs).toBeGreaterThanOrEqual(firstUtcMs)
      expect(item.endUtcMs).toBeLessThan(afterLastUtcMs)
    }
  }
  expect(() => find({ utcMs: afterLastUtcMs })).toThrow()
  expect(() => find({ place: { ...home.place, zone: 'Not/AZone' } })).toThrow()
  expect(() => find({ site: { ...home.site, latitudeDeg: 91 } })).toThrow()
  expect(() => find({ limit: 0 })).toThrow()
  expect(() => find({ viewport: { width: 0, height: 0 } })).toThrow()
})
