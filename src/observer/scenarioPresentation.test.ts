import { auroraDisplay } from '../renderer/aurora'
import { afterEach, expect, it, vi } from 'vitest'
import { capture, draw as renderFrame, settle, start } from './observerTestHarness'
import * as renderer from '../renderer/renderer'
import * as starPreferences from './useStars'

afterEach(() => vi.restoreAllMocks())

async function setup() {
  const shared = vi.spyOn(starPreferences, 'provideStars')
  const build = vi.spyOn(renderer, 'createRenderer')
  const app = await start()
  const stars = shared.mock.results[0]!.value as ReturnType<typeof starPreferences.provideStars>
  const sky = await build.mock.results[0]!.value
  const draw = vi.spyOn(sky, 'setSceneTime')
  const base = capture(app)
  const scenario = {
    ...base,
    presentation: {
      ...base.presentation,
      appearance: 'detailed',
      milkyWay: false,
      planets: false,
      twinkling: true,
      grassMotion: true,
    },
    opening: {
      ...base.opening,
      time: { kind: 'relative', offsetMs: 100.25 },
      view: { azimuth: 150, altitude: 55, fov: 37 },
    },
  }
  return { app, stars, draw, scenario }
}

it('uses local motion choices on the opening frame without changing the creator’s suggestions', async () => {
  const { app, stars, draw, scenario } = await setup()
  stars.twinkling = false
  app.scenery.setGrassMotion(false)
  expect(await app.activateScenario(scenario)).toMatchObject({ ok: true })
  expect(draw).toHaveBeenNthCalledWith(
    1,
    scenario.sky.epochUtcMs + 100.25,
    1,
    expect.objectContaining({ twinkling: false }),
    false,
    null,
    scenario.opening.autoplay,
  )
  expect(stars.twinkling).toBe(false)
  expect(app.scenery.grassMotion).toBe(false)
  expect(capture(app)).toEqual(scenario)

  stars.twinkling = true
  stars.twinkling = false
  app.scenery.setGrassMotion(true)
  app.scenery.setGrassMotion(false)
  expect(capture(app).presentation).toMatchObject({ twinkling: false, grassMotion: false })
  expect(scenario.presentation).toMatchObject({ twinkling: true, grassMotion: true })
})

it('respects reduced motion immediately and restores suggested motion if the preference changes', async () => {
  const media = Object.assign(new EventTarget(), { matches: true })
  vi.stubGlobal('matchMedia', () => media)
  const { app, stars, draw, scenario } = await setup()
  expect(await app.activateScenario(scenario)).toMatchObject({ ok: true })
  expect(draw).toHaveBeenNthCalledWith(
    1,
    scenario.sky.epochUtcMs + 100.25,
    1,
    expect.objectContaining({ twinkling: false }),
    false,
    null,
    scenario.opening.autoplay,
  )
  expect(stars.twinkling).toBe(false)
  expect(app.scenery.grassMotion).toBe(false)
  expect(capture(app)).toEqual(scenario)
  media.matches = false
  media.dispatchEvent(new Event('change'))
  expect(stars.twinkling).toBe(true)
  expect(app.scenery.grassMotion).toBe(true)
  expect(capture(app)).toEqual(scenario)
})

it('restores the chosen opening and presentation after a guide, then releases them on custom restart', async () => {
  const { app, stars, scenario } = await setup()
  const expected = structuredClone(scenario)
  expect(await app.activateScenario(scenario)).toMatchObject({ ok: true })
  scenario.opening.view.fov = 27
  scenario.opening.time.offsetMs = 500
  scenario.presentation.grassMotion = false
  app.view.azimuth = 62
  app.skip(10)
  const parked = { ...app.view }
  app.launchExample('galaxy')
  await settle()
  expect(stars.milkyWay).toBe(true)
  expect(app.scenarioOpening.value).toBeNull()
  expect(capture(app).presentation.grassMotion).toBeNull()
  app.leaveExample()
  await settle()
  expect(app.view).toEqual(parked)
  expect(app.scenarioOpening.value).toEqual(expected.opening)
  expect(capture(app)).toEqual(expected)
  expect(app.scenery.grassMotion).toBe(true)

  app.openMap(app.observationSetup())
  await settle()
  expect(app.scenarioOpening.value).toBeNull()
  expect(app.scenery.grassMotion).toBe(false)
  expect(capture(app)).toMatchObject({
    presentation: { grassMotion: null, twinkling: null },
    opening: { time: { kind: 'absolute', utcMs: scenario.sky.epochUtcMs }, view: app.view },
  })
})

it('uses the same private aurora for the opening and live sky without changing the saved scenario', async () => {
  const { app, draw, scenario } = await setup()
  app.aurora.value = auroraDisplay({
    revision: 1,
    seed: 222,
    placement: { kind: 'oval' },
    form: 'curtain',
    kp: 3,
    brightness: 1,
    activity: 1,
    motion: 1,
    quality: 'standard',
  })
  expect(await app.activateScenario(scenario)).toMatchObject({ ok: true })
  expect(draw.mock.calls[0]![4]).toBe(app.aurora.value)
  renderFrame()
  expect(draw.mock.calls.at(-1)![4]).toBe(app.aurora.value)
  expect(capture(app)).toEqual(scenario)
  app.aurora.value = null
  await settle()
  renderFrame()
  expect(draw.mock.calls.at(-1)![4]).toBeNull()
  expect(capture(app)).toEqual(scenario)
})
