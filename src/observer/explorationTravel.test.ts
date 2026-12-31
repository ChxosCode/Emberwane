import { expect, it, vi } from 'vitest'
import { nextTick } from 'vue'
import {
  startExploration,
  start,
  capture,
  draw,
  setView,
  verifyOpeningFrame,
  render,
  settle,
} from './observerTestHarness'
import { changedSky } from './scenarioLinks'
import { destinations } from '../exploration/places'
import { exampleEntry, examples } from './examples'
import { createFlight } from '../simulation/flights/model'
import { encodeScenarioFile, readScenarioFile } from '../scenarios/file'
import { sharedScenario, sharingDraft } from './sharedScenario'
import { resolveScenario } from '../scenarios'
import { defaultClouds } from '../simulation/clouds/config'
import { validateSnapshot } from '../persistence/workspace'
import type { FlightFrame } from '../renderer/flights'
import { prepareWeather } from './observationWeather'
import { watchCheckpointEdits } from './checkpointSignals'
import { firstInstant } from './observationTime'
import { startupSite } from '../exploration/sitePreference'

type Observer = Awaited<ReturnType<typeof startExploration>>
const august = examples.watchPerseids.observation.epochUtcMs
const spring = Date.UTC(2026, 3, 7, 5)
const tokyo = destinations.find((s) => s.place.name === 'Tokyo')!
async function go(app: Observer, utcMs: number) {
  const { travel } = app
  travel.open('time')
  expect(travel.editor).toBe('time')
  await travel.keep({ ...travel.initial!, utcMs })
  expect(travel.error).toBe('')
  expect(travel.editor).toBeNull()
  draw()
}

it('goes to the present once at the selected site and starts 1× after the frame succeeds', async () => {
  const app = await startExploration(spring + 731)
  app.playing.value = false
  app.rate.value = 60
  app.view.azimuth = 144
  await nextTick()
  const { travel } = app
  travel.open('location')
  await travel.keep({ site: tokyo.site, place: tokyo.place, utcMs: spring })
  travel.open('time')
  travel.preview({ ...travel.initial!, utcMs: examples.watch.observation.epochUtcMs })
  draw()
  vi.setSystemTime(august + 128)
  verifyOpeningFrame.mockImplementationOnce(() => {
    throw Error('rejected frame')
  })
  await travel.keep('now')
  expect(travel.error).not.toBe('')
  expect(app.rate.value).toBe(60)
  expect(app.playing.value).toBe(false)
  expect(travel.utcMs).toBe(spring)
  vi.advanceTimersByTime(341)
  await travel.keep('now')
  draw()
  expect(travel.editor).toBeNull()
  expect(travel.utcMs).toBe(august + 469)
  expect(travel.place).toEqual(tokyo.place)
  expect(travel.season).toBe('Perseids')
  expect(app.view.azimuth).toBe(144)
  expect(app.rate.value).toBe(1)
  expect(app.playing.value).toBe(true)
  expect(capture(app).sky.epochUtcMs).toBe(spring)
  vi.setSystemTime(spring)
  vi.advanceTimersByTime(2000)
  draw()
  expect(travel.utcMs).toBe(august + 2469)
})

it('remembers only a committed location change, excluding date edits, failed frames and canceled previews', async () => {
  let stored: string | null = null
  const setItem = vi.fn((_key: string, value: string) => {
    stored = value
  })
  Object.assign(window, { localStorage: { setItem, getItem: () => stored } })
  const app = await startExploration()
  const original = capture(app)
  const { travel } = app
  await go(app, august)
  const moved = { site: tokyo.site, place: tokyo.place, utcMs: august }
  travel.open('location')
  travel.preview(moved)
  draw()
  travel.cancel()
  travel.open('location')
  verifyOpeningFrame.mockImplementationOnce(() => {
    throw Error('rejected frame')
  })
  await travel.keep(moved)
  expect(setItem).not.toHaveBeenCalled()
  expect(startupSite().place.name).toBe('Chicago')
  await travel.keep(moved)
  expect(setItem).toHaveBeenCalledTimes(1)
  expect(startupSite()).toEqual({ site: tokyo.site, place: tokyo.place })
  expect(await app.activateScenario(original)).toMatchObject({ ok: true })
  expect(travel.place.name).toBe('Chicago')
  expect(startupSite().place.name).toBe('Tokyo')
})

it('keeps deliberate travel inside a temporary visit out of the next launch', async () => {
  const setItem = vi.fn()
  Object.assign(window, { localStorage: { setItem, getItem: () => null } })
  const app = await start()
  app.launchExample('watchPerseids')
  await settle()
  app.travel.open('location')
  await app.travel.keep({ site: tokyo.site, place: tokyo.place, utcMs: august })
  expect(app.travel.place.name).toBe('Tokyo')
  expect(setItem).not.toHaveBeenCalled()
})

it('previews only the last request on a borrowed frame and cancels without touching the clock or selection', async () => {
  const app = await startExploration()
  const { travel } = app
  app.nav.select('star:11767')
  app.rate.value = 60
  await nextTick()
  draw()
  const initial = capture(app)
  const navigation = app.nav.save()
  const work = await app.captureWorkspace()
  travel.open('time')
  setView.mockClear()
  const original = travel.initial!
  for (const utcMs of [spring, Date.UTC(1997, 2, 30), august])
    travel.preview({ ...original, utcMs })
  vi.advanceTimersByTime(12000)
  draw()
  expect(setView).toHaveBeenCalledTimes(1)
  expect(setView.mock.calls[0]![1].utcMs).toBe(august)
  expect(capture(app)).toEqual(initial)
  expect(await app.captureWorkspace()).toEqual(work)
  app.holdLibrary(true)
  travel.cancel()
  vi.advanceTimersByTime(1000)
  draw()
  expect(capture(app)).toEqual(initial)
  expect(app.nav.save()).toEqual(navigation)
  app.holdLibrary(false)
  vi.advanceTimersByTime(100)
  draw()
  expect(app.travel.utcMs).toBe(original.utcMs + 6000)
})

it('preserves a natural crossing, meteor identity, weather anchor and framing across both seasons and a quiet month', async () => {
  const app = await startExploration(examples.watch.observation.epochUtcMs)
  app.playing.value = false
  await nextTick()
  const first = capture(app)
  await prepareWeather(null)
  const weather = { ...defaultClouds('broken'), enabled: true }
  app.clouds.install(weather, app.observationSetup().observation)
  const link = app.links.current.value
  link.baseline = capture(app)
  const onEdit = vi.fn()
  const watcher = watchCheckpointEdits(app, onEdit, vi.fn())
  const revision = app.observationRevision.value
  const entry = exampleEntry(app.entryWindow.value!.timeline)!
  const peak = createFlight(entry, app.snapshot.value!.shower)!.peakMs
  app.view.fov = 50
  await go(app, peak)
  const frame = () => render.mock.calls.at(-1)![1] as FlightFrame
  const arrival = frame().flights.find((f) => f.entry.id === examples.watch.target.id)!
  expect(frame().utcMs).toBe(peak)
  expect(arrival.entry.utcMs).toBe(examples.watch.target.utcMs)
  await go(app, august + 7000)
  expect(app.travel.season).toBe('Perseids')
  expect(app.minimumMg.value).toBe(0.022)
  expect(
    app.entryWindow.value!.timeline.some((e) => e.id === examples.watchPerseids.target.id),
  ).toBe(true)
  expect(changedSky(link, capture(app))).toBe(false)
  await go(app, spring)
  expect(app.travel.season).toBeNull()
  expect(app.entryWindow.value!.timeline).toEqual([])
  expect(app.snapshot.value!.radiant).toBeNull()
  expect(capture(app).clouds).toEqual(weather)
  await go(app, peak)
  expect(frame().utcMs).toBe(peak)
  expect(frame().flights.find((f) => f.entry.id === arrival.entry.id)).toEqual(arrival)
  expect(app.featured.value).toBeNull()
  expect(app.observationRevision.value).toBe(revision)
  watcher.flush()
  expect(onEdit).not.toHaveBeenCalled()
  watcher.stop()
  expect(app.view.fov).toBe(50)
  expect(app.playing.value).toBe(false)
  expect(capture(app).sky.epochUtcMs).toBe(first.sky.epochUtcMs)
  expect(app.entryWindow.value!.earliestUtcMs).toBe(firstInstant)
})

it('restores a relocated quiet sky, protects alternate shared sites, and rejects invalid or downgraded metadata', async () => {
  const app = await startExploration()
  app.playing.value = false
  await nextTick()
  await go(app, spring)
  const { travel } = app
  travel.open('location')
  const { site, place } = destinations.find((s) => s.place.name === 'Tokyo')!
  const moved = { site, place, utcMs: travel.initial!.utcMs }
  travel.preview(moved)
  draw()
  expect(app.snapshot.value?.site).not.toEqual(site)
  await travel.keep(moved)
  expect(travel.place).toEqual(place)
  expect(travel.utcMs).toBe(spring)
  expect(app.featured.value).toBeNull()
  const saved = capture(app)
  expect(saved.formatVersion).toBe(8)
  expect(saved.sky.lunarEclipses).toBe(1)
  const file = encodeScenarioFile('A quiet spring evening', saved)
  if (!file.ok) throw Error(file.message)
  const read = await readScenarioFile(file.blob)
  expect(read.ok && read.value.scenario).toEqual(saved)
  const shared = sharedScenario(saved, {
    ...sharingDraft(saved),
    alternate: true,
    latitudeDeg: '42',
    longitudeDeg: '-87',
  })
  expect(shared.scenario?.sky.exploration).toEqual({
    name: 'Custom location',
    zone: 'UTC',
    activity: 'seasonal',
  })
  expect(resolveScenario({ ...saved, formatVersion: 4 }).ok).toBe(false)
  expect(
    resolveScenario({
      ...saved,
      sky: { ...saved.sky, exploration: { ...saved.sky.exploration, zone: 'Mars/Test' } },
    }).ok,
  ).toBe(false)
  const sky = await app.captureWorkspace()
  if (!sky.ok) throw Error(sky.message)
  expect(validateSnapshot(sky.snapshot).ok).toBe(true)
  await go(app, august + 7000)
  expect(await app.activateScenario(saved)).toMatchObject({ ok: true })
  expect(travel.season).toBeNull()
  expect(travel.place).toEqual(place)
  expect(capture(app)).toEqual(saved)
  await go(app, august + 7000)
  expect(travel.season).toBe('Perseids')
  expect(capture(app).opening).toEqual(saved.opening)
})

it('leaves a visit at the exact held instant and never converts a legacy fixed sky on time travel', async () => {
  const app = await start()
  app.playing.value = false
  await nextTick()
  const initial = capture(app)
  app.launchExample('watchPerseids')
  await settle()
  const saved = app.visitOrigin.value
  await go(app, spring)
  expect(app.visitOrigin.value).toEqual(saved)
  expect(app.example.value).toBe('watchPerseids')
  expect(app.travel.season).toBeNull()
  await go(app, august)
  expect(app.travel.season).toBe('Perseids')
  app.leaveExample()
  expect(capture(app)).toEqual(initial)
  await go(app, august + 7000)
  expect(app.travel.natural).toBe(false)
  expect(app.snapshot.value?.shower.id).toBe('GEM')
  expect(app.travel.season).toBeNull()
  expect(capture(app).formatVersion).toBe(initial.formatVersion)
})

it('keeps an unverified frame out of application state and supports retry', async () => {
  const app = await startExploration()
  const { travel } = app
  const old = capture(app)
  travel.open('time')
  const request = { ...travel.initial!, utcMs: august }
  verifyOpeningFrame.mockImplementationOnce(() => {
    throw Error('rejected frame')
  })
  await travel.keep(request)
  expect(travel.error).toContain('Could not prepare')
  expect(capture(app)).toEqual(old)
  await travel.keep(request)
  expect(travel.editor).toBeNull()
  expect(travel.season).toBe('Perseids')
})

it('retains a private winter experiment when a summer workspace is resumed', async () => {
  const app = await startExploration(examples.watch.observation.epochUtcMs)
  app.playing.value = false
  app.inspectEntry(exampleEntry(app.entryWindow.value!.timeline)!, true)
  await settle()
  app.inspection.experiment({ ...app.inspection.originalTrial!, massMg: 316 })
  await settle()
  app.exitFlight('return')
  expect(app.canRestore.value).toBe(true)
  await go(app, august)
  const work = await app.captureWorkspace()
  if (!work.ok) throw Error(work.message)
  expect(work.snapshot.previous?.flight.entry.showerId).toBe('GEM')
  expect(validateSnapshot(work.snapshot)).toMatchObject({ ok: true })
  const restore = app.restoreWorkspace(work.snapshot)
  await vi.waitFor(() => expect(app.confirmation.value).not.toBeNull())
  app.resolveConfirmation(true)
  expect(await restore).toMatchObject({ ok: true })
  expect(app.travel.season).toBe('Perseids')
  await go(app, examples.watch.observation.epochUtcMs)
  expect(app.canRestore.value).toBe(true)
  app.restoreExperiment()
  await settle()
  expect(app.inspection.trial?.massMg).toBe(316)
})
