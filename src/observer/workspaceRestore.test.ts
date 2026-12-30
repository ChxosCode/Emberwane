import { afterEach, assert, expect, it, vi } from 'vitest'
import { nextTick } from 'vue'
import {
  beforeMount,
  capture,
  draw,
  jobs,
  settle,
  start,
  verifyOpeningFrame,
  stageLandscape,
} from './observerTestHarness'
import { exampleEntry, examples } from './examples'
import { createFlight } from '../simulation/flights/model'
import { createScenario } from '../scenarios'
import { legacySnapshot } from '../persistence/workspace'
import { cometCatalog, cometPosition } from '../astronomy/comets'
import { observeAt } from '../astronomy/observation'
import * as assets from '../renderer/skyAssets'
const clearHorizon = { width: 1, height: 1, alpha: Uint8Array.of(0) }

type Observer = Awaited<ReturnType<typeof start>>
async function read(ui: Observer) {
  const result = await ui.captureWorkspace()
  if (!result.ok) throw new Error(result.message)
  return result.snapshot
}

afterEach(() => vi.restoreAllMocks())

it('parks the opening subject independently of selection and restores it only in private work', async () => {
  const ui = await start()
  ui.playing.value = false
  const observation = examples.cometHaleBopp.observation
  const comet = cometCatalog.find((a) => a.id === 'hale-bopp')!
  const { azimuthDeg, altitudeDeg } = cometPosition(comet, observeAt(observation, 0))!
  ui.openMap({ ...ui.observationSetup(), observation }, undefined, {
    id: comet.id,
    azimuthDeg,
    altitudeDeg,
  })
  await settle()
  ui.nav.clear()
  const saved = await read(ui)
  expect(saved.observation.navigation).toMatchObject({ celestial: null, openingComet: comet.id })
  expect(JSON.stringify(saved.scenario)).not.toContain('openingComet')
  ui.launchExample('cometNeowise')
  await settle()
  expect(ui.openingComet.value).toBeUndefined()
  expect(ui.visitOrigin.value?.name).toBe('Hale-Bopp')
  ui.leaveExample()
  await settle()
  expect(ui.openingComet.value).toBe(comet.id)
  expect(await ui.activateScenario(saved.scenario)).toMatchObject({ ok: true })
  expect(ui.openingComet.value).toBeUndefined()
  const observationState = saved.observation
  const mismatch = { ...observationState.navigation!, openingComet: 'neowise' as const }
  expect(
    await ui.restoreWorkspace({
      ...saved,
      observation: { ...observationState, navigation: mismatch },
    }),
  ).toMatchObject({ ok: false })
  expect(ui.openingComet.value).toBeUndefined()
  expect(await ui.restoreWorkspace(saved)).toMatchObject({ ok: true })
  expect(ui.openingComet.value).toBe(comet.id)
  expect(ui.nav.selected).toBeNull()
})

it.each(['watch', 'watchPerseids', 'moonlit'] as const)(
  'restores %s as a standalone paused visit and keeps its original replay',
  async (id) => {
    const ui = await start()
    ui.launchExample(id)
    await settle()
    ui.playing.value = false
    ui.rate.value = 60
    ui.view.azimuth = 316
    ui.nav.guides.names = true
    ui.allSky.value = true
    ui.skip(120)
    const saved = await read(ui)
    ui.leaveExample()
    ui.launchExample('sky')
    await settle()
    expect(await ui.restoreWorkspace(saved)).toMatchObject({ ok: true })
    expect(ui.example.value).toBe(null)
    expect(ui.playing.value).toBe(false)
    expect(ui.featured.value?.id).toBe(id)
    expect(await read(ui)).toEqual(saved)
    expect(ui.watchAgain()).toBe(true)
    expect(ui.rate.value).toBe(1)
    expect(ui.view).toEqual(examples[id].view)
  },
)

it('reads a legacy pre-roll bookmark while allowing free rewinds independently of the creator opening', async () => {
  const ui = await start()
  const saved = await read(ui)
  const epoch = saved.scenario.sky.epochUtcMs
  const observation = {
    ...saved.observation,
    utcMs: epoch - 5456.25,
    earliestUtcMs: epoch - 7555.625,
  }
  const input = { ...saved, observation }
  expect(await ui.restoreWorkspace(input)).toMatchObject({ ok: true })
  expect(await read(ui)).toEqual(input)
  ui.skip(-10)
  expect((await read(ui)).observation.utcMs).toBe(observation.utcMs - 10000)
  ui.skip(11)
  ui.skip(-10)
  expect((await read(ui)).observation.utcMs).toBe(observation.utcMs - 9000)
  expect(capture(ui)).toEqual(saved.scenario)
})

it('preserves compatibility with a version 1 observation with no timeline or recent hit', async () => {
  const ui = await start()
  const scenario = capture(ui)
  const old = legacySnapshot({
    scenario,
    utcMs: scenario.sky.epochUtcMs + 30,
    view: scenario.opening.view,
    rate: 10,
  })
  assert(old.ok)
  expect(await ui.restoreWorkspace(old.value)).toMatchObject({ ok: true })
  expect(ui.lastViewed.value).toBeNull()
  expect(ui.featured.value).toBeNull()
  expect(ui.rate.value).toBe(10)
  expect(ui.playing.value).toBe(false)
})

it.each([true, false])(
  'resolves a recent crossing with witnessed time present = %s',
  async (exact) => {
    vi.spyOn(assets, 'loadLandscape').mockImplementation(async (id) => ({
      id,
      image: { close: vi.fn() } as unknown as ImageBitmap,
      mask: clearHorizon,
    }))
    const ui = await start()
    const saved = await read(ui)
    const entry = exampleEntry(ui.entryWindow.value!.timeline)!
    const flight = createFlight(entry, ui.inspection.shower)!
    const nav = saved.observation.navigation!
    const instant = (flight.endMs + flight.peakMs) / 2
    const navigation = {
      ...nav,
      recent: nav.featured,
      ...(exact && { sighting: { instant, mag: 1.2 } }),
    }
    const input = {
      ...saved,
      observation: { ...saved.observation, utcMs: entry.utcMs + 10000, navigation },
    }
    expect(await ui.restoreWorkspace(input)).toMatchObject({ ok: true })
    expect(await read(ui)).toEqual(input)
    expect(ui.inspectRecent()).toBe(true)
    await settle()
    expect(ui.inspection.utcMs).toBe(exact ? instant : flight.peakMs)
    // A different study terrain invalidates projections, but the witnessed
    // sample still belongs to the observation underneath.
    ui.scenery.switchTo('mountain-valley')
    await nextTick()
    expect(ui.scenery.id).toBe('mountain-valley')
    ui.exitFlight('return')
    await nextTick()
    expect(ui.scenery.id).toBe('open-prairie')
    expect((await read(ui)).observation.navigation).toEqual(navigation)
  },
)

it('rejects invalid sightings, forged entries, editor keys and incompatible prior trials before switching', async () => {
  const ui = await start()
  const original = await read(ui)
  const { observation } = original
  const nav = observation.navigation!
  const recent = nav.featured!
  for (const patch of [
    { celestial: 'star:99999999' },
    { sighting: { instant: recent.utcMs, mag: 3 } },
    { recent: { ...recent, utcMs: recent.utcMs + 1 } },
    { recent, sighting: { instant: recent.utcMs + 8000, mag: 1 } },
    { recent, sighting: { instant: recent.utcMs - 1, mag: 1 } },
    { recent, sighting: { instant: recent.utcMs + 200, mag: NaN } },
  ]) {
    const outcome = await ui.restoreWorkspace({
      ...original,
      observation: { ...observation, utcMs: recent.utcMs + 9000, navigation: { ...nav, ...patch } },
    })
    expect(outcome.ok).toBe(false)
  }
  expect(
    await ui.restoreWorkspace({
      ...original,
      observation: {
        ...observation,
        drafts: [{ editor: 'camera', field: '__proto__', text: '1' }],
      },
    }),
  ).toMatchObject({ ok: false, reason: 'invalid' })
  expect(verifyOpeningFrame).not.toHaveBeenCalled()
  expect(await read(ui)).toEqual(original)
  ui.playing.value = false
  ui.inspectEntry(exampleEntry(ui.entryWindow.value!.timeline)!)
  await settle()
  const investigation = (await read(ui)).investigation!
  ui.exitFlight('return')
  const { flight } = investigation
  const stale = { ...flight, compatibility: { ...flight.compatibility, appearance: 999 } }
  expect(
    await ui.restoreWorkspace({ ...original, previous: { ...investigation, flight: stale } }),
  ).toMatchObject({ ok: false, reason: 'incompatible' })
  expect(verifyOpeningFrame).not.toHaveBeenCalled()
})

it('retains the live visit through graphics verification, restoring the visit and link on failure', async () => {
  const ui = await start()
  const next = await read(ui)
  ui.launchExample('watchPerseids')
  await settle()
  ui.playing.value = false
  ui.nav.guides.radiant = true
  ui.view.azimuth = 278
  await nextTick()
  const original = await read(ui)
  const link = ui.links.current.value
  const origin = ui.links.origin()
  const revision = ui.observationRevision.value
  verifyOpeningFrame.mockImplementationOnce(() => {
    throw new Error('First frame refused')
  })
  expect(await ui.restoreWorkspace(next)).toMatchObject({
    ok: false,
    reason: 'failed',
    message: 'First frame refused',
  })
  expect(await read(ui)).toEqual(original)
  expect(ui.links.current.value).toBe(link)
  expect(ui.links.origin()).toBe(origin)
  expect(ui.observationRevision.value).toBe(revision)
  expect(ui.example.value).toBe('watchPerseids')
  ui.leaveExample()
  expect(ui.example.value).toBeNull()
  expect(ui.snapshot.value?.shower.id).toBe('GEM')
})

it('shares a single activation lock, cancels while loading a landscape and drops its late image', async () => {
  const ui = await start()
  const saved = await read(ui)
  const original = capture(ui)
  const changed = createScenario({
    opening: original.opening,
    presentation: original.presentation,
    sky: { ...original.sky, landscapeId: 'mountain-valley' },
  })
  assert(changed.ok)
  const input = { ...saved, scenario: changed.scenario }
  let respond!: (image: assets.LandscapeAssets) => void
  const load = vi.spyOn(assets, 'loadLandscape').mockImplementation(
    () =>
      new Promise((done) => {
        respond = done
      }),
  )
  const request = ui.restoreWorkspace(input)
  expect(await ui.activateScenario(original)).toMatchObject({ ok: false, reason: 'unavailable' })
  expect((await ui.captureWorkspace()).ok).toBe(false)
  await vi.waitFor(() => expect(load).toHaveBeenCalledOnce())
  vi.advanceTimersByTime(5000)
  draw()
  ui.cancelActivation()
  expect(await request).toMatchObject({ ok: false, reason: 'canceled' })
  const close = vi.fn()
  respond({ id: 'mountain-valley', image: { close } as unknown as ImageBitmap, mask: clearHorizon })
  await vi.waitFor(() => expect(close).toHaveBeenCalledOnce())
  expect(stageLandscape).not.toHaveBeenCalled()
  expect(ui.playing.value).toBe(true)
  expect(ui.scenery.id).toBe('open-prairie')
  expect(capture(ui)).toEqual(original)
  expect(ui.entryWindow.value!.utcMs).toBeLessThan(original.sky.epochUtcMs + 1000)
})

it('keeps an edited experiment through a declined switch and context loss while confirming', async () => {
  const { ui, surface, initialize } = beforeMount()
  await initialize()
  const next = await read(ui)
  ui.playing.value = false
  ui.inspectEntry(exampleEntry(ui.entryWindow.value!.timeline)!)
  await settle()
  ui.inspection.experiment({ ...ui.inspection.originalTrial!, massMg: 316 })
  await settle()
  ui.exitFlight('return')
  const before = await read(ui)
  for (const loss of [false, true]) {
    const attempt = ui.restoreWorkspace(next)
    await vi.waitFor(() => expect(ui.confirmation.value).not.toBeNull())
    if (loss) surface.dispatchEvent(new Event('webglcontextlost'))
    else ui.resolveConfirmation(false)
    expect(await attempt).toMatchObject({ ok: false, reason: loss ? 'failed' : 'canceled' })
    if (loss) {
      surface.dispatchEvent(new Event('webglcontextrestored'))
      await nextTick()
      draw()
    }
    expect(ui.canRestore.value).toBe(true)
    expect(await read(ui)).toEqual(before)
  }
})

it('cancels pending Flight preparation without replacing the sky or adopting a late reply', async () => {
  const ui = await start()
  ui.playing.value = false
  ui.inspectEntry(exampleEntry(ui.entryWindow.value!.timeline)!)
  await settle()
  const next = await read(ui)
  ui.exitFlight('return')
  const before = await read(ui)
  const request = ui.restoreWorkspace(next)
  await vi.waitFor(() => expect(jobs.length).toBeGreaterThan(0))
  ui.cancelActivation()
  expect(await request).toMatchObject({ ok: false, reason: 'canceled' })
  await settle()
  expect(ui.inspection.inspecting).toBe(false)
  expect(await read(ui)).toEqual(before)
})
