import { expect, it } from 'vitest'
import { chicago } from '../../../src/exploration/places'
import { frameOpportunity } from '../../../src/opportunities/framing'
import { sampleAt } from '../../../src/opportunities/sample'
import { meteorCandidates } from '../../../src/opportunities/subjects'
import { defaultClouds } from '../../../src/simulation/clouds/config'
import { perseidShower } from '../../../src/simulation/showers'
import { defaultConditions } from '../../../src/simulation/visibility/environment'
import { interval, openingLabel, reviewScenario, stamp } from './review'

it('keeps a local jump tied to the search weather while selecting the actual seasonal solver', () => {
  const local = {
    epochUtcMs: Date.parse('2026-05-19T02:00Z'),
    conditions: { ...defaultConditions, skyMag: 19 },
    clouds: { ...defaultClouds(), enabled: true },
  }
  const utcMs = Date.parse('2026-08-13T08:18Z')
  const [meteor] = meteorCandidates(sampleAt(chicago.site, utcMs))
  const view = frameOpportunity(meteor!, { width: 390, height: 844 })!
  const item = { ...chicago, utcMs, landscapeId: 'mountain-valley' } as const
  const scene = reviewScenario({ ...item, origin: 'local' }, local, view)
  expect(scene).toMatchObject({
    sky: {
      site: chicago.site,
      exploration: { ...chicago.place, activity: 'seasonal' },
      epochUtcMs: local.epochUtcMs,
      atmosphere: 2,
      landscapeId: item.landscapeId,
      shower: { id: perseidShower.id },
      conditions: local.conditions,
    },
    opening: { time: { utcMs }, autoplay: false, view },
    presentation: { flights: true, planets: true, milkyWay: true },
    clouds: local.clouds,
  })
  const reference = reviewScenario({ ...item, origin: 'historical' }, local, view)
  expect(reference.clouds).toBeUndefined()
  expect(reference.sky.conditions).toEqual(defaultConditions)
  expect(reference.sky.epochUtcMs).toBe(utcMs)
})

it('shows site-local civil times and disambiguates a repeated hour', () => {
  const zone = chicago.place.zone
  expect(stamp(Date.parse('2026-05-19T02:00Z'), zone)).toBe('18 May 2026 · 21:00 CDT')
  const at = Date.parse('2026-11-01T06:30Z')
  expect(interval(at, at + 3600000, zone)).toBe('1 Nov 2026 · 01:30 CDT – 1 Nov 2026 · 01:30 CST')
  const comparison = { place: chicago.place, startUtcMs: at, endUtcMs: at + 3600000 }
  expect(openingLabel({ ...comparison, utcMs: at })).toBe('01:30 CDT')
  expect(openingLabel({ ...comparison, utcMs: at + 3600000 })).toBe('01:30 CST')
  expect(openingLabel({ ...comparison, startUtcMs: at - 7200000, utcMs: at })).toBe(
    '1 Nov 2026 · 01:30 CDT',
  )
})
