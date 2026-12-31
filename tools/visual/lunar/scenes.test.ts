import { expect, it } from 'vitest'
import { lunarAt } from '../../../src/astronomy/lunar'
import { observeAt } from '../../../src/astronomy/observation'
import { afterLastUtcMs, firstUtcMs } from '../../../src/astronomy/time'
import { civil } from '../../../src/exploration/civil'
import { maskFixture } from '../../../src/landscapes/maskFixture'
import { terrainBlocks } from '../../../src/landscapes/obstruction'
import { skyProjection } from '../../../src/observer/celestialGeometry'
import { resolveScenario } from '../../../src/scenarios'
import { eventById, eventNear, eventsInYear, landmarks, percent } from './catalog'
import { eclipseAt } from './geometry'
import {
  atPeak,
  coordinates,
  defaults,
  scenarioFor,
  sceneAt,
  siteFor,
  studies,
  type Shot,
} from './scenes'

const prairie = maskFixture('open-prairie')
const localMoon = (shot: Shot) =>
  lunarAt(observeAt({ site: shot.site, epochUtcMs: shot.openingUtcMs }, 0))

function roundTrip(shot: Shot) {
  const original = scenarioFor(shot)
  const result = resolveScenario(JSON.parse(JSON.stringify(original)))
  if (!result.ok) throw Error(JSON.stringify(result.issues))
  expect(result.resolved.openingUtcMs).toBe(shot.openingUtcMs)
  expect(result.scenario.sky.epochUtcMs).toBe(shot.startUtcMs)
  expect(result.scenario.opening).toMatchObject({ view: shot.view, rate: 600, autoplay: false })
  return result.scenario
}

it.each(studies)(
  'opens %s over %s with the Moon inside both the sky and the camera',
  (id, name) => {
    const event = eventById(id)!
    const location = siteFor(name)
    expect(location.place.name).toBe(name)
    const shot = atPeak(event, location)
    const moon = localMoon(shot)
    expect(shot.id).toBe(id)
    expect(shot.openingUtcMs).toBe(landmarks(event).find((t) => t.key === 'peak')!.utc)
    expect(eclipseAt(shot.openingUtcMs).phase).toBe(event.kind)
    expect(moon.altitudeDeg).toBeGreaterThan(moon.diameterDeg / 2)
    expect(terrainBlocks(prairie, moon)).toBe(false)
    const narrow = atPeak(event, location, defaults, 2)
    for (const aspect of [320 / 844, 1440 / 900]) {
      const point = skyProjection(shot.view, moon, aspect)!
      expect(point.x).toBeCloseTo(0, 8)
      expect(Math.abs(point.y)).toBeLessThan(0.66)
      expect(skyProjection(narrow.view, moon, aspect)!.y).toBeCloseTo(0, 8)
    }
    const serialized = roundTrip(shot)
    expect(serialized.sky).toMatchObject({
      site: shot.site,
      landscapeId: 'open-prairie',
      atmosphere: 2,
    })
    expect(serialized.presentation).toMatchObject({
      flights: false,
      entries: false,
      paths: false,
      planets: true,
    })
  },
)

it('keeps the UTC date of the event even when Tokyo enters the new year', () => {
  const event = eventById('2028-12-31')!
  const shot = atPeak(event, siteFor('Tokyo'))
  expect(civil(shot.startUtcMs, shot.place.zone).date).toBe('2028-12-31')
  expect(civil(shot.openingUtcMs, shot.place.zone).date).toBe('2029-01-01')
  expect(eventNear(shot.openingUtcMs)?.id).toBe('2028-12-31')
  expect(eventsInYear(2029).some((s) => s.id === event.id)).toBe(false)
})

it('jumps to the first whole second of the new phase and includes only applicable landmarks', () => {
  const after = {
    p1: 'penumbral',
    u1: 'partial',
    u2: 'total',
    u3: 'partial',
    u4: 'penumbral',
    p4: 'clear',
  }
  const location = siteFor('Chicago')
  for (const [id, keys] of [
    ['2024-03-25', 'p1 peak p4'],
    ['2026-08-28', 'p1 u1 peak u4 p4'],
    ['2015-04-04', 'p1 u1 u2 peak u3 u4 p4'],
  ] as const) {
    const event = eventById(id)!
    const markers = landmarks(event)
    expect(markers.map((item) => item.key).join(' ')).toBe(keys)
    for (const { key, utc } of markers) {
      const shot = sceneAt(location, utc)
      expect(shot.id).toBe(id)
      expect(shot.openingUtcMs).toBe(utc)
      if (key === 'peak') continue
      expect(eclipseAt(utc).phase).toBe(after[key])
      expect(eclipseAt(utc - 1000).phase).not.toBe(after[key])
    }
  }
})

it('recognizes the replay margins when moving sites at either end of the time slider', () => {
  const home = atPeak(eventById('2025-03-14')!, siteFor('Chicago'))
  for (const t of [home.startUtcMs, home.endUtcMs]) {
    const other = sceneAt(siteFor('Kelso Dunes'), t)
    expect(other.id).toBe(home.id)
    expect(other.openingUtcMs).toBe(t)
  }
  expect(eventNear(home.startUtcMs - 1000)).toBeUndefined()
  expect(eventNear(home.endUtcMs + 1000)).toBeUndefined()
})

it('keeps one global eclipse while the Moon sets in New York during totality', () => {
  const chicago = atPeak(eventById('2026-03-03')!, siteFor('Chicago'))
  const time = chicago.openingUtcMs
  const kelso = sceneAt(siteFor('Kelso Dunes'), time)
  const ny = sceneAt(siteFor('New York'), time)
  expect(eclipseAt(time).phase).toBe('total')
  for (const shot of [chicago, kelso, ny]) {
    expect(shot.openingUtcMs).toBe(time)
    expect(shot.event?.peak).toBe(chicago.event!.peak)
  }
  expect(localMoon(chicago).altitudeDeg).toBeCloseTo(8.5, 0)
  expect(localMoon(kelso).altitudeDeg).toBeCloseTo(31.4, 0)
  expect(localMoon(ny).altitudeDeg).toBeLessThan(-1)
  expect(ny.view.altitude).toBe(0)
  const start = landmarks(ny.event!).find((p) => p.key === 'u2')!
  expect(localMoon(sceneAt(ny.location, start.utc)).altitudeDeg).toBeGreaterThan(3)
  expect(roundTrip(ny).sky.site).toEqual(ny.site)
})

it('opens an ordinary UTC instant with custom surroundings and clamps the supported endpoints', () => {
  const site = coordinates(-32, 151, 1500)
  const time = Date.parse('2026-02-02T01:00:00.987Z')
  const shot = sceneAt(site, time, {
    landscape: 'mountain-valley',
    clouds: 'broken',
    skyMag: 18,
    extinction: 0.4,
  })
  expect(shot.openingUtcMs).toBe(time - 987)
  expect(shot.id).toBe('free')
  expect(shot.event).toBeUndefined()
  expect(eclipseAt(shot.openingUtcMs).phase).toBe('clear')
  expect(shot.endUtcMs - shot.startUtcMs).toBe(6 * 3600000)
  const custom = roundTrip(shot)
  expect(custom.sky).toMatchObject({
    landscapeId: 'mountain-valley',
    conditions: { skyMag: 18, extinction: 0.4 },
  })
  expect(custom.clouds).toMatchObject({ enabled: true, seed: 169 })
  const first = sceneAt(site, firstUtcMs)
  const last = sceneAt(site, afterLastUtcMs - 1)
  expect(first.startUtcMs).toBe(firstUtcMs)
  expect(last.endUtcMs).toBe(afterLastUtcMs - 1000)
  roundTrip(first)
  roundTrip(last)
})

it('guards unsupported epochs, invalid coordinates and misleading near-boundary percentages', () => {
  for (const time of [NaN, Infinity, firstUtcMs - 1, afterLastUtcMs])
    expect(() => sceneAt(siteFor('Tokyo'), time)).toThrow(RangeError)
  for (const year of [1899, 2101, 2026.2, NaN]) expect(eventsInYear(year)).toEqual([])
  for (const [lat, lon, height] of [
    [91, 0, 0],
    [0, -181, 0],
    [0, 0, 10001],
    [0, 0, -501],
    [NaN, 0, 0],
  ] as const)
    expect(() => coordinates(lat, lon, height)).toThrow(RangeError)
  expect([0, 0.000001, 0.5, 0.999999, 1].map(percent)).toEqual([
    '0%',
    '<0.01%',
    '50%',
    '>99.99%',
    '100%',
  ])
})
