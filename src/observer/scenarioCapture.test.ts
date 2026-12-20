import { afterEach, expect, it, vi } from 'vitest'
import {
  beforeMount,
  capture,
  draw,
  jobs,
  readSky,
  setView,
  settle,
  start,
} from './observerTestHarness'
import { nextTick } from 'vue'
import * as assets from '../renderer/skyAssets'
import { resolveScenario, type ScenarioOpening } from '../scenarios'
import { testShower } from '../simulation/showers/fixture'
import { geminidShower } from '../simulation/showers'
import { examples, exampleEntry } from './examples'
import { setupDraft } from './setupDraft'
import * as starPreferences from './useStars'
import { useWorkspaceModules } from './useWorkspaceModules'

afterEach(() => vi.restoreAllMocks())

function mockLandscapes() {
  return vi.spyOn(assets, 'loadLandscape').mockImplementation(async (id) => ({
    id,
    image: { close: vi.fn() } as unknown as ImageBitmap,
    mask: { width: 1, height: 1, alpha: Uint8Array.of(0) },
  }))
}

it('requires a ready observation, including after losing the graphics context', async () => {
  const { ui, surface, initialize } = beforeMount()
  expect(ui.captureScenario()).toMatchObject({ ok: false, reason: 'not-ready' })
  await initialize()
  const first = capture(ui)
  surface.dispatchEvent(new Event('webglcontextlost'))
  expect(ui.captureScenario()).toMatchObject({ ok: false, reason: 'not-ready' })
  surface.dispatchEvent(new Event('webglcontextrestored'))
  await nextTick()
  draw()
  expect(capture(ui)).toStrictEqual(first)
})

it.each(['watch', 'watchPerseids'] as const)(
  'captures the presented %s instant independently of the running clock',
  async (id) => {
    const app = await start()
    app.launchExample(id)
    await settle()
    const guide = examples[id]
    const revision = app.observationRevision.value
    vi.advanceTimersByTime(250)
    draw()
    // There has been no new frame since +250 ms.
    vi.advanceTimersByTime(17)
    const scenario = capture(app)
    expect(scenario.opening).toStrictEqual({
      time: { kind: 'absolute', utcMs: guide.observation.epochUtcMs + 250 },
      rate: 1,
      autoplay: false,
      view: guide.view,
    })
    expect(scenario.sky).toMatchObject({
      epochUtcMs: guide.observation.epochUtcMs,
      site: guide.observation.site,
      shower: { id: guide.shower.id, version: guide.shower.version },
      conditions: { azimuthDeg: guide.observerAzimuthDeg },
      seed: guide.seed,
    })
    expect(app.playing.value).toBe(true)
    expect(app.observationRevision.value).toBe(revision)
    vi.advanceTimersByTime(733)
    draw()
    expect(app.snapshot.value?.utcMs).toBe(guide.observation.epochUtcMs + 1000)
    app.conditions.value = { ...app.conditions.value, observerSeed: 999 }
    app.view.azimuth = 47
    app.leaveExample()
    expect(scenario.sky.conditions.observerSeed).toBe(1)
    expect(scenario.opening.view).toEqual(guide.view)
    const replay = resolveScenario(scenario)
    expect(replay).toMatchObject({
      ok: true,
      resolved: { openingUtcMs: guide.observation.epochUtcMs + 250 },
    })
  },
)

it('reads the intermediate camera without finishing, canceling or rescheduling its return', async () => {
  const app = await start()
  app.playing.value = false
  await settle()
  const target = { azimuth: 75, altitude: 30, fov: 40 }
  app.nav.restore({ previous: target, selected: null, marker: false, framed: false })
  const raf = vi.mocked(requestAnimationFrame)
  const started = performance.now()
  app.nav.back()
  raf.mock.calls.at(-1)![0](started + 125)
  const middle = { ...app.view }
  expect(middle).not.toEqual(examples.watch.view)
  expect(middle).not.toEqual(target)
  const arrive = raf.mock.calls.at(-1)![0]
  const requests = raf.mock.calls.length
  const cancellations = vi.mocked(cancelAnimationFrame).mock.calls.length
  expect(capture(app).opening.view).toEqual(middle)
  expect(app.view).toEqual(middle)
  expect(app.nav.canBack).toBe(true)
  expect(raf).toHaveBeenCalledTimes(requests)
  expect(cancelAnimationFrame).toHaveBeenCalledTimes(cancellations)
  arrive(started + 800)
  expect(app.view).toEqual(target)
  expect(app.nav.canBack).toBe(false)
})

it('preserves a supplied opening without adopting its camera, autoplay or speed', async () => {
  const app = await start()
  app.playing.value = false
  await settle()
  const first = capture(app)
  const chosen: ScenarioOpening = {
    time: { kind: 'relative', offsetMs: -450.5 },
    view: { azimuth: 0, altitude: 90, fov: 15 },
    rate: 0.5,
    autoplay: true,
  }
  vi.mocked(requestAnimationFrame).mockClear()
  setView.mockClear()
  expect(app.captureScenario(chosen)).toMatchObject({ ok: true, scenario: { opening: chosen } })
  expect(app.captureScenario({ ...chosen, rate: -1 })).toMatchObject({
    ok: false,
    reason: 'invalid',
    issues: [{ path: 'opening.rate' }],
  })
  await nextTick()
  expect(capture(app)).toStrictEqual(first)
  expect(app.playing.value).toBe(false)
  expect(requestAnimationFrame).not.toHaveBeenCalled()
  expect(setView).not.toHaveBeenCalled()
  expect(readSky).not.toHaveBeenCalled()
  expect(jobs).toHaveLength(0)
})

it('keeps committed physical and display choices separate from a new settings draft', async () => {
  const app = await start()
  const setup = app.observationSetup()
  app.openMap({
    ...setup,
    seed: 0,
    model: 'classical',
    profile: 'mixture',
    structure: 'erosion',
    minimumMg: 10,
    conditions: { ...setup.conditions, limit: 0, observerSeed: 9, azimuthDeg: 250 },
    entries: true,
    flights: false,
    paths: true,
    enhanced: true,
    spectral: true,
    optics: 'reference',
  })
  app.holdSettings(true)
  const draft = setupDraft(app.observationSetup())
  draft.location.latitudeDeg = 80
  draft.options.conditions.limit = null
  draft.options.seed = 888
  draft.current.profile = 'reference'
  const saved = capture(app)
  expect(saved.sky).toMatchObject({
    site: setup.observation.site,
    seed: 0,
    model: 'classical',
    profile: 'mixture',
    structure: 'erosion',
    minimumMg: 10,
    conditions: { limit: 0, observerSeed: 9, azimuthDeg: 250 },
  })
  expect(saved.presentation).toMatchObject({
    entries: true,
    flights: false,
    paths: true,
    enhanced: true,
    spectral: true,
    optics: 'reference',
  })
  expect(draft.options.seed).toBe(888)
  app.holdSettings(false)
  expect(capture(app)).toStrictEqual(saved)
})

it('captures shared display choices over the parked sky through a landscape study', async () => {
  mockLandscapes()
  const shared = vi.spyOn(starPreferences, 'provideStars')
  const app = await start()
  const stars = shared.mock.results[0]!.value as ReturnType<typeof starPreferences.provideStars>
  app.playing.value = false
  await settle()
  const original = capture(app)
  expect(original.presentation).toMatchObject({ twinkling: null, grassMotion: null })
  app.inspectEntry(exampleEntry(app.entryWindow.value!.timeline)!)
  await settle()
  app.scenery.switchTo('mountain-valley')
  await nextTick()
  expect(app.scenery.id).toBe('mountain-valley')
  app.scenery.setGrassMotion(true)
  expect(app.scenery.grassMotion).toBe(false)
  Object.assign(stars, {
    appearance: 'detailed',
    milkyWay: false,
    planets: false,
    twinkling: false,
  })
  const study = capture(app)
  expect(study).toStrictEqual({
    ...original,
    presentation: {
      ...original.presentation,
      appearance: 'detailed',
      milkyWay: false,
      planets: false,
      twinkling: false,
      grassMotion: true,
    },
  })
  expect(app.inspection.inspecting).toBe(true)
  app.exitFlight('return')
  expect(app.captureScenario()).toMatchObject({ ok: false, reason: 'transition' })
  await nextTick()
  expect(capture(app)).toStrictEqual(study)
  expect(app.scenery.grassMotion).toBe(true)
})

it('blocks pending and failed landscape changes but allows quality changes on the same sky', async () => {
  const load = mockLandscapes()
  const app = await start()
  const initial = capture(app)
  load.mockRejectedValueOnce(Error('missing panorama'))
  app.scenery.switchTo('mountain-valley')
  expect(app.scenery.pending).toBe('mountain-valley')
  expect(app.captureScenario()).toMatchObject({ ok: false, reason: 'transition' })
  await nextTick()
  expect(app.scenery.failure).toBe('mountain-valley')
  expect(app.captureScenario()).toMatchObject({ ok: false, reason: 'transition' })
  expect(load).toHaveBeenCalledOnce()
  app.scenery.cancel()
  expect(capture(app)).toEqual(initial)
  app.scenery.setQuality('compact')
  expect(app.scenery.qualityChange).toBe(true)
  expect(capture(app)).toEqual(initial)
  await nextTick()
  expect(app.scenery.activeQuality).toBe('compact')
  expect(capture(app)).toEqual(initial)
  app.scenery.switchTo('mountain-valley')
  await nextTick()
  expect(capture(app).sky.landscapeId).toBe('mountain-valley')
})

it('keeps a failed guided module unavailable across retries until the visit is canceled', async () => {
  // The guided simulation can be ready before its controls arrive.
  vi.doMock('../components/FlightInspector.vue', () => ({ default: null }))
  const app = await start()
  const original = capture(app)
  const workspace = useWorkspaceModules(
    app.inspection,
    app.holdWorkspace,
    () => app.exampleStatus.value === 'loading',
  )
  try {
    app.launchExample('inspect')
    await settle()
    await vi.dynamicImportSettled()
    expect(app.exampleStatus.value).toBe('ready')
    expect(workspace.pending.value).toMatchObject({ from: 'guided', failed: true })
    expect(app.captureScenario()).toMatchObject({ ok: false, reason: 'transition' })
    workspace.retry()
    expect(app.captureScenario()).toMatchObject({ ok: false, reason: 'transition' })
    await vi.dynamicImportSettled()
    expect(workspace.pending.value).toMatchObject({ from: 'guided', failures: 2 })
    app.leaveExample()
    await settle()
    expect(workspace.pending.value).toBeNull()
    expect(capture(app)).toStrictEqual(original)
  } finally {
    vi.doUnmock('../components/FlightInspector.vue')
  }
})

it.each([
  { shower: testShower, code: 'unknown-resource', path: 'sky.shower.id' },
  {
    shower: { ...geminidShower, calibrationVersion: 2 },
    code: 'incompatible-revision',
    path: 'compatibility.calibrationVersion',
  },
  {
    shower: { ...geminidShower, defaults: { ...geminidShower.defaults, minimumMg: 10 } },
    code: 'incompatible-revision',
    path: 'sky.shower',
  },
])(
  'rejects an injected shower with incompatible inputs at $path',
  async ({ shower, code, path }) => {
    const ui = await start(false, { ...examples.watch, shower })
    expect(ui.captureScenario()).toMatchObject({
      ok: false,
      reason: 'invalid',
      issues: expect.arrayContaining([expect.objectContaining({ code, path })]),
    })
    expect(ui.observationSetup().shower).toEqual(shower)
  },
)
