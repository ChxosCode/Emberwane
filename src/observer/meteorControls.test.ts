import { expect, it, vi } from 'vitest'
import { nextTick } from 'vue'
import { capture, draw, jobs, render, settle, start, startExploration } from './observerTestHarness'
import { examples } from './examples'
import { defaultClouds } from '../simulation/clouds/config'
import { encodeScenarioFile, readScenarioFile } from '../scenarios/file'
import { resolveScenario } from '../scenarios'
import { nextMeteorSeed } from '../simulation/arrivals/controls'
import { checkpointVersionFor } from '../persistence/contracts'
import { validateSnapshot } from '../persistence/workspace'
import type { FlightFrame } from '../renderer/flights'
import { watchCheckpointEdits } from './checkpointSignals'

type Observer = Awaited<ReturnType<typeof startExploration>>
const frame = () => render.mock.calls.at(-1)![1] as FlightFrame
async function travel(app: Observer, utcMs: number) {
  app.travel.open('time')
  await app.travel.keep({ ...app.travel.initial!, utcMs })
  expect(app.travel.error).toBe('')
  draw()
}

it('preserves the weather, original seed and witnessed event through adjustments and reset', async () => {
  const app = await start()
  app.launchExample('watch')
  await settle()
  app.playing.value = false
  await nextTick()
  await travel(app, app.featured.value!.peakMs)
  const id = app.featured.value!.entry.id
  const witnessed = frame().flights.find((f) => f.entry.id === id)
  expect(witnessed).toBeDefined()
  const before = capture(app)
  const onEdit = vi.fn()
  const watcher = watchCheckpointEdits(app, onEdit, vi.fn())
  app.adjustMeteors({ brightness: 5 })
  draw()
  expect(frame().displayGain).toBe(5)
  watcher.flush()
  expect(onEdit).toHaveBeenCalledTimes(1)
  expect(frame().flights.find((f) => f.entry.id === id)).toEqual(witnessed)
  app.adjustMeteors({ activity: 175, fireballs: 2 })
  draw()
  expect(frame().flights.find((f) => f.entry.id === id)).toEqual(witnessed)
  expect(app.featured.value?.entry.id).toBe(id)
  expect(frame().displayGain).toBe(5)
  const boosted = capture(app)
  app.adjustMeteors('regenerate')
  draw()
  expect(capture(app).sky.seed).toBe(nextMeteorSeed(before.sky.seed))
  expect(app.featured.value).toBeNull()
  app.adjustMeteors('undo')
  draw()
  expect(capture(app)).toStrictEqual(boosted)
  app.adjustMeteors('regenerate')
  app.adjustMeteors('regenerate')
  app.adjustMeteors('natural')
  draw()
  expect(capture(app)).toStrictEqual(before)
  expect(frame().flights.find((f) => f.entry.id === id)).toEqual(witnessed)
  watcher.stop()
})

it('round trips an adjusted sky through quiet seasons, files, workspace and activation', async () => {
  const app = await startExploration()
  app.playing.value = false
  await nextTick()
  const clouds = { ...defaultClouds('broken'), enabled: true }
  app.clouds.install(clouds, app.observationSetup().observation)
  const before = capture(app)
  app.adjustMeteors({ activity: 125, fireballs: 3, brightness: 12 })
  app.adjustMeteors('regenerate')
  const expected = { activity: 125, fireballs: 3, brightness: 12, originalSeed: before.sky.seed }
  await travel(app, Date.UTC(2026, 3, 7, 5))
  expect(app.entryWindow.value!.timeline).toEqual([])
  const saved = capture(app)
  expect(saved.sky.meteorControls).toEqual(expected)
  expect(saved.clouds).toEqual(before.clouds)
  expect(saved.aurora).toEqual(before.aurora)
  expect(saved.formatVersion).toBe(8)
  expect(saved.sky.lunarEclipses).toBe(1)
  expect(checkpointVersionFor(saved)).toBe(9)
  const file = encodeScenarioFile('My sky', saved)
  if (!file.ok) throw Error(file.message)
  const read = await readScenarioFile(file.blob)
  if (!read.ok) throw Error(read.message)
  expect(read.value.scenario).toEqual(saved)
  const work = await app.captureWorkspace()
  if (!work.ok) throw Error(work.message)
  expect(validateSnapshot(work.snapshot).ok).toBe(true)
  for (const invalid of [
    { activity: 0 },
    { activity: 203 },
    { fireballs: 4 },
    { brightness: 100 },
    { originalSeed: -2 },
  ]) {
    expect(
      resolveScenario({
        ...saved,
        sky: { ...saved.sky, meteorControls: { ...expected, ...invalid } },
      }).ok,
    ).toBe(false)
  }
  expect(resolveScenario({ ...saved, formatVersion: 6 }).ok).toBe(false)
  expect(resolveScenario({ ...saved, compatibility: before.compatibility }).ok).toBe(false)
  app.adjustMeteors('natural')
  expect((await app.activateScenario(saved)).ok).toBe(true)
  await travel(app, examples.watchPerseids.observation.epochUtcMs + 7000)
  expect(app.travel.season).toBe('Perseids')
  expect(capture(app).sky.meteorControls).toEqual(expected)
  expect(app.entryWindow.value!.timeline.some((e) => e.id.includes('.activity1.'))).toBe(true)
  expect(frame().displayGain).toBe(12)
  app.adjustMeteors('natural')
  draw()
  expect(capture(app).sky.seed).toBe(before.sky.seed)
  expect(capture(app).sky.meteorControls).toBeUndefined()
  expect(capture(app).clouds).toEqual(before.clouds)
})

it('resumes an extra generated meteor by its physical identity and replay time', async () => {
  const app = await startExploration(examples.watch.observation.epochUtcMs)
  app.playing.value = false
  app.adjustMeteors({ activity: 200, brightness: 5 })
  draw()
  const extra = app.entryWindow.value!.timeline.find((e) => e.id.includes('.activity1.'))!
  expect(extra).toBeDefined()
  app.inspectEntry(extra, true)
  await settle()
  const working = await app.captureWorkspace()
  if (!working.ok) throw Error(working.message)
  expect(working.snapshot.investigation?.flight.entry.id).toBe(extra.id)
  expect(validateSnapshot(working.snapshot).ok).toBe(true)
  app.exitFlight('return')
  app.adjustMeteors('natural')
  const pending = app.restoreWorkspace(working.snapshot)
  await vi.waitFor(() => expect(jobs.length).toBeGreaterThan(0))
  while (jobs.length) {
    jobs.shift()!.reply()
    await nextTick()
  }
  const result = await pending
  draw()
  expect(result, JSON.stringify(result)).toMatchObject({ ok: true })
  expect(app.inspection.selected?.id).toBe(extra.id)
  expect(app.adjustments.value.brightness).toBe(5)
  expect(frame().displayGain).toBe(5)
})
