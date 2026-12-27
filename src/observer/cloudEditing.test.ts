import { afterEach, expect, it, vi } from 'vitest'
import { nextTick } from 'vue'
import catalog from '../assets/catalog-hyg41.csv?raw'
import { parseCatalog } from '../renderer/catalog'
import * as production from '../renderer/clouds/production'
import * as quality from './cloudQuality'
import { watchCheckpointEdits } from './checkpointSignals'
import {
  beforeMount,
  capture,
  draw,
  render,
  setView,
  settle,
  start,
  verifyOpeningFrame,
} from './observerTestHarness'
import { changedSky, skyLink } from './scenarioLinks'

afterEach(() => vi.restoreAllMocks())

async function paused() {
  const app = await start()
  app.playing.value = false
  await settle()
  await app.clouds.change('on')
  await settle()
  return app
}

it('reads only the selected star at the requested cloud instant without changing live navigation', async () => {
  const app = await paused()
  app.nav.attach(parseCatalog(catalog))
  app.nav.select('star:36850')
  const live = app.nav.selected
  expect(live?.name).toBe('Castor')
  const env = app.currentOptics()!
  const clouds = env.clouds!
  const utcMs = clouds.utcMs + 125
  const depth = vi.fn(() => 100)
  const at = app.nav.selectedAt({
    ...env,
    clouds: { ...clouds, utcMs, optics: { ...clouds.optics, depth } },
  })
  expect(depth).toHaveBeenCalledWith(expect.anything(), utcMs)
  expect(at).toMatchObject({ name: 'Castor', status: 'Hidden by clouds' })
  expect(app.nav.selected).toBe(live)
})

it('previews a drag without publishing weather, then checkpoints one adjustment and one undo', async () => {
  const app = await paused()
  const original = capture(app)
  const link = skyLink(original)
  const conditions = app.observing.value
  const editor = app.clouds
  const edits = vi.fn()
  const watcher = watchCheckpointEdits(app, edits, vi.fn())
  verifyOpeningFrame.mockClear()
  for (const speed of [13, 17, 23]) {
    editor.slide({ kind: 'controls', patch: { speed } })
    await settle()
    expect(editor.displayField?.low.speed).toBe(speed)
    expect(setView.mock.calls.at(-1)![2].clouds.weather.low.speed).toBe(speed)
    expect(editor.read()).toBeNull()
    expect(app.observing.value).toBe(conditions)
    expect(capture(app)).toEqual(original)
    expect(changedSky(link, capture(app))).toBe(false)
  }
  const draft = await app.captureWorkspace()
  if (!draft.ok) throw Error(draft.message)
  expect(draft.snapshot.scenario).toEqual(original)
  expect(verifyOpeningFrame).not.toHaveBeenCalled()
  expect(edits).not.toHaveBeenCalled()
  await editor.finishSlider()
  await settle()
  expect(edits).toHaveBeenCalledOnce()
  expect(verifyOpeningFrame).toHaveBeenCalledOnce()
  expect(editor.editing).toBe(false)
  expect(app.observing.value.weather?.low.speed).toBe(23)
  expect(changedSky(link, capture(app))).toBe(true)
  await editor.undo()
  await settle()
  expect(edits).toHaveBeenCalledTimes(2)
  expect(editor.canUndo).toBe(false)
  expect(capture(app)).toEqual(original)
  watcher.stop()
})

it('holds a playing sky only for placement and restores the parked camera and weather on cancel', async () => {
  const app = await start()
  await app.clouds.change('on')
  await app.clouds.change('off')
  await settle()
  vi.advanceTimersByTime(275)
  draw()
  const original = capture(app)
  const editor = app.clouds
  const edits = vi.fn()
  const watcher = watchCheckpointEdits(app, edits, vi.fn())
  editor.startPlacement('cloud', null)
  await vi.dynamicImportSettled()
  expect(editor.previewing).toBe(true)
  expect(editor.aim?.drift).toBe(true)
  Object.assign(editor.aim!.view, { azimuth: 96, altitude: 58, fov: 42 })
  vi.advanceTimersByTime(15000)
  await nextTick()
  draw()
  expect(setView.mock.calls.at(-1)![0]).toMatchObject({ azimuth: 96, fov: 42 })
  expect(editor.displayField?.regions).toHaveLength(1)
  expect(editor.field).toBeNull()
  expect(capture(app)).toEqual(original)
  editor.cancel()
  await nextTick()
  draw()
  expect(edits).not.toHaveBeenCalled()
  expect(editor.displayField).toBeNull()
  expect(capture(app)).toEqual(original)
  expect(app.playing.value).toBe(true)
  const held = render.mock.calls.at(-1)![1].utcMs
  vi.advanceTimersByTime(200)
  draw()
  expect(render.mock.calls.at(-1)![1].utcMs).toBe(held + 200)
  watcher.stop()
})

it('commits a pinned clearing, moves it without a new identity and undoes removal, reset and seed changes', async () => {
  const app = await paused()
  const editor = app.clouds
  editor.startPlacement('clearing', null)
  expect(editor.aim?.drift).toBe(false)
  editor.aim!.target = { azimuthDeg: 122, altitudeDeg: -2 }
  expect(editor.invalid).toBeTruthy()
  await editor.confirmPlacement()
  expect(editor.saved?.regions).toHaveLength(0)
  Object.assign(editor.aim!.view, { azimuth: 73, altitude: 52, fov: 39 })
  editor.aim!.target = null
  editor.aim!.radius = 1.25
  await editor.confirmPlacement()
  await settle()
  const placed = capture(app)
  expect(placed.opening.view).toEqual({ azimuth: 73, altitude: 52, fov: 39 })
  expect(placed.clouds?.regions).toMatchObject([{ kind: 'clearing', drift: false, radius: 1.25 }])
  const first = placed.clouds!.regions[0]!
  editor.startPlacement('clearing', null, first.id)
  editor.aim!.target = { azimuthDeg: 125, altitudeDeg: 64 }
  await editor.confirmPlacement()
  expect(editor.position(first.id)?.azimuthDeg).toBeCloseTo(125)
  expect(editor.saved?.regions).toMatchObject([{ id: first.id, shapeSeed: first.shapeSeed }])
  await editor.undo()
  expect(capture(app)).toEqual(placed)
  await editor.edit({ kind: 'seed', seed: 31337 }, 'Regenerated')
  expect(editor.saved?.seed).toBe(31337)
  expect(editor.saved?.regions).toEqual(placed.clouds!.regions)
  await editor.undo()
  expect(capture(app)).toEqual(placed)
  await editor.edit({ kind: 'remove', id: first.id }, 'Removed')
  expect(editor.selected).toBeNull()
  await editor.undo()
  expect(editor.selected).toBe(first.id)
  await editor.change('reset')
  expect(capture(app)).not.toHaveProperty('clouds')
  await editor.undo()
  expect(capture(app)).toEqual(placed)
  expect(app.playing.value).toBe(false)
})

it('discards an obsolete preview and a failed slider draw without replacing the last undo', async () => {
  const app = await paused()
  const editor = app.clouds
  const clear = capture(app)
  await editor.change('off')
  const parked = capture(app)
  let finish!: () => void
  vi.spyOn(production, 'prepareCloudRenderer').mockReturnValueOnce(
    new Promise<void>((r) => {
      finish = r
    }),
  )
  editor.startPlacement('cloud', null)
  editor.cancel()
  finish()
  await vi.dynamicImportSettled()
  await settle()
  expect(editor.previewing).toBe(false)
  expect(capture(app)).toEqual(parked)
  await editor.undo()
  expect(capture(app)).toEqual(clear)
  const edits = vi.fn()
  const watcher = watchCheckpointEdits(app, edits, vi.fn())
  editor.slide({ kind: 'controls', patch: { coverage: 67 } })
  render.mockImplementationOnce(() => {
    throw Error('Preview allocation failed')
  })
  await settle()
  expect(editor.editing).toBe(false)
  expect(editor.error).toBeTruthy()
  expect(capture(app)).toEqual(clear)
  expect(edits).not.toHaveBeenCalled()
  expect(editor.canUndo).toBe(false)
  watcher.stop()
})

it('keeps device quality out of observation time, conditions, dirty signals and undo', async () => {
  const provide = vi.spyOn(quality, 'provideCloudQuality')
  const app = await paused()
  const result = provide.mock.results[0]
  if (result?.type !== 'return') throw Error('Missing cloud quality preference')
  const controller = result.value
  const sky = capture(app)
  const science = app.observing.value
  const previous = app.clouds.read()
  const edits = vi.fn()
  const watcher = watchCheckpointEdits(app, edits, vi.fn())
  for (const profile of ['high', 'linear', 'detail', 'balanced']) {
    controller.choose(profile)
    await settle()
    expect(controller.value).toBe(profile)
    expect(capture(app)).toEqual(sky)
    expect(app.observing.value).toBe(science)
    expect(app.clouds.read()).toEqual(previous)
  }
  expect(edits).not.toHaveBeenCalled()
  watcher.stop()
  await app.clouds.undo()
  expect(capture(app)).not.toHaveProperty('clouds')
})

it('rebuilds the committed sky after graphics loss while moving a placement', async () => {
  const { ui: app, surface, initialize } = beforeMount()
  await initialize()
  app.playing.value = false
  await settle()
  const editor = app.clouds
  await editor.change('on')
  editor.startPlacement('cloud', null)
  await editor.confirmPlacement()
  await settle()
  const placed = capture(app)
  editor.startPlacement('cloud', null, editor.selected!)
  editor.aim!.target = { azimuthDeg: 220, altitudeDeg: 45 }
  expect(editor.previewing).toBe(true)
  expect(editor.current.regions).not.toEqual(placed.clouds!.regions)
  surface.dispatchEvent(new Event('webglcontextlost'))
  expect(editor.editing).toBe(false)
  expect(editor.saved).toEqual(placed.clouds)
  surface.dispatchEvent(new Event('webglcontextrestored'))
  await nextTick()
  await settle()
  expect(capture(app)).toEqual(placed)
})
