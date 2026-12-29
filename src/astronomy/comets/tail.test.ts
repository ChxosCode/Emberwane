import { expect, it } from 'vitest'
import { cloudField, defaultClouds } from '../../simulation/clouds/config'
import { cloudDirection } from '../../simulation/clouds/direct'
import { placeRegion } from '../../simulation/clouds/weather'
import { defaultConditions, environment } from '../../simulation/visibility/environment'
import { horizontalToEnu, type Horizontal } from '../frames'
import { observeAt } from '../observation'
import { cometCatalog, cometPosition } from './index'
import { dustInterval } from './dustGrid'
import { reconstructDust } from './historicalDust'
import { tailAt, tailPoints } from './tail'
import { references } from '../../../tools/visual/comets/reference'

const open = () => false
const blocked = () => true
const marks = { N4: 'neowise', M2: 'mcnaught', M4: 'mcnaught', H1: 'hale-bopp' } as const
function fixture(mark: keyof typeof marks, utcMs = Date.parse(references[mark].utc)) {
  const id = marks[mark]
  const { site } = references[mark]
  const sky = observeAt({ site, epochUtcMs: utcMs }, 0)
  const head = cometPosition(
    cometCatalog.find((a) => a.id === id)!,
    sky,
  )!
  const env = environment(sky, { ...defaultConditions, atmosphere: 2 })
  const { before, after, mix } = dustInterval(id, utcMs)!
  const maps = {
    before: reconstructDust({ id, site, utcMs: before }),
    after: reconstructDust({ id, site, utcMs: after }),
    mix,
  }
  return { maps, head, env, sky }
}
const p = (azimuthDeg: number, altitudeDeg: number): Horizontal => ({ azimuthDeg, altitudeDeg })

it('can identify and frame surviving McNaught dust when the head sets at Paranal', () => {
  const { maps, head, env } = fixture('M4')
  expect(head.altitudeDeg).toBeLessThan(0)
  expect(tailAt(maps, head, env, open, p(242.8, 4.66))).toBe(true)
  expect(tailAt(maps, head, env, open, p(241, 10.3))).toBe(false)
  expect(tailAt(maps, head, env, open, head)).toBe(false)
  const points = tailPoints(maps, head, env, open)
  expect(points.some((q) => q.azimuthDeg > 240)).toBe(true)
  expect(points.some((q) => q.azimuthDeg < 235)).toBe(true)
  expect(points.every((q) => q.altitudeDeg > 0 && tailAt(maps, head, env, open, q))).toBe(true)
  expect(tailPoints(maps, head, env, blocked)).toEqual([])
})

it('requires the illuminated part of the fan and a clear path on that ray', () => {
  const { maps, head, env, sky } = fixture('M2')
  const arc = p(231.6, 11.7)
  expect(tailAt(maps, head, env, open, arc)).toBe(true)
  expect(tailAt(maps, head, env, blocked, arc)).toBe(false)
  expect(tailAt(maps, head, env, open, p(231.6, 4))).toBe(false)
  const field = cloudField(defaultClouds('clear'), sky.utcMs, sky.site.elevationM)
  const weather = placeRegion(
    field,
    'low',
    'cloud',
    cloudDirection(horizontalToEnu(arc)),
    sky.utcMs,
  )
  const cloudy = environment(sky, { ...defaultConditions, weather, atmosphere: 2 })
  expect(tailAt(maps, head, cloudy, open, arc)).toBe(false)
  const remaining = tailPoints(maps, head, cloudy, open)
  expect(remaining.length).toBeGreaterThan(0)
  expect(remaining.every((q) => tailAt(maps, head, cloudy, open, q))).toBe(true)
})

it('keeps Hale-Bopp’s plasma and dust selectable while leaving the gap alone', () => {
  const { maps, head, env } = fixture('H1')
  expect(tailAt(maps, head, env, open, p(318.6, 22.6))).toBe(true)
  expect(tailAt(maps, head, env, open, p(320.05, 17.71))).toBe(true)
  expect(tailAt(maps, head, env, open, p(320, 20))).toBe(false)
})

it('retains only the lit plasma of Hale-Bopp while dust is preparing or unavailable', () => {
  const { head, env, sky } = fixture('H1')
  const stream = p(318.6, 22.6)
  expect(tailAt(null, head, env, open, stream)).toBe(true)
  expect(tailAt(null, head, env, open, p(320.05, 17.71))).toBe(false)
  expect(tailAt(null, head, env, open, p(320, 20))).toBe(false)
  expect(tailAt(null, head, env, blocked, stream)).toBe(false)
  expect(tailPoints(null, head, env, blocked)).toEqual([])
  const points = tailPoints(null, head, env, open)
  expect(points.length).toBeGreaterThan(1)
  expect(points.every((q) => tailAt(null, head, env, open, q))).toBe(true)
  const field = cloudField(defaultClouds('clear'), sky.utcMs, sky.site.elevationM)
  const weather = placeRegion(
    field,
    'low',
    'cloud',
    cloudDirection(horizontalToEnu(stream)),
    sky.utcMs,
  )
  const cloudy = environment(sky, { ...defaultConditions, weather, atmosphere: 2 })
  expect(tailAt(null, head, cloudy, open, stream)).toBe(false)
})

it('rejects the faint NEOWISE fringe, empty sky and mismatched map pairs', () => {
  const { maps, head, env } = fixture('N4')
  const plume = p(334.45, 12.64)
  expect(tailAt(maps, head, env, open, plume)).toBe(true)
  expect(tailAt(maps, head, env, open, head)).toBe(false)
  expect(tailAt(maps, head, env, open, p(341.93, 12.43))).toBe(false)
  expect(tailAt(maps, head, env, open, p(324, 15))).toBe(false)
  for (const stale of [
    { ...maps, mix: maps.mix + 0.01 },
    { ...maps, before: { ...maps.before, id: 'mcnaught' as const } },
    { ...maps, after: { ...maps.after, site: references.H1.site } },
  ]) {
    expect(tailAt(stale, head, env, open, plume)).toBe(false)
    expect(tailPoints(stale, head, env, open)).toEqual([])
  }
})

it('offers no tail framing through daylight at Duluth', () => {
  const { maps, head, env } = fixture('N4', Date.parse('2020-07-15T17:00Z'))
  expect(head.altitudeDeg).toBeGreaterThan(0)
  expect(tailPoints(maps, head, env, open)).toEqual([])
  expect(tailPoints(null, head, env, open)).toEqual([])
})
