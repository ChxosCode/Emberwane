import { afterEach, expect, it, vi } from 'vitest'
import {
  capture,
  draw,
  readSky,
  render,
  settle,
  start,
  verifyOpeningFrame,
} from './observerTestHarness'
import { changedSky } from './scenarioLinks'
import { watchCheckpointEdits } from './checkpointSignals'
import * as production from '../renderer/clouds/production'
import { generatedFlight } from '../../tools/visual/clouds/d2Flash'
import { motionSolution, solveMotion } from '../simulation/solutions'
import { defaultClouds } from '../simulation/clouds/config'
import { createScenario } from '../scenarios'
import { guideScenario } from '../../e2e/fixtures/guideScenario'
import { movement } from '../simulation/clouds/weather'

afterEach(() => vi.restoreAllMocks())

it('keeps privately parked weather, visitor state, the opening and deterministic wind separate', async () => {
  const app = await start()
  app.playing.value = false
  await settle()
  const first = capture(app)
  const pinned = app.featured.value?.entry.id
  const edits = vi.fn()
  const watcher = watchCheckpointEdits(app, edits, () => {})
  await app.clouds.change('on')
  await settle()
  expect(app.clouds.label).toBe('Scattered')
  expect(edits).toHaveBeenCalledOnce()
  const sky = capture(app)
  expect(sky.formatVersion).toBe(8)
  expect(sky.sky.lunarEclipses).toBe(1)
  expect(sky.sky).toEqual(first.sky)
  expect(sky.opening).toEqual(first.opening)
  expect(changedSky(app.links.current.value, sky)).toBe(true)
  expect(app.observing.value.weather?.artistic).toBe('evolved')
  expect(structuredClone(app.observing.value.weather)).toEqual(app.clouds.field)
  const time = 27.125
  app.seekFlight(sky.sky.epochUtcMs + time * 1000)
  draw()
  expect(app.currentOptics()?.clouds?.utcMs).toBe(sky.sky.epochUtcMs + time * 1000)
  const pose = movement(app.clouds.field!.low, time)
  await app.clouds.change('heavy')
  expect(movement(app.clouds.field!.low, time)).toEqual(pose)
  expect(app.featured.value?.entry.id).toBe(pinned)
  const customized = capture(app)
  await app.clouds.change('off')
  expect(app.observing.value.weather).toBeUndefined()
  expect(capture(app).clouds).toEqual({ ...customized.clouds, enabled: false })
  await app.clouds.change('on')
  app.launchExample('galaxy')
  await settle()
  expect(capture(app).clouds).toBeUndefined()
  app.leaveExample()
  await settle()
  expect(capture(app).clouds).toEqual(customized.clouds)
  await app.clouds.change('reset')
  expect(capture(app).formatVersion).toBe(8)
  expect(capture(app).clouds).toBeUndefined()
  expect(changedSky(app.links.current.value, capture(app))).toBe(false)
  watcher.stop()
})

it('cancels delayed preparation, rejects a failed frame, and retries without losing the previous sky', async () => {
  const app = await start()
  app.playing.value = false
  await settle()
  const saved = capture(app)
  let resolve!: () => void
  const wait = new Promise<void>((r) => {
    resolve = r
  })
  const prepare = vi.spyOn(production, 'prepareCloudRenderer').mockReturnValueOnce(wait)
  const started = app.clouds.change('on')
  expect(app.captureScenario()).toMatchObject({ ok: false, reason: 'transition' })
  app.clouds.cancel()
  resolve()
  await started
  expect(capture(app)).toEqual(saved)
  prepare.mockRejectedValueOnce(Error('offline'))
  await app.clouds.change('on')
  expect(app.clouds.error).toBeTruthy()
  expect(capture(app)).toEqual(saved)
  verifyOpeningFrame.mockImplementationOnce(() => {
    throw Error('Allocation failure')
  })
  await app.clouds.retry()
  expect(app.clouds.error).toBeTruthy()
  expect(capture(app)).toEqual(saved)
  await app.clouds.retry()
  expect(app.clouds.error).toBe('')
  expect(app.clouds.field?.artistic).toBe('evolved')
})

it('preserves legacy atmospheric skies and rejects a cloudy opening when preparation fails', async () => {
  const app = await start()
  const legacy = guideScenario()
  expect((await app.activateScenario(legacy)).ok).toBe(true)
  await app.clouds.change('on')
  expect(capture(app)).toStrictEqual(legacy)
  const result = createScenario({
    sky: { ...legacy.sky, atmosphere: 2 },
    opening: legacy.opening,
    presentation: legacy.presentation,
    clouds: { ...defaultClouds(), enabled: true },
  })
  if (!result.ok) throw Error('Fixture invalid')
  vi.spyOn(production, 'prepareCloudRenderer').mockRejectedValueOnce(Error('offline'))
  expect(await app.activateScenario(result.scenario)).toMatchObject({ ok: false, reason: 'failed' })
  expect(capture(app)).toStrictEqual(legacy)
  expect((await app.activateScenario(result.scenario)).ok).toBe(true)
  expect(capture(app)).toStrictEqual(result.scenario)
})

it('only configured observations light eligible generated Thermal meteors, including while Off', async () => {
  const app = await start()
  app.playing.value = false
  const meteor = motionSolution(solveMotion(generatedFlight().entry, 'thermal'))
  app.inspection.skyModel = 'thermal'
  readSky.mockReturnValue([meteor])
  app.seekFlight(meteor.peakMs)
  await settle()
  const latest = () => render.mock.calls.at(-1)!
  expect(latest()[3]).toBeNull()
  await app.clouds.change('on')
  expect(latest()[3]).toBeTruthy()
  expect(latest()[6]).toBeTruthy()
  const sample = latest()[3]
  const field = sample.rgba.slice()
  app.view.azimuth += 90
  await settle()
  expect(latest()[3]).toBe(sample)
  await app.clouds.change('off')
  expect(latest()[3].rgba).toEqual(field)
  expect(latest()[6]).toBeNull()
  app.environmentalFlashes.value = false
  await settle()
  expect(latest()[3]).toBeNull()
  expect(latest()[4]).toBeNull()
  app.environmentalFlashes.value = true
  await app.clouds.change('reset')
  expect(latest()[3]).toBeNull()
})
