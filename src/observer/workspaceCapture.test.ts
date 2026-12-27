import { afterEach, assert, expect, it, vi } from 'vitest'
import { nextTick } from 'vue'
import {
  beforeMount,
  capture,
  draw,
  jobs,
  readSky,
  render,
  settle,
  start,
} from './observerTestHarness'
import { exampleEntry, examples } from './examples'
import { validateSnapshot } from '../persistence/workspace'
import { resolveScenario } from '../scenarios'
import * as assets from '../renderer/skyAssets'

afterEach(() => vi.restoreAllMocks())

type Observer = Awaited<ReturnType<typeof start>>
async function read(app: Observer) {
  const result = await app.captureWorkspace()
  if (!result.ok) throw Error(result.reason + ' ' + result.message)
  expect(validateSnapshot(result.snapshot)).toEqual({ ok: true, value: result.snapshot })
  expect(resolveScenario(result.snapshot).ok).toBe(false)
  return result.snapshot
}

it('keeps a workspace captured immediately after Pause stable through the next paint', async () => {
  const app = await start()
  await nextTick()
  draw()
  vi.advanceTimersByTime(7)
  app.playing.value = false
  await nextTick()
  const paused = await read(app)
  draw()
  expect(await read(app)).toEqual(paused)
})

it('blocks incomplete observations, inspector transitions and graphics loss', async () => {
  const { ui, surface, initialize } = beforeMount()
  expect(await ui.captureWorkspace()).toMatchObject({ ok: false, reason: 'not-ready' })
  await initialize()
  ui.holdWorkspace(true, 'observation')
  expect(await ui.captureWorkspace()).toMatchObject({ ok: false, reason: 'transition' })
  expect(ui.captureScenario().ok).toBe(true)
  ui.holdWorkspace(false)
  surface.dispatchEvent(new Event('webglcontextlost'))
  expect(await ui.captureWorkspace()).toMatchObject({ ok: false, reason: 'not-ready' })
})
it('keeps the fictional demo outside UTC workspace records', async () => {
  const app = await start(true)
  expect(await app.captureWorkspace()).toMatchObject({ ok: false, reason: 'demo' })
})

it('owns the presented time, selection and camera before lazy validation, without finishing an automatic turn', async () => {
  const app = await start()
  vi.advanceTimersByTime(200)
  draw()
  // The backdrop ticks in whole seconds. The working cursor follows the presented clock.
  const stamp = examples.watch.observation.epochUtcMs + 200
  const target = { azimuth: 89, altitude: 11, fov: 32 }
  app.nav.restore({ previous: target, selected: null, marker: false, framed: false })
  const raf = vi.mocked(requestAnimationFrame)
  const now = performance.now()
  app.nav.back()
  raf.mock.calls.at(-1)![0](now + 72)
  app.nav.guides.planetNames = true
  const view = { ...app.view }
  const go = raf.mock.calls.at(-1)![0]
  const calls = raf.mock.calls.length
  const paints = render.mock.calls.length
  const saved = read(app)
  expect(raf.mock.calls).toHaveLength(calls)
  expect(render.mock.calls).toHaveLength(paints)
  expect(app.nav.canBack).toBe(true)
  expect(app.playing.value).toBe(true)
  app.nav.guides.planetNames = false
  go(now + 900)
  const work = await saved
  expect(work.kind).toBe('observation')
  expect(work.observation).toMatchObject({
    utcMs: stamp,
    view,
    navigation: {
      previousView: target,
      guides: { planetNames: true },
      featured: { id: examples.watch.target.id },
    },
  })
  expect(app.view).toEqual(target)
  expect(work.observation.view).not.toEqual(target)
  expect(Object.isFrozen(work.observation.navigation?.guides)).toBe(true)
  expect(jobs).toHaveLength(0)
})

it('retains a relative opening while working independently before the configured start', async () => {
  const app = await start()
  const sky = capture(app)
  const opening = { ...sky.opening, time: { kind: 'relative', offsetMs: -10500.625 } }
  expect(await app.activateScenario({ ...sky, opening })).toMatchObject({ ok: true })
  app.skip(1)
  app.view.fov = 7
  const work = await read(app)
  expect(work.scenario.opening).toEqual(opening)
  expect(work.observation.utcMs).toBe(sky.sky.epochUtcMs - 9500.625)
  expect(work.observation.earliestUtcMs).toBe(sky.sky.epochUtcMs - 10500.625)
  expect(work.observation.view.fov).toBe(7)
})

it('never flushes pending work or mistakes the previous solution for the request', async () => {
  const app = await start()
  app.playing.value = false
  const ui = app.inspection
  app.inspectEntry(exampleEntry(app.entryWindow.value!.timeline)!)
  await settle()
  ui.experiment({ ...ui.originalTrial!, massMg: 316 })
  await settle()
  const previous = ui.successfulInputs()
  expect(previous.trial?.experiment.massMg).toBe(316)
  ui.experiment({ ...ui.originalTrial!, massMg: 700 })
  const timers = vi.getTimerCount()
  const before = capture(app)
  readSky.mockClear()
  const work = await read(app)
  expect(work.investigation?.flight).toMatchObject({ trial: { massMg: 700 }, previous })
  expect(vi.getTimerCount()).toBe(timers)
  expect(jobs).toHaveLength(0)
  expect(readSky).not.toHaveBeenCalled()
  expect(ui.trialStatus).toBe('calculating')
  await settle('experiment')
  expect(ui.trialStatus).toBe('failed')
  const failed = await read(app)
  expect(failed.investigation?.flight.previous).toEqual(previous)
  expect(failed.investigation?.flight.trial?.massMg).toBe(700)
  expect(ui.trialStatus).toBe('failed')
  expect(jobs).toHaveLength(0)
  expect(capture(app)).toEqual(before)
})

it('keeps both edited meteors and the one-step swap intact even after a landscape return', async () => {
  vi.spyOn(assets, 'loadLandscape').mockImplementation(async (id) => ({
    id,
    image: { close: vi.fn() } as unknown as ImageBitmap,
    mask: { width: 1, height: 1, alpha: Uint8Array.of(0) },
  }))
  const app = await start()
  app.playing.value = false
  const selected = exampleEntry(app.entryWindow.value!.timeline)!
  const other = app.entryWindow.value!.timeline.find((e) => e.id !== selected.id)!
  const ui = app.inspection
  app.inspectEntry(selected)
  await settle()
  ui.experiment({ ...ui.originalTrial!, massMg: 316 })
  await settle()
  app.scenery.switchTo('mountain-valley')
  await nextTick()
  app.exitFlight('return')
  expect(await app.captureWorkspace()).toMatchObject({ ok: false, reason: 'transition' })
  await nextTick()
  const parked = await read(app)
  expect(parked.previous?.flight.landscapeId).toBe('mountain-valley')
  expect(parked.scenario.sky.landscapeId).toBe('open-prairie')
  app.inspectEntry(other)
  await settle()
  ui.experiment({ ...ui.originalTrial!, massMg: 480 })
  await settle()
  const label = app.restoreLabel.value
  const work = await read(app)
  expect(work.previous).toEqual(parked.previous)
  expect(work.investigation?.flight.trial?.massMg).toBe(480)
  expect(work.investigation?.flight.entry.id).toBe(other.id)
  expect(await read(app)).toEqual(work)
  expect(app.restoreLabel.value).toBe(label)
  app.restoreExperiment()
  await settle()
  const swapped = await read(app)
  expect(swapped.previous?.flight.trial?.massMg).toBe(480)
  expect(swapped.investigation?.flight.entry.id).toBe(selected.id)
  expect(swapped.investigation?.flight.trial?.massMg).toBe(316)
})

it('keeps separate Train, Recovery, Flight and Observation cursors and cameras', async () => {
  const app = await start()
  app.launchExample('inspect')
  await settle()
  const ui = app.inspection
  ui.paths = true
  ui.loop = true
  ui.panel = 'after'
  app.view.fov = 13
  app.rate.value = 0.05
  const before = await read(app)
  assert(before.kind === 'flight')
  app.beginTrain()
  app.view.fov = 4
  app.rate.value = 120
  ui.trainTab = 'evolution'
  app.seekFlight(ui.thermal!.endMs + 14312.75)
  const train = await read(app)
  assert(train.kind === 'train')
  expect(train.investigation.train).toMatchObject({
    endOffsetMs: 14312.75,
    tab: 'evolution',
    view: { fov: 4 },
    rate: 120,
  })
  expect(train.investigation.flight).toEqual(before.investigation.flight)
  app.leaveTrain()
  app.beginRecovery()
  app.view.fov = 31
  app.rate.value = 30
  app.recovery.tab = 'response'
  app.seekFlight(ui.thermal!.endMs + 4012.25)
  const recovery = await read(app)
  assert(recovery.kind === 'recovery')
  expect(recovery.investigation.recovery).toMatchObject({
    endOffsetMs: 4012.25,
    tab: 'response',
    view: { fov: 31 },
    rate: 30,
  })
  expect(recovery.investigation.train).toEqual(train.investigation.train)
  expect(recovery.investigation.flight.utcMs).toBe(before.investigation.flight.utcMs)
  expect(recovery.observation).toEqual(before.observation)
  expect(recovery.scenario).toEqual(before.scenario)
  expect(ui.recoveryMode).toBe(true)
  app.leaveRecovery()
  const returned = await read(app)
  expect(returned.investigation?.recovery).toEqual(recovery.investigation.recovery)
  expect(returned.investigation?.train).toEqual(train.investigation.train)
  app.beginTrain()
  const resumed = await read(app)
  assert(resumed.kind === 'train')
  expect(resumed.investigation.train).toEqual(train.investigation.train)
  expect(app.playing.value).toBe(false)
  expect(ui.trainReopen).toBe(true)
})

it.each([
  'watch',
  'watchPerseids',
  'moonlit',
  'sky',
  'galaxy',
  'landscapes',
  'inspect',
  'inspectPerseid',
  'fireball',
  'train',
  'split',
  'erosion',
] as const)('captures the ready %s example independently of its origin', async (id) => {
  const app = await start()
  app.launchExample(id)
  await settle()
  const before = capture(app)
  const snapshot = await read(app)
  expect(snapshot.scenario).toEqual(before)
  expect(snapshot.observation.utcMs).toBe(
    before.opening.time.kind === 'absolute' ? before.opening.time.utcMs : 0,
  )
  expect(snapshot.previous).toBeNull()
  expect(app.example.value).toBe(id)
  expect(capture(app)).toEqual(before)
})

it('returns an unavailable result rather than publishing partial inputs if the validator cannot load', async () => {
  const app = await start()
  const before = capture(app)
  vi.doMock('../persistence/workspace', () => {
    throw Error('Unreachable validator')
  })
  try {
    expect(await app.captureWorkspace()).toMatchObject({ ok: false, reason: 'unavailable' })
    expect(capture(app)).toEqual(before)
    expect(app.playing.value).toBe(true)
  } finally {
    vi.doUnmock('../persistence/workspace')
  }
  expect((await read(app)).scenario).toEqual(before)
})
