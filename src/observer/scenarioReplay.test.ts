import { afterEach, expect, it, vi } from 'vitest'
import { capture, draw, render, settle, start } from './observerTestHarness'
import { nextTick } from 'vue'
import * as renderer from '../renderer/renderer'
import type { FlightFrame } from '../renderer/flights'
import { skyProjection } from './celestialGeometry'
import { exampleEntry, examples } from './examples'

afterEach(() => vi.restoreAllMocks())

async function observer() {
  const build = vi.spyOn(renderer, 'createRenderer')
  const app = await start()
  const result = build.mock.results[0]
  if (result?.type !== 'return') throw Error('Expected the observer to create a renderer')
  return { app, sky: await result.value }
}

it.each(['watch', 'watchPerseids'] as const)(
  'recovers the off-camera %s crossing by rewinding the activated sky',
  async (id) => {
    const { app, sky } = await observer()
    // The harness normally projects nothing. Use the sky's perspective here
    // so the observer can tell a visible head from one outside the viewport.
    sky.project = (direction) => {
      if (!direction || direction.altitudeDeg < 0) return null
      const point = skyProjection(app.view, direction, 1280 / 800)
      return point && Math.abs(point.x) <= 1 && Math.abs(point.y) <= 1
        ? { x: 50 + 50 * point.x, y: 50 - 50 * point.y }
        : null
    }
    const guide = examples[id]
    app.launchExample(id)
    await settle()
    // Both reference entries exceed 100 mg. Isolate Last meteor from fainter neighbors.
    app.minimumMg.value = 100
    const at = Math.ceil(app.featured.value!.peakMs)
    const epoch = guide.observation.epochUtcMs
    const away = { azimuth: (guide.view.azimuth + 180) % 360, altitude: 0, fov: 10 }
    Object.assign(app.view, away)
    app.seekFlight(epoch)
    await settle()
    const saved = capture(app)

    function crossing() {
      const frame: FlightFrame = render.mock.calls.at(-1)![1]
      expect(frame.utcMs).toBe(at)
      const matches = frame.flights.filter((flight) => flight.entry.id === guide.target.id)
      expect(matches).toHaveLength(1)
      return matches[0]!
    }
    app.seekFlight(at)
    await settle()
    const direct = crossing()
    expect(direct.entry.utcMs).toBe(guide.target.utcMs)
    app.launchExample(id === 'watch' ? 'watchPerseids' : 'watch')
    await settle()
    expect(app.snapshot.value!.shower.id).not.toBe(guide.shower.id)
    expect(await app.activateScenario(saved)).toMatchObject({ ok: true })
    expect(app.view).toEqual(away)
    expect(app.entryWindow.value!.utcMs).toBe(epoch)

    async function playThrough() {
      app.playing.value = true
      await nextTick()
      vi.advanceTimersByTime(at - app.entryWindow.value!.utcMs - 100)
      draw()
      vi.advanceTimersByTime(100)
      draw()
      expect(crossing()).toEqual(direct)
      vi.advanceTimersByTime(2000)
      draw()
      app.playing.value = false
      await nextTick()
    }
    await playThrough()
    expect(app.lastViewed.value).toBeNull()
    app.skip(-10)
    expect(app.entryWindow.value!.utcMs).toBe(at - 8000)
    Object.assign(app.view, guide.view)
    await playThrough()
    expect(app.inspectRecent()).toBe(true)
    await settle()
    expect(app.inspection.selected).toEqual(direct.entry)
    expect(app.inspection.active!.peakMs).toBe(direct.peakMs)
    app.exitFlight('return')
    expect(app.view).toEqual(guide.view)
    expect(app.entryWindow.value!.utcMs).toBe(at + 2000)
    expect(capture(app)).toStrictEqual(saved)
  },
)

it('replays hidden layers across a shifted start without inheriting the previous timeline', async () => {
  const { app, sky } = await observer()
  const sample = vi.spyOn(sky, 'setSceneTime')
  const visible = capture(app)
  app.launchExample('sky')
  await settle()
  const hidden = capture(app)
  const epoch = hidden.sky.epochUtcMs
  const absolute = epoch - 100.25
  for (const shift of [0, 5000]) {
    for (const time of [
      { kind: 'absolute', utcMs: absolute },
      { kind: 'relative', offsetMs: -100.25 },
    ] as const) {
      const target = time.kind === 'absolute' ? absolute : absolute + shift
      const scenario = {
        ...hidden,
        sky: { ...hidden.sky, epochUtcMs: epoch + shift },
        opening: { ...hidden.opening, time },
      }
      expect(await app.activateScenario(scenario)).toMatchObject({ ok: true })
      expect(sample.mock.calls.at(-1)![0]).toBe(target)
      expect(render.mock.calls.at(-1)![1]).toBeUndefined()
      expect(app.entryWindow.value).toBeNull()
      expect(app.points.value).toEqual([])
      app.skip(10)
      app.skip(-10)
      draw()
      expect(sample.mock.calls.at(-1)![0]).toBe(target)
      expect(capture(app)).toStrictEqual(scenario)
      expect(await app.activateScenario(visible)).toMatchObject({ ok: true })
      expect(exampleEntry(app.entryWindow.value!.timeline)!.id).toBe(examples.watch.target.id)
    }
  }
})

it('reopening the original sky cannot resurrect a discarded private trial', async () => {
  const app = await start()
  app.playing.value = false
  await nextTick()
  const first = capture(app)
  const select = () => app.inspectEntry(exampleEntry(app.entryWindow.value!.timeline)!)
  select()
  await settle()
  const original = app.inspection.originalTrial!
  app.inspection.experiment({ ...original, massMg: 316 })
  await settle()
  expect(app.inspection.trialStatus).toBe('ready')
  const saved = capture(app)
  expect(saved).toStrictEqual(first)
  app.exitFlight('return')
  app.launchExample('watchPerseids')
  await settle()
  const second = capture(app)
  const replace = app.activateScenario(second)
  expect(app.confirmation.value?.detail).toContain('previous observation')
  app.resolveConfirmation(true)
  expect(await replace).toMatchObject({ ok: true })
  expect(await app.activateScenario(saved)).toMatchObject({ ok: true })
  expect(app.canRestore.value).toBe(false)
  select()
  await settle()
  expect(app.inspection.originalTrial).toEqual(original)
  expect(app.inspection.trial).toBeNull()
  expect(app.inspection.current).toBe('empirical')
})
