import { it, expect } from 'vitest'
import { ref } from 'vue'
import { chicago } from '../exploration/places'
import { createStarPreferences } from '../observer/useStars'
import { defaultConditions } from '../simulation/visibility/environment'
import { generateOpportunities } from './generate'
import { guideMemory, itinerary, nextStop } from './itinerary'
import { missingLayers } from './layers'
import { surprise } from './selection'
import { applyVisitDisplay } from './visit'

const site = { ...chicago, utcMs: Date.parse('2026-05-19T02:00Z') }
const night = generateOpportunities({ ...site, horizon: 'night' }).items
const world = generateOpportunities({ ...site, horizon: 'world' }).items
const dawn = night.find((o) => o.playback)!
const pairing = night.find((o) => o.key === 'Moon-Venus')!

it('keeps arranged trips independent of the display preference, including historical dates', () => {
  const dates = itinerary(world, 'world', 'time')
  expect(dates[0]?.key).toBe('hale-bopp')
  expect(nextStop(dates, 0, false, site.utcMs)).toMatchObject({
    place: { name: 'Tokyo' },
    eclipse: { event: { id: '2026-03-03' } },
  })
  const photos = itinerary(world, 'world', 'photos')
  expect(photos).toEqual(world)
  expect(photos[0]?.key).toBe('midnight-sun')
  expect(dates[0]?.key).toBe('hale-bopp')
  expect(itinerary(night, 'night', 'photos')).toEqual(itinerary(night, 'night', 'time'))
})
it('skips elapsed local stops without hiding them and handles equality at the clock boundary', () => {
  const stops = itinerary(night, 'night', 'time')
  const at = stops.indexOf(dawn)
  const following = nextStop(stops, at, true, dawn.utcMs)!
  expect(following.key).toBe('summer-triangle')
  expect(nextStop(stops, at, true, following.utcMs - 1)).toBe(following)
  expect(nextStop(stops, at, true, following.utcMs)).toBeUndefined()
  expect(nextStop(stops, at, true, dawn.playback!.endUtcMs)).toBeUndefined()
  expect(nextStop(stops, 0, true, dawn.utcMs)).toBe(following)
  expect(stops).toContain(following)
})
it('remembers original openings, preview choice and independent list positions only in the held sky', () => {
  const memory = guideMemory()
  const changed = { ...pairing, utcMs: pairing.utcMs + 45 * 60000, original: pairing }
  memory.choose('night', changed)
  memory.useOriginal('night', changed, true)
  memory.saveScroll('world/photos', 245)
  memory.saveScroll('world/time', 120)
  expect(memory.recall('night', [dawn, changed])).toBe(changed)
  expect(memory.opening('night', changed, null)).toBe(pairing)
  expect(memory.opening('year', changed, null)).toBe(changed)
  expect(memory.scroll('world/photos')).toBe(245)
  expect(memory.scroll('world/time')).toBe(120)
  memory.clear()
  expect(memory.recall('night', [dawn, changed])).toBe(dawn)
  expect(memory.opening('night', changed, null)).toBe(changed)
  expect(memory.scroll('world/photos')).toBe(0)
  expect(memory.opening('night', changed, pairing)).toBe(pairing)
  memory.useOriginal('night', changed, false)
  expect(memory.opening('night', changed, pairing)).toBe(changed)
})
it('balances home and travel despite unequal pool sizes, only chooses viable subjects and varies families', () => {
  const items = [...night, world[0]!]
  const draws = Array.from({ length: 256 }, (_, seed) =>
    surprise(items, { seed, balanceAt: chicago.site })!,
  )
  const away = draws.filter((o) => o.origin === 'world').length
  expect(away).toBeGreaterThan(95)
  expect(away).toBeLessThan(161)
  expect(new Set(draws.map((i) => i.key)).size).toBeGreaterThan(4)
  for (let seed = 0; seed < 50; seed++) {
    expect(surprise(items, { seed, balanceAt: chicago.site })).toBe(draws[seed])
    const local = surprise(items, {
      seed,
      site: chicago.site,
      recent: [pairing.id],
      previousFamily: 'stars',
    })!
    expect(local.origin).toBe('local')
    expect(local.id).not.toBe(pairing.id)
    expect(local.family).not.toBe('stars')
  }
  expect(surprise([{ ...pairing, visibility: 'blocked' }], { seed: 1 })).toBeNull()
})
it('separates the switches for the astronomical subject and the transition', () => {
  const off = {
    conditions: { ...defaultConditions, sunlight: false, moonlight: false },
    layers: { milkyWay: false, planets: false, meteors: false },
  }
  expect(missingLayers(dawn, off)).toEqual(['sunlight', 'milkyWay'])
  expect(missingLayers({ family: dawn.family, targets: dawn.targets }, off)).toEqual(['milkyWay'])
  expect(missingLayers(pairing, off)).toEqual(['moonlight', 'planets'])
  expect(
    missingLayers(
      world.find((o) => o.key === 'midnight-sun')!,
      off,
    ),
  ).toEqual(['sunlight'])
  expect(missingLayers({ family: 'meteors', targets: [] }, off)).toEqual(['meteors'])
  expect(missingLayers({ family: 'stars', targets: [] }, off)).toEqual([])
})
it.each(['reduced motion', 'off', 'on'])(
  'preserves %s when a saved sky suggests a different motion preference',
  (mode) => {
    const reduced = ref(mode === 'reduced motion')
    const prefs = createStarPreferences(reduced)
    if (!reduced.value) prefs.twinkling = mode === 'on'
    const suggestion = mode !== 'on'
    prefs.setTwinklingSuggestion(suggestion)
    const before = prefs.twinkling
    const display = {
      appearance: 'detailed' as const,
      planets: false,
      milkyWay: false,
      twinkling: prefs.twinklingIntent,
      grassMotion: true,
    }
    applyVisitDisplay(prefs, 'local', display)
    prefs.setTwinklingSuggestion(undefined)
    prefs.setTwinklingSuggestion(display.twinkling)
    expect(prefs.twinkling).toBe(before)
    expect(prefs.milkyWay).toBe(false)
    applyVisitDisplay(prefs, 'world', display)
    prefs.setTwinklingSuggestion(undefined)
    expect(prefs.twinkling).toBe(before)
    expect(prefs.milkyWay).toBe(true)
    expect('grassMotion' in prefs).toBe(false)
    prefs.setTwinklingSuggestion(suggestion)
    expect(prefs.twinkling).toBe(before)
    if (reduced.value) {
      reduced.value = false
      expect(prefs.twinkling).toBe(true)
    }
  },
)
