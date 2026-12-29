import { expect, it } from 'vitest'
import { cometCatalog, cometPosition, covers } from '../astronomy/comets'
import { observeAt } from '../astronomy/observation'
import { terrainFromAlpha } from '../landscapes/obstruction'
import { band } from '../landscapes/projection'
import { defaultConditions } from '../simulation/visibility/environment'
import { suggestCometTime } from './cometSuggestion'
import { cometExamples, exampleObservation, initialObservation } from './examples'
import { skyProjection } from './celestialGeometry'
import { capture, settle, start } from './observerTestHarness'

const chicago = exampleObservation('watch').site

it.each(cometCatalog)(
  'opens $name at an observable instant with the head inside portrait and landscape views',
  (comet) => {
    const opening = initialObservation(cometExamples[comet.id])
    expect(opening).toMatchObject({
      atmosphere: 2,
      playing: true,
      rate: 1,
      entries: false,
      flights: false,
      featured: null,
    })
    const body = cometPosition(comet, observeAt(opening.observation!, 0))!
    expect(body.altitudeDeg).toBeGreaterThan(0)
    for (const aspect of [390 / 844, 1280 / 800, 568 / 320]) {
      const point = skyProjection(opening.view, body, aspect)!
      expect(Math.abs(point.x)).toBeLessThan(0.8)
      expect(Math.abs(point.y)).toBeLessThan(0.45)
    }
  },
)

it.each(cometCatalog)(
  'finds a reproducible $name time for Chicago in the dark or twilight',
  (comet) => {
    const epochUtcMs = suggestCometTime(comet, chicago, defaultConditions, null)!
    expect(covers(comet, epochUtcMs)).toBe(true)
    const sky = observeAt({ site: chicago, epochUtcMs }, 0)
    expect(sky.sun.altitudeDeg).toBeLessThanOrEqual(-6)
    expect(cometPosition(comet, sky)!.altitudeDeg).toBeGreaterThanOrEqual(2)
    expect(suggestCometTime(comet, chicago, { ...defaultConditions, observerSeed: 7 }, null)).toBe(
      epochUtcMs,
    )
  },
)

it('excludes invalid sites and offers no invented dark window at the sunlit pole', () => {
  const comet = cometCatalog.find((c) => c.id === 'neowise')!
  for (const site of [
    { ...chicago, latitudeDeg: 119 },
    { ...chicago, longitudeDeg: NaN },
    { ...chicago, elevationM: 10001 },
    { ...chicago, latitudeDeg: 90 },
  ])
    expect(suggestCometTime(comet, site, defaultConditions, null)).toBeNull()
  const obscured = terrainFromAlpha(1, 1, Uint8Array.of(255), band(-1, 89), 0)
  expect(suggestCometTime(comet, chicago, defaultConditions, obscured)).toBeNull()
})

it('parks the current sky across all three visits and restores it exactly', async () => {
  const app = await start()
  app.playing.value = false
  app.rate.value = 60
  Object.assign(app.view, { azimuth: 66, altitude: 33, fov: 23 })
  await settle()
  const saved = capture(app)
  for (const id of Object.values(cometExamples)) {
    app.launchExample(id)
    await settle()
    expect(app.example.value).toBe(id)
    expect(app.observationSetup().observation).toEqual(exampleObservation(id))
    expect(app.inspection.flightsEnabled).toBe(false)
  }
  app.leaveExample()
  await settle()
  expect(capture(app)).toStrictEqual(saved)
  expect(app.playing.value).toBe(false)
  expect(app.rate.value).toBe(60)
})

it('opens the selected comet at the existing site and preserves zoom on explicit start', async () => {
  const app = await start()
  app.playing.value = false
  app.view.fov = 12
  await settle()
  const comet = cometCatalog.find((c) => c.id === 'hale-bopp')!
  const setup = app.observationSetup()
  const epochUtcMs = suggestCometTime(comet, setup.observation.site, setup.conditions, null)!
  const observation = { site: setup.observation.site, epochUtcMs }
  const { azimuthDeg, altitudeDeg } = cometPosition(comet, observeAt(observation, 0))!
  app.openMap({ ...setup, observation }, undefined, { id: comet.id, azimuthDeg, altitudeDeg })
  await settle()
  expect(app.view).toMatchObject({ fov: 12, azimuth: azimuthDeg, altitude: altitudeDeg })
  expect(app.observationSetup()).toEqual({ ...setup, observation })
  expect(app.nav.selected?.id).toEqual('comet:hale-bopp')
})
