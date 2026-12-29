import { expect, it } from 'vitest'
import { cometCatalog, cometPosition, covers } from '../astronomy/comets'
import { assessComet } from '../astronomy/comets/visibility'
import { observeAt } from '../astronomy/observation'
import { maskFixture } from '../landscapes/maskFixture'
import { terrainFromAlpha } from '../landscapes/obstruction'
import { band } from '../landscapes/projection'
import { defaultConditions } from '../simulation/visibility/environment'
import { suggestCometWindow } from './cometSuggestion'
import { cometExamples, exampleObservation, initialObservation } from './examples'
import { skyProjection } from './celestialGeometry'
import { capture, settle, start } from './observerTestHarness'

const chicago = exampleObservation('watch').site
const mcnaught = cometCatalog.find((c) => c.id === 'mcnaught')!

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
    const opening = suggestCometWindow(comet, chicago, defaultConditions, null)!
    const epochUtcMs = opening.instant
    expect(covers(comet, epochUtcMs)).toBe(true)
    const sky = observeAt({ site: chicago, epochUtcMs }, 0)
    expect(sky.sun.altitudeDeg).toBeLessThanOrEqual(-6)
    expect(cometPosition(comet, sky)!.altitudeDeg).toBeGreaterThanOrEqual(2)
    expect(
      suggestCometWindow(comet, chicago, { ...defaultConditions, observerSeed: 7 }, null),
    ).toEqual(opening)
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
    expect(suggestCometWindow(comet, site, defaultConditions, null)).toBeNull()
  const obscured = terrainFromAlpha(1, 1, Uint8Array.of(255), band(-1, 89), 0)
  expect(suggestCometWindow(comet, chicago, defaultConditions, obscured)).toBeNull()
})

it('finds McNaught in the one qualifying minute at Kelso Dunes and warns of a brief window', () => {
  const site = exampleObservation(cometExamples['hale-bopp']).site
  const terrain = maskFixture('open-prairie')
  const instant = Date.parse('2007-01-11T01:18Z')
  const sky = (minutes: number) => observeAt({ site, epochUtcMs: instant + minutes * 60_000 }, 0)
  expect(sky(-1).sun.altitudeDeg).toBeGreaterThan(-6)
  expect(cometPosition(mcnaught, sky(1))!.altitudeDeg).toBeLessThan(2)
  const reading = assessComet({
    id: mcnaught.id,
    site,
    terrain,
    conditions: defaultConditions,
    skyUtcMs: instant,
    appearanceUtcMs: instant,
    probe: cometPosition(mcnaught, sky(0))!,
  })!
  expect(reading.contrast).toBe('prominent')
  expect(reading.receivedMagnitude).toBeCloseTo(0.72, 2)
  expect(suggestCometWindow(mcnaught, site, defaultConditions, terrain)).toEqual({
    instant,
    contrast: reading.contrast,
    shortWindow: true,
  })
})

it('starts earlier for comparable light when the peak alone leaves fewer than ten minutes', () => {
  const site = { latitudeDeg: -22, longitudeDeg: 151.5, elevationM: 10 }
  const result = suggestCometWindow(mcnaught, site, defaultConditions, null)!
  // The strongest individual sample is at 09:35. The head falls below
  // 2° between 09:43 and 09:44, leaving only eight full minutes then.
  expect(result.contrast).toBe('prominent')
  expect(result.shortWindow).toBe(false)
  expect(result.instant).toBeGreaterThanOrEqual(Date.parse('2007-01-21T09:30Z'))
  expect(result.instant).toBeLessThanOrEqual(Date.parse('2007-01-21T09:33Z'))
  const later = observeAt({ site, epochUtcMs: result.instant + 10 * 60_000 }, 0)
  expect(cometPosition(mcnaught, later)!.altitudeDeg).toBeGreaterThanOrEqual(2)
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
  const epochUtcMs = suggestCometWindow(
    comet,
    setup.observation.site,
    setup.conditions,
    null,
  )!.instant
  const observation = { site: setup.observation.site, epochUtcMs }
  const { azimuthDeg, altitudeDeg } = cometPosition(comet, observeAt(observation, 0))!
  app.openMap({ ...setup, observation }, undefined, { id: comet.id, azimuthDeg, altitudeDeg })
  await settle()
  expect(app.view).toMatchObject({ fov: 12, azimuth: azimuthDeg, altitude: altitudeDeg })
  expect(app.observationSetup()).toEqual({ ...setup, observation })
  expect(app.nav.selected?.id).toEqual('comet:hale-bopp')
})
