import { expect, it } from 'vitest'
import { chicago } from '../exploration/places'
import { newObservation } from '../observer/examples'
import { skyProjection } from '../observer/celestialGeometry'
import { geminidShower } from '../simulation/showers'
import { naturalMeteors, withMeteorControls } from '../simulation/arrivals/controls'
import { defaultClouds } from '../simulation/clouds/config'
import { defaultConditions } from '../simulation/visibility/environment'
import { frameOpportunity } from './framing'
import { generateOpportunities } from './generate'
import { visitViewport } from './guide'
import { matchesOpportunity } from './suggestions'
import { visitSky, type GuideSource } from './visit'

const utcMs = Date.parse('2026-05-19T02:00Z')
const observation = { epochUtcMs: utcMs, site: chicago.site }
const shower = withMeteorControls(geminidShower, {
  ...naturalMeteors,
  brightness: 5,
  activity: 125,
})
const controls = newObservation({ observation, shower, seed: 88 })
const source: GuideSource = {
  setup: { ...controls, observation, conditions: { ...defaultConditions, skyMag: 19 } },
  display: {
    appearance: 'natural',
    milkyWay: true,
    planets: true,
    twinkling: null,
    grassMotion: false,
  },
  environment: { clouds: { ...defaultClouds('scattered'), enabled: true } },
  request: { ...chicago, utcMs },
}
const night = generateOpportunities({ ...source.request, horizon: 'night' }).items
const world = generateOpportunities({ ...source.request, horizon: 'world', limit: 64 }).items
it('keeps the local weather epoch, local controls and a seasonal physical stream across time travel', () => {
  const { items } = generateOpportunities({ ...source.request, horizon: 'year', family: 'meteors' })
  const perseids = items.find((x) => x.key === 'PER')!
  const sky = visitSky(perseids, source)
  expect(sky).toMatchObject({
    seed: 88,
    shower: { id: 'PER', meteorControls: shower.meteorControls },
    observation: { epochUtcMs: utcMs, exploration: { name: 'Chicago', activity: 'seasonal' } },
    conditions: source.setup.conditions,
    clouds: source.environment.clouds,
    utcMs: perseids.utcMs,
    view: perseids.view,
    playing: true,
    rate: 1,
  })
  expect(sky.featured).toBeNull()
  const earlier = visitSky(night[0]!, source)
  expect(earlier).toMatchObject({
    utcMs: night[0]!.utcMs,
    earliestUtcMs: night[0]!.utcMs,
    observation: { epochUtcMs: utcMs },
  })
  expect(earlier).not.toHaveProperty('elapsedSeconds')
})
it('starts worldwide and historical views with independent conditions and no inherited adjustments', () => {
  for (const item of world) {
    const sky = visitSky(item, source)
    expect(sky).toMatchObject({
      view: item.view,
      observation: { site: item.site, exploration: item.place },
      utcMs: item.utcMs,
      landscapeId: 'open-sky',
      conditions: defaultConditions,
      playing: true,
      rate: 1,
    })
    expect(sky.seed).not.toBe(88)
    expect(sky.shower.meteorControls).toBeUndefined()
    expect(sky.clouds).toBeUndefined()
  }
  expect(source.setup.shower.meteorControls?.activity).toBe(125)
})
it('matches subjects, aliases, local dates and regions in Find', () => {
  const match = (q: string) =>
    night.filter((i) => matchesOpportunity(q, i, 'night')).map((i) => i.key)
  expect(match('Venus Chicago')).toEqual(['Moon-Venus'])
  expect(match('galaxy dawn')).toEqual(['galactic'])
  expect(match('19 May 02:58')).toContain('galactic')
  expect(match('unrelated query')).toEqual([])
  expect(
    world.some((i) => matchesOpportunity('Chile', i, 'world') && i.place.name === 'Atacama'),
  ).toBe(true)
  expect(
    world.some((i) => matchesOpportunity('tromso', i, 'world') && i.place.name === 'Tromsø'),
  ).toBe(true)
})
it('fits the June Sun, May crescent and dawn around the visible controls at both aspects', () => {
  const stops = [
    night[0]!,
    night.find((i) => i.key === 'galactic')!,
    world.find((i) => i.key === 'midnight-sun')!,
  ]
  for (const [width, height] of [
    [390, 844],
    [1440, 900],
  ] as const) {
    for (const item of stops) {
      const viewport = visitViewport(width, height, !!item.playback)
      const view = frameOpportunity(item, viewport)!
      expect(view).toBeTruthy()
      for (const t of [...item.targets, ...(item.framingTargets ?? [])]) {
        const p = skyProjection(view, t, width / height)!
        const y = (height * (1 - p.y)) / 2
        expect(y).toBeGreaterThanOrEqual(viewport.insets!.top!)
        expect(y).toBeLessThanOrEqual(height - viewport.insets!.bottom!)
      }
    }
  }
})
