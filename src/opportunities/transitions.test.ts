import { expect, it } from 'vitest'
import { skyProjection } from '../observer/celestialGeometry'
import { minute, nightOn } from './calendar'
import { generateOpportunities } from './generate'
import { naturalLight, sampleAt } from './sample'
import { observingSites } from './sites'
import { lingeringTwilight } from './transitions'

function night(name: string, date: string) {
  const { site, place } = observingSites.find((s) => s.place.name === name)!
  return { site, place, utcMs: nightOn(date, place.zone).startUtcMs, horizon: 'night' as const }
}

it('chooses the stronger part of a long twilight within the actual 90-minute replay', () => {
  const query = night('Longyearbyen', '2026-11-12')
  const { items } = generateOpportunities({ ...query, family: 'twilight' })
  const dusk = items.find((o) => o.key === 'dusk')!
  const at = (t: number) => sampleAt(query.site, t)
  function dimming(start: number) {
    const aim = { azimuthDeg: at(start + 45 * minute).sky.sun.azimuthDeg, altitudeDeg: 7 }
    return (
      at(start + 90 * minute).light.clearSample(aim).skyMag -
      at(start).light.clearSample(aim).skyMag
    )
  }
  expect(dusk.playback!.endUtcMs - dusk.utcMs).toBe(90 * minute)
  expect(dimming(dusk.utcMs)).toBeGreaterThan(dimming(query.utcMs) + 1)
  expect(dimming(dusk.utcMs)).toBeGreaterThan(3)
  expect(dusk.targets[0]!.azimuthDeg).toBe(at(dusk.utcMs).sky.sun.azimuthDeg)
  const dawn = items.find((o) => o.key === 'dawn')!
  expect(dawn.playback!.endUtcMs - dawn.utcMs).toBe(90 * minute)
  expect(dimming(dawn.utcMs)).toBeLessThan(-2.5)
})

it('keeps still views when the actual clips change little, even during a long rise', () => {
  const shallow = generateOpportunities({ ...night('Tromsø', '2026-05-10'), family: 'twilight' })
  expect(shallow.items.map((o) => o.key).sort()).toEqual(['dawn', 'dusk'])
  for (const o of shallow.items) expect(o.kind).toBe('window')
  const moon = generateOpportunities({
    ...night('Longyearbyen', '2026-02-02'),
    family: 'moonlight',
  })
  const rise = moon.items.find((item) => item.key === 'rising')!
  const altitude = (time: number) => sampleAt(rise.site, time).moon.altitudeDeg
  expect(altitude(rise.endUtcMs) - altitude(rise.startUtcMs)).toBeGreaterThan(4)
  expect(rise.kind).toBe('window')
  expect(rise.playback).toBeUndefined()
})

it.each([
  ['Tromsø', '2026-05-15'],
  ['Tromsø', '2026-05-22'],
  ['Tromsø', '2026-07-22'],
  ['Longyearbyen', '2026-04-15'],
  ['Longyearbyen', '2026-08-22'],
])('frames a shallow solar minimum at %s on %s without promising a sunset', (name, date) => {
  const query = night(name, date)
  const viewport = { width: 390, height: 844 }
  const { items, startUtcMs, endUtcMs } = generateOpportunities({ ...query, viewport })
  expect(items).toHaveLength(1)
  const glow = items[0]!
  expect(glow.family).toBe('twilight')
  expect(glow.key).toBe('midnight-glow')
  expect(glow.utcMs).toBeGreaterThanOrEqual(startUtcMs)
  expect(glow.playback!.endUtcMs).toBeLessThan(endUtcMs)
  const path = Array.from(
    { length: 19 },
    (_, i) => sampleAt(query.site, glow.utcMs + i * 5 * minute).sky.sun,
  )
  const low = path[9]!.altitudeDeg
  expect(low).toBeGreaterThan(-2)
  expect(low).toBeLessThan(0.5)
  expect(low).toBeLessThan(Math.min(path[0]!.altitudeDeg, path[18]!.altitudeDeg))
  expect(glow.title).toBe(low < 0 ? 'Lingering twilight' : 'Midnight glow')
  for (const { azimuthDeg } of path) {
    const point = skyProjection(
      glow.view,
      { azimuthDeg, altitudeDeg: 5 },
      viewport.width / viewport.height,
    )!
    expect(Math.max(Math.abs(point.x), Math.abs(point.y))).toBeLessThan(1)
  }
})

it('respects the sunlight switch, polar classifications and time boundaries', () => {
  const query = night('Tromsø', '2026-05-22')
  const { items } = generateOpportunities({
    ...query,
    family: 'twilight',
    conditions: { ...naturalLight, sunlight: false },
  })
  expect(items[0]!.visibility).toBe('blocked')
  expect(generateOpportunities({ ...query, family: 'geography' }).items).toEqual([])
  const { site, place } = query
  const span = nightOn('2026-05-22', place.zone)
  expect(lingeringTwilight(site, { ...span, endUtcMs: items[0]!.endUtcMs })).toBeUndefined()
  for (const date of ['2026-06-21', '2026-12-21', '2026-04-01']) {
    expect(lingeringTwilight(site, nightOn(date, place.zone))).toBeUndefined()
  }
})
