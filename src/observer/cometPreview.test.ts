import { it, expect } from 'vitest'
import { cometPreview } from './cometPreview'
import { assessComet } from '../astronomy/comets/visibility'
import { cometCatalog, cometPosition } from '../astronomy/comets'
import { observeAt } from '../astronomy/observation'
import { cloudField, defaultClouds } from '../simulation/clouds/config'
import { environment, defaultConditions } from '../simulation/visibility/environment'
import { maskFixture } from '../landscapes/maskFixture'

const site = { latitudeDeg: 46.78, longitudeDeg: -92.1, elevationM: 200 }
const start = Date.parse('2020-07-15T03:30Z')
const weather = cloudField(defaultClouds('scattered'), start, 200)
const conditions = { ...defaultConditions, weather, atmosphere: 2 as const }
const sky = (offset: number, location = site) =>
  observeAt({ site: location, epochUtcMs: start + offset }, 0)
const terrain = maskFixture('open-prairie')

it('splits the same cloudy coma integral across frames, never exposing a partial or stale result', () => {
  const prepare = cometPreview()
  const now = environment(sky(0), conditions)
  const next = environment(sky(1000), conditions)
  for (let i = 0; i < 10; i++) prepare.advance('neowise', now, terrain)
  expect(prepare.ready(next, terrain)).toBeUndefined()
  for (let i = 0; i < 10; i++) prepare.advance('neowise', now, terrain)
  const probe = cometPosition(
    cometCatalog.find((a) => a.id === 'neowise')!,
    next.sky,
  )!
  const direct = assessComet({
    id: 'neowise',
    site,
    conditions,
    weather,
    terrain,
    skyUtcMs: start + 1000,
    appearanceUtcMs: start + 1000,
    probe,
  })
  expect(prepare.ready(next, terrain)).toEqual({ id: 'neowise', reading: direct })
  expect(prepare.ready(next, null)).toBeUndefined()
  for (const changed of [
    now,
    environment(sky(2000), conditions),
    environment(sky(1000), conditions, start + 1000.75),
    environment(sky(1000, { ...site, elevationM: 220 }), conditions),
    environment(sky(1000), { ...conditions, sunlight: false }),
    environment(sky(1000), {
      ...conditions,
      weather: cloudField(defaultClouds('broken'), start, 200),
    }),
    environment(sky(1000), defaultConditions),
  ])
    expect(prepare.ready(changed, terrain)).toBeUndefined()
  prepare.clear()
  expect(prepare.ready(next, terrain)).toBeUndefined()
})
