import { expect, it, vi } from 'vitest'
import { nextTick } from 'vue'
import { capture, draw, jobs, render, settle, start } from './observerTestHarness'
import { lightingPeakMs, lightingReferences } from '../../e2e/fixtures/lighting'
import { revised } from '../../e2e/fixtures/authored'
import type { FlashField } from '../simulation/illumination'
import type { LandscapeLight } from '../renderer/landscape'
import type { FlightFrame } from '../renderer/flights'

const peak = lightingPeakMs + 0.25
function latest() {
  const [, frame, , field, landscape] = render.mock.calls.at(-1)!
  return {
    frame: frame as FlightFrame,
    field: field as FlashField | null,
    landscape: landscape as LandscapeLight | null,
  }
}

async function openPair(app: Awaited<ReturnType<typeof start>>, autoplay = false) {
  const pair = lightingReferences.D02()
  const scene = revised(pair, {
    opening: { ...pair.opening, time: { kind: 'absolute', utcMs: peak }, autoplay, rate: 10 },
  })
  const pending = app.activateScenario(scene)
  for (let i = 0; i < 2; i++) {
    await nextTick()
    jobs.shift()!.reply()
  }
  expect((await pending).ok).toBe(true)
  return scene
}

it('lights the staged first frame and reuses the paused field across camera and presentation changes', async () => {
  const app = await start()
  const scene = await openPair(app)
  const first = latest()
  expect(first.frame.utcMs).toBe(peak)
  expect(first.landscape).toMatchObject({ multiple: true, gain: 1, mode: 'both' })
  const pixels = first.field!.rgba.slice()
  const diffuse = first.landscape!.light.scattered
  expect(Math.max(...diffuse)).toBeGreaterThan(0)
  draw()
  const live = latest()
  expect(live.field!.rgba).toEqual(pixels)
  expect(live.landscape!.light.scattered).toEqual(diffuse)
  app.view.azimuth = 215
  app.view.fov = 22
  app.inspection.enhanced = true
  await nextTick()
  draw()
  expect(latest().field).toBe(live.field)
  expect(latest().landscape).toBe(live.landscape)
  app.inspection.enhanced = false
  app.environmentalFlashes.value = false
  await nextTick()
  draw()
  expect(latest().field).toBeNull()
  expect(latest().landscape).toBeNull()
  expect(latest().frame.flights).toEqual(live.frame.flights)
  expect(capture(app)).toStrictEqual(scene)
  await openPair(app)
  expect(latest().field).toBeNull()
  expect(latest().landscape).toBeNull()
  app.environmentalFlashes.value = true
  app.seekFlight(peak + 10000)
  draw()
  expect(latest().field).toBeNull()
  app.seekFlight(peak)
  draw()
  expect(latest().field!.rgba).toEqual(pixels)
  expect(latest().landscape!.light.scattered).toEqual(diffuse)
})

it('keeps fast navigation dark through holds, then restores both sources when paused or slowed', async () => {
  const app = await start()
  await openPair(app, true)
  const sources = () => latest().frame.flights.filter((f) => f.entry.id.startsWith('authored:'))
  function dark() {
    expect(sources()).toHaveLength(0)
    expect(latest().field).toBeNull()
    expect(latest().landscape).toBeNull()
  }
  dark()
  app.holdCamera(true)
  vi.advanceTimersByTime(2000)
  draw()
  dark()
  app.holdCamera(false)
  app.playing.value = false
  await nextTick()
  draw()
  expect(sources()).toHaveLength(2)
  const field = latest().field!.rgba.slice()
  app.playing.value = true
  await nextTick()
  draw()
  dark()
  app.rate.value = 1
  await nextTick()
  draw()
  expect(latest().field!.rgba).toEqual(field)
  vi.advanceTimersByTime(50)
  draw()
  expect(latest().frame.utcMs).toBe(peak + 50)
  expect(latest().field!.rgba).not.toEqual(field)
  app.inspection.flightsEnabled = false
  await nextTick()
  draw()
  expect(render.mock.calls.at(-1)![1]).toBeUndefined()
  app.inspection.flightsEnabled = true
  await nextTick()
  draw()
  expect(latest().landscape!.multiple).toBe(true)
})

it('keeps private Flight illumination separate and restores the pair on return', async () => {
  const app = await start()
  await openPair(app)
  const both = latest().field!.rgba.slice()
  const event = app.authored.value.events[0]!
  app.inspectEntry(event.entry, true, peak)
  await settle()
  expect(app.inspection.inspecting).toBe(true)
  expect(latest().field).toBeNull()
  expect(latest().landscape).toBeNull()
  app.inspection.editFlash({ mode: 'physical' })
  app.inspection.editSurface({ mode: 'both' })
  await settle()
  expect(latest().frame.utcMs).toBe(peak)
  expect(latest().landscape?.multiple).toBeUndefined()
  expect(latest().field!.rgba[3]).toBeGreaterThan(0)
  expect(latest().field!.rgba[3]).toBeLessThan(both[3]!)
  app.exitFlight('return')
  await settle()
  expect(latest().field!.rgba).toEqual(both)
  expect(latest().landscape?.multiple).toBe(true)
})

it('rebuilds a private checkpoint at the working cursor using the local flash preference', async () => {
  const app = await start()
  await openPair(app)
  app.seekFlight(peak - 150)
  draw()
  const pixels = latest().field!.rgba.slice()
  app.environmentalFlashes.value = false
  const saved = await app.captureWorkspace()
  if (!saved.ok) throw Error(saved.message)
  app.seekFlight(peak + 5000)
  app.environmentalFlashes.value = true
  draw()
  expect(latest().field).toBeNull()
  const pending = app.restoreWorkspace(saved.snapshot)
  for (let i = 0; i < 2; i++) {
    await vi.waitFor(() => expect(jobs).toHaveLength(1))
    jobs.shift()!.reply()
  }
  expect(await pending).toMatchObject({ ok: true })
  expect(latest().frame.utcMs).toBe(peak - 150)
  expect(latest().field!.rgba).toEqual(pixels)
  expect(latest().landscape?.multiple).toBe(true)
})
