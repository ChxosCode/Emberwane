import { afterEach, expect, it, vi } from 'vitest'
import {
  beforeMount,
  capture,
  draw,
  render,
  setView,
  settle,
  stageLandscape,
  start,
  verifyOpeningFrame,
} from './observerTestHarness'
import { nextTick } from 'vue'
import * as assets from '../renderer/skyAssets'
import { createScenario, type Scenario } from '../scenarios'
import { examples, exampleEntry } from './examples'
import { clearHorizon } from '../landscapes/obstruction'
import * as coverage from './scenarioCoverage'

afterEach(() => vi.restoreAllMocks())

function destination(
  current: Scenario,
  landscapeId: Scenario['sky']['landscapeId'] = 'open-prairie',
  model: Scenario['sky']['model'] = 'empirical',
) {
  const per = examples.watchPerseids
  const created = createScenario({
    sky: {
      ...current.sky,
      ...per.observation,
      shower: { id: 'PER', version: 1 },
      seed: per.seed,
      model,
      minimumMg: 0.022,
      landscapeId,
      conditions: { ...current.sky.conditions, azimuthDeg: 180, observerSeed: 92, limit: 0 },
    },
    presentation: {
      ...current.presentation,
      entries: true,
      flights: true,
      spectral: true,
      enhanced: true,
      optics: 'reference',
    },
    opening: {
      time: { kind: 'relative', offsetMs: 7000.25 },
      view: { azimuth: 34, altitude: 79, fov: 22 },
      autoplay: false,
      rate: 60,
    },
  })
  if (!created.ok) throw Error(JSON.stringify(created.issues))
  return created.scenario
}

function panorama(id: assets.LandscapeAssets['id'] = 'mountain-valley') {
  const close = vi.fn()
  return { id, image: { close } as unknown as ImageBitmap, mask: clearHorizon, close }
}
function delayedLandscape() {
  let respond!: (value: assets.LandscapeAssets) => void
  const load = vi.spyOn(assets, 'loadLandscape').mockImplementation(
    () =>
      new Promise((resolve) => {
        respond = resolve
      }),
  )
  return { load, finish: (value: assets.LandscapeAssets) => respond(value) }
}

it('opens a captured Geminid and Perseid in either direction and retains the opening independently of the live cursor', async () => {
  const app = await start()
  const first = capture(app)
  const second = destination(first)
  const startMs = second.sky.epochUtcMs
  const before = app.observationRevision.value
  expect(await app.activateScenario(second)).toMatchObject({ ok: true })
  expect(verifyOpeningFrame).toHaveBeenCalledOnce()
  expect(app.observationRevision.value).toBe(before + 1)
  expect(app.snapshot.value?.shower.id).toBe('PER')
  expect(app.snapshot.value?.utcMs).toBe(startMs + 7000)
  expect(
    app.entryWindow.value?.timeline.some((e) => e.id === examples.watchPerseids.target.id),
  ).toBe(true)
  expect(app.view).toEqual(second.opening.view)
  expect(app.playing.value).toBe(false)
  expect(app.rate.value).toBe(60)
  expect(app.featured.value).toBeNull()
  expect(app.inspection.selected).toBeNull()
  expect(setView.mock.calls.at(-1)![0]).toEqual(second.opening.view)
  expect(render.mock.calls.at(-1)![1]).toMatchObject({
    utcMs: startMs + 7000.25,
    enhanced: true,
    appearance: { optics: 'reference' },
  })
  expect(capture(app)).toStrictEqual(second)
  app.view.azimuth = 290
  app.skip(10)
  expect(capture(app)).toStrictEqual(second)
  expect(await app.activateScenario(first)).toMatchObject({ ok: true })
  expect(app.featured.value).toBeNull()
  expect(capture(app)).toStrictEqual(first)
  expect(app.snapshot.value?.shower.id).toBe('GEM')
})

it('opens before the configured start and can revisit that instant after crossing the start', async () => {
  const app = await start()
  const original = capture(app)
  const epoch = original.sky.epochUtcMs
  const earlier = {
    ...original,
    opening: { ...original.opening, time: { kind: 'absolute', utcMs: epoch - 10_932.125 } },
  }
  expect(await app.activateScenario(earlier)).toMatchObject({ ok: true })
  expect(app.entryWindow.value?.earliestUtcMs).toBe(Date.UTC(1900, 0, 1))
  expect(app.observationSetup().observation.epochUtcMs).toBe(epoch)
  app.skip(12)
  app.skip(-20)
  expect(app.entryWindow.value?.utcMs).toBe(Math.floor(epoch - 18_932.125))
  expect(capture(app)).toEqual(earlier)
})

it('freezes the visible frame through a pending request and ignores late completion after cancel', async () => {
  const app = await start()
  app.rate.value = 60
  await nextTick()
  vi.advanceTimersByTime(50)
  draw()
  const prior = capture(app)
  const next = destination(prior, 'mountain-valley')
  const { load, finish } = delayedLandscape()
  const navigation = app.inspection.navigationRevision
  const pending = app.activateScenario(next)
  expect(app.activation.value).toBe('preparing')
  expect(app.inspection.navigationRevision).toBeGreaterThan(navigation)
  app.inspectEntry(exampleEntry(app.entryWindow.value!.timeline)!)
  app.launchExample('watchPerseids')
  expect(app.inspection.inspecting).toBe(false)
  expect(app.example.value).toBeNull()
  expect(app.captureScenario()).toMatchObject({ ok: false, reason: 'transition' })
  expect(await app.activateScenario(prior)).toMatchObject({ ok: false, reason: 'unavailable' })
  vi.advanceTimersByTime(3000)
  draw()
  expect(app.snapshot.value?.utcMs).toBe(prior.sky.epochUtcMs + 3000)
  app.cancelActivation()
  expect(await pending).toMatchObject({ ok: false, reason: 'canceled' })
  expect(load.mock.calls[0]![1].aborted).toBe(true)
  expect(capture(app)).toStrictEqual(prior)
  expect(app.playing.value).toBe(true)
  expect(app.rate.value).toBe(60)
  vi.advanceTimersByTime(100)
  draw()
  expect(app.snapshot.value?.utcMs).toBe(prior.sky.epochUtcMs + 9000)
  const late = panorama()
  finish(late)
  await settle()
  expect(late.close).toHaveBeenCalledOnce()
  expect(stageLandscape).not.toHaveBeenCalled()
  expect(app.scenery.id).toBe('open-prairie')
})

it('uses the exact opening before autoplay and respects an independent hold', async () => {
  const app = await start()
  const next = destination(capture(app), 'mountain-valley')
  const { finish } = delayedLandscape()
  app.holdCamera(true)
  const pending = app.activateScenario({
    ...next,
    opening: { ...next.opening, autoplay: true, rate: 1 },
  })
  vi.advanceTimersByTime(3210)
  const image = panorama()
  finish(image)
  expect(await pending).toMatchObject({ ok: true })
  const at = next.sky.epochUtcMs + 7000.25
  expect(render.mock.calls.at(-1)![1].utcMs).toBe(at)
  expect(image.close).not.toHaveBeenCalled()
  const swap = stageLandscape.mock.results[0]!.value
  expect(swap.commit).toHaveBeenCalledOnce()
  expect(swap.rollback).not.toHaveBeenCalled()
  expect(app.scenery.id).toBe('mountain-valley')
  vi.advanceTimersByTime(5000)
  draw()
  expect(render.mock.calls.at(-1)![1].utcMs).toBe(at)
  app.holdCamera(false)
  vi.advanceTimersByTime(2000)
  draw()
  expect(render.mock.calls.at(-1)![1].utcMs).toBe(at + 2000)
})

it('protects private work behind a guide on rejection, declined confirmation and failed first presentation', async () => {
  const app = await start()
  app.playing.value = false
  app.inspectEntry(exampleEntry(app.entryWindow.value!.timeline)!)
  await settle()
  app.inspection.experiment({ ...app.inspection.originalTrial!, massMg: 316 })
  await settle()
  app.exitFlight('return')
  expect(app.canRestore.value).toBe(true)
  app.launchExample('moonlit')
  await settle()
  const guide = capture(app)
  const next = destination(guide, 'mountain-valley')
  const prior = app.visitOrigin.value
  const image = panorama()
  const load = vi.spyOn(assets, 'loadLandscape').mockResolvedValue(image)
  expect(await app.activateScenario({ ...next, formatVersion: 100 })).toMatchObject({
    ok: false,
    reason: 'invalid',
  })
  expect(app.confirmation.value).toBeNull()
  const declined = app.activateScenario(next)
  expect(app.confirmation.value?.detail).toContain('previous observation')
  app.resolveConfirmation(false)
  expect(await declined).toMatchObject({ ok: false, reason: 'canceled' })
  expect(load).not.toHaveBeenCalled()
  expect(capture(app)).toStrictEqual(guide)
  const canceled = app.activateScenario(next)
  app.cancelActivation()
  expect(await canceled).toMatchObject({ ok: false, reason: 'canceled' })
  expect(app.confirmation.value).toBeNull()
  verifyOpeningFrame.mockImplementationOnce(() => {
    throw Error('Opening draw failed')
  })
  const opening = app.activateScenario(next)
  app.resolveConfirmation(true)
  expect(await opening).toMatchObject({ ok: false, reason: 'failed' })
  expect(load).toHaveBeenCalledOnce()
  expect(image.close).toHaveBeenCalledOnce()
  const swap = stageLandscape.mock.results[0]!.value
  expect(swap.rollback).toHaveBeenCalledOnce()
  expect(swap.commit).not.toHaveBeenCalled()
  expect(app.example.value).toBe('moonlit')
  expect(app.visitOrigin.value).toEqual(prior)
  expect(capture(app)).toStrictEqual(guide)
  app.leaveExample()
  await settle()
  expect(app.canRestore.value).toBe(true)
  app.restoreExperiment()
  await settle()
  expect(app.inspection.trial?.massMg).toBe(316)
  app.exitFlight('return')
  const success = app.activateScenario(destination(capture(app)))
  app.resolveConfirmation(true)
  expect(await success).toMatchObject({ ok: true })
  expect(app.canRestore.value).toBe(false)
})

it('retains the current observation when coverage fails or a landscape has no mask', async () => {
  const app = await start()
  const prior = capture(app)
  const load = vi.spyOn(assets, 'loadLandscape')
  const broken = panorama()
  load.mockResolvedValueOnce({ ...broken, mask: null })
  expect(await app.activateScenario(destination(prior, 'mountain-valley'))).toMatchObject({
    ok: false,
    reason: 'failed',
  })
  expect(broken.close).toHaveBeenCalledOnce()
  const valid = panorama()
  load.mockResolvedValueOnce(valid)
  vi.spyOn(coverage, 'prepareScenarioCoverage').mockRejectedValueOnce(Error('interrupted'))
  expect(
    await app.activateScenario(destination(prior, 'mountain-valley', 'thermal')),
  ).toMatchObject({ ok: false, reason: 'failed' })
  expect(valid.close).toHaveBeenCalledOnce()
  expect(stageLandscape).not.toHaveBeenCalled()
  expect(capture(app)).toStrictEqual(prior)
})

it('reports graphics failure during confirmation without consuming the parked experiment', async () => {
  const { ui, surface, initialize } = beforeMount()
  await initialize()
  ui.playing.value = false
  ui.inspectEntry(exampleEntry(ui.entryWindow.value!.timeline)!)
  await settle()
  ui.inspection.experiment({ ...ui.inspection.originalTrial!, massMg: 316 })
  await settle()
  ui.exitFlight('return')
  const first = capture(ui)
  const request = ui.activateScenario(destination(first))
  expect(ui.confirmation.value).not.toBeNull()
  surface.dispatchEvent(new Event('webglcontextlost'))
  expect(await request).toMatchObject({ ok: false, reason: 'failed' })
  expect(ui.confirmation.value).toBeNull()
  surface.dispatchEvent(new Event('webglcontextrestored'))
  await nextTick()
  draw()
  expect(ui.canRestore.value).toBe(true)
  expect(capture(ui)).toStrictEqual(first)
})

it('uses the retained sky after context loss during a pending load', async () => {
  const { ui, surface, initialize } = beforeMount()
  await initialize()
  const prior = capture(ui)
  const { finish } = delayedLandscape()
  const pending = ui.activateScenario(destination(prior, 'mountain-valley'))
  surface.dispatchEvent(new Event('webglcontextlost'))
  expect(await pending).toMatchObject({ ok: false, reason: 'failed' })
  const stale = panorama()
  finish(stale)
  await settle()
  expect(stale.close).toHaveBeenCalledOnce()
  surface.dispatchEvent(new Event('webglcontextrestored'))
  await nextTick()
  draw()
  expect(capture(ui)).toStrictEqual(prior)
})

it('replaces a ready guided sky without leaving a hidden return destination', async () => {
  const app = await start()
  const first = capture(app)
  app.launchExample('watchPerseids')
  expect(await app.activateScenario(first)).toMatchObject({ reason: 'unavailable' })
  await settle()
  expect(await app.activateScenario(first)).toMatchObject({ ok: true })
  expect(app.example.value).toBeNull()
  expect(app.visitOrigin.value).toBeNull()
  expect(app.featured.value).toBeNull()
  expect(app.lastViewed.value).toBeNull()
  app.leaveExample()
  expect(capture(app)).toStrictEqual(first)
})

it('declines demo and study sources before touching the destination', async () => {
  const app = await start()
  const first = capture(app)
  app.launchExample('demo')
  await settle()
  expect(await app.activateScenario(first)).toMatchObject({ reason: 'unavailable' })
  app.leaveExample()
  await settle()
  app.inspectEntry(exampleEntry(app.entryWindow.value!.timeline)!)
  await settle()
  expect(await app.activateScenario(first)).toMatchObject({ reason: 'unavailable' })
  app.inspection.activate('thermal')
  app.beginTrain()
  expect(app.inspection.trainMode).toBe(true)
  expect(await app.activateScenario(first)).toMatchObject({ reason: 'unavailable' })
  app.leaveTrain()
  app.beginRecovery()
  expect(await app.activateScenario(first)).toMatchObject({ reason: 'unavailable' })
  expect(app.inspection.recoveryMode).toBe(true)
})
