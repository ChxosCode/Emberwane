import { assert, expect, it, vi } from 'vitest'
import { capture, draw, jobs, render, settle, start } from './observerTestHarness'
import { nextTick } from 'vue'
import * as renderer from '../renderer/renderer'
import { skyProjection } from './celestialGeometry'
import { references, revised, primary, startUtc } from '../../e2e/fixtures/authored'
import { exampleEntry } from './examples'
import { breakupDefaults } from '../simulation/fragmentation/settings'
import { composeFlights, emptyAuthored, prepareAuthored } from './authoredSky'
import { referenceMeteor, valid } from '../scenarios/meteors/fixture'
import { createMeteor } from '../scenarios/meteors'
import { integrateFrame } from '../simulation/flights/exposure'
import type { FlightFrame } from '../renderer/flights'

async function selected(id: 'watch' | 'watchPerseids' = 'watch') {
  const app = await start()
  app.launchExample(id)
  await settle()
  app.playing.value = false
  const ui = app.inspection
  app.inspectEntry(exampleEntry(app.entryWindow.value!.timeline, id)!, true)
  await settle()
  ui.experiment(
    { ...ui.originalTrial!, massMg: 316 },
    { ...breakupDefaults('split'), trigger: 'time', threshold: 0.2 },
  )
  ui.setSource(true)
  ui.editAppearance({ corePx: 1.56 })
  await settle()
  return app
}

it.each(['watch', 'watchPerseids'] as const)(
  'applies the entire %s trial once and preserves the selected component through a seek',
  async (guide) => {
    const app = await selected(guide)
    const ui = app.inspection
    const old = ui.active!
    const original = old.entry
    const opening = capture(app)
    const at = old.peakMs
    app.seekFlight(at)
    ui.componentId = old.system!.branches.at(-1)!.id
    const branch = ui.componentId.slice(original.id.length)
    const view = { ...app.view }
    const actions = app.authoring
    actions.review()
    actions.state.look = 'A'
    const commit = actions.confirm()
    expect(capture(app)).toEqual(opening)
    expect(jobs).toHaveLength(1)
    jobs.shift()!.reply()
    await commit
    await settle()
    expect(actions.state.error).toBe('')
    const event = app.authored.value.events[0]!
    expect(ui.componentId).toBe(event.entry.id + branch)
    expect(ui.utcMs).toBe(at)
    expect(app.view).toEqual(view)
    expect(app.playing.value).toBe(false)
    expect(capture(app).opening).toEqual(opening.opening)
    expect(event.solution.sample(at)).toEqual(old.sample(at))
    expect(event.emission).toMatchObject({ entryId: event.entry.id })
    expect(event.definition.appearance?.corePx).toBe(1.56)
    expect(event.solution.system!.branches.length).toBeGreaterThan(1)
    const frame = (): FlightFrame => render.mock.calls.at(-1)![1]
    const energy = (current: FlightFrame) => {
      let total = 0
      integrateFrame(
        current,
        (_, head, wake) => {
          total += head + wake
        },
        0.2,
      )
      return total
    }
    const decorated = frame()
    expect(decorated.flights.some((f) => f.entry.id === original.id)).toBe(false)
    expect(energy(decorated)).toBe(
      energy({
        ...decorated,
        flights: decorated.flights.filter((f) => f.entry.id !== event.entry.id),
      }),
    )
    app.exitFlight('return')
    await settle()
    expect(app.featured.value).toBeNull()
    expect(app.entryWindow.value!.timeline.some((e) => e.id === original.id)).toBe(false)
    app.seekFlight(at)
    await settle()
    const first = frame()
    expect(first.flights.filter((f) => f.entry.id === event.entry.id)).toEqual([event.solution])
    expect(first.flights.some((f) => f.entry.id === original.id)).toBe(false)
    expect(first.eventEmission?.(event.entry.id)).toBe(event.emission)
    expect(first.eventOptics?.(event.entry.id)).toEqual(event.definition.appearance)
    expect(energy(first)).toBeGreaterThan(0)
    app.view.azimuth = (app.view.azimuth + 180) % 360
    app.seekFlight(at - 60000)
    draw()
    expect(frame().flights.some((f) => f.entry.id === event.entry.id)).toBe(false)
    app.seekFlight(at)
    draw()
    expect(energy(frame())).toEqual(energy(first))
    app.seed.value = 37
    app.minimumMg.value = 1000
    await settle()
    expect(frame().flights).toContain(event.solution)
    app.minimumMg.value = opening.sky.minimumMg
    app.seed.value = opening.sky.seed
    await settle()
    expect(frame().flights.some((f) => f.entry.id === original.id)).toBe(false)
    actions.remove(event)
    await actions.confirm()
    await settle()
    expect(frame().flights.some((f) => f.entry.id === original.id)).toBe(true)
    expect(app.authored.value.definitions).toEqual([])
  },
)

it('a failed, canceled or superseded job cannot publish partial work or claim undo', async () => {
  const app = await selected()
  const original = capture(app)
  const { authoring: a, inspection } = app
  a.review()
  const held = a.confirm()
  const reply = jobs.shift()!
  a.close()
  reply.reply()
  await held
  expect(capture(app)).toEqual(original)
  a.review()
  const failure = a.confirm()
  jobs.shift()!.reply(true)
  await failure
  expect(a.state.error).toContain('calculated')
  expect(capture(app)).toEqual(original)
  const obsolete = a.confirm()
  const job = jobs.shift()!
  inspection.experiment({ ...inspection.trial!, massMg: 710 })
  job.reply()
  await obsolete
  expect(a.state.error).toBeTruthy()
  expect(a.state.undo).toBeNull()
  expect(capture(app)).toEqual(original)
  a.close()
  await settle()
  expect(inspection.active?.entry.massMg).toBe(710)
})

it('reuses prepared events and enforces bounds and complete cancellation before handoff', async () => {
  const { values, epoch } = referenceMeteor()
  const { definition } = valid(createMeteor(values, epoch))
  const signal = new AbortController().signal
  const pending = prepareAuthored([definition], epoch, signal)
  jobs.shift()!.reply()
  const one = await pending
  expect(one.events[0]!.bytes).toBeGreaterThan(0)
  const two = await prepareAuthored([structuredClone(definition)], epoch, signal, one)
  expect(two.events[0]).toBe(one.events[0])
  expect(jobs).toHaveLength(0)
  await expect(prepareAuthored([definition, definition], epoch, signal)).rejects.toThrow(
    /Duplicate/,
  )
  await expect(prepareAuthored(Array(33).fill(definition), epoch, signal)).rejects.toThrow(/32/)
  const stalled = prepareAuthored([definition], epoch, signal)
  vi.advanceTimersByTime(30001)
  await expect(stalled).rejects.toThrow(/stopped/)
  expect(composeFlights(one, [], one.events[0]!.solution.peakMs, true)).toEqual([])
  expect(composeFlights(emptyAuthored, [], epoch)).toEqual([])
})

async function workingTrial() {
  const app = await selected()
  const { authoring: actions, inspection: ui } = app
  actions.review()
  const apply = actions.confirm()
  jobs.shift()!.reply()
  await apply
  await settle()
  ui.experiment({ ...ui.trial!, massMg: 710 }, ui.trialBreakup!)
  await settle()
  app.seekFlight(ui.active!.peakMs)
  const utcMs = ui.utcMs
  app.beginTrain()
  ui.editTrain({ diffusivity: 90 })
  app.leaveTrain()
  app.beginRecovery()
  app.switchObserver('B')
  app.recovery.edit({ strength: 2 })
  app.leaveRecovery()
  app.exitFlight('return')
  await settle()
  expect(app.canRestore.value).toBe(true)
  return { app, actions, ui, utcMs }
}

it('rebinds private work to a moved ray through undo, duplication, a restart and reapplication', async () => {
  const { app, actions, ui, utcMs } = await workingTrial()
  const applied = app.authored.value.events[0]!
  const epoch = capture(app).sky.epochUtcMs
  const placement = { latitudeDeg: 41.8, longitudeDeg: -87.6 }
  const time = { kind: 'relative', offsetMs: applied.entry.utcMs - epoch + 3700 } as const
  async function edit(duplicate = false) {
    actions.list()
    actions.edit(app.authored.value.find(applied.entry.id)!, duplicate)
    const edit = actions.state.edit!
    const definitions = edit.previous.definitions.filter((d) => d.id !== edit.base.id)
    const proposal = { ...edit.base, time, placement, version: 2 as const }
    const prepared = prepareAuthored(
      [...definitions, proposal],
      epoch,
      new AbortController().signal,
      edit.previous,
    )
    jobs.shift()!.reply()
    actions.applyPlacement(edit, proposal, await prepared)
    actions.close()
    await settle()
  }
  await edit()
  const check = async (delta: number) => {
    const snapshot = await app.captureWorkspace()
    if (!snapshot.ok) throw Error(snapshot.message)
    expect(snapshot.snapshot.previous!.train?.settings.diffusivity).toBe(90)
    expect(snapshot.snapshot.previous!.recovery).toMatchObject({ slot: 'B', b: { strength: 2 } })
    expect(snapshot.snapshot.previous!.flight).toMatchObject({
      entry: { id: applied.entry.id, utcMs: applied.entry.utcMs + delta },
      utcMs: utcMs + delta,
      trial: { massMg: 710 },
    })
  }
  await check(3700)
  actions.undo()
  const undo = actions.confirm()
  jobs.shift()!.reply()
  await undo
  await settle()
  expect(app.authored.value.events[0]!.entry).toEqual(applied.entry)
  await check(0)
  await edit()
  await edit(true)
  expect(app.authored.value.events).toHaveLength(2)
  await check(3700)
  app.restoreExperiment()
  await settle()
  expect(ui.selected).toMatchObject(placement)
  expect(ui.utcMs).toBe(utcMs + 3700)
  expect(ui.trial!.massMg).toBe(710)
  expect(ui.trainSettings.diffusivity).toBe(90)
  app.beginRecovery()
  expect(app.recovery.settings.strength).toBe(2)
  app.leaveRecovery()
  actions.review()
  expect(actions.preview.value?.value?.definition).toMatchObject({
    time,
    placement,
    version: 2,
    experiment: { massMg: 710 },
  })
})

it('cancels and retries an epoch change atomically, recomputing only relative flights', async () => {
  const { app, actions, ui, utcMs } = await workingTrial()
  const first = app.authored.value.events[0]!
  const epoch = capture(app).sky.epochUtcMs
  actions.list()
  actions.edit(first, true)
  const edit = actions.state.edit!
  const pending = prepareAuthored(
    [first.definition, edit.base],
    epoch,
    new AbortController().signal,
    edit.previous,
  )
  jobs.shift()!.reply()
  const pair = await pending
  actions.applyPlacement(edit, edit.base, pair)
  actions.edit(first)
  const move = actions.state.edit!
  const proposal = { ...first.definition, time: { kind: 'relative' as const, offsetMs: 0 } }
  const planned = prepareAuthored([proposal, edit.base], epoch, new AbortController().signal, pair)
  jobs.shift()!.reply()
  const ready = await planned
  expect(() => actions.applyPlacement(move, first.definition, ready)).toThrow('changed')
  actions.applyPlacement(move, proposal, ready)
  actions.close()
  await settle()
  const before = app.authored.value
  const fixed = before.find(edit.base.id)
  const setup = app.observationSetup()
  const next = { ...setup, observation: { ...setup.observation, epochUtcMs: epoch + 60000 } }
  const done = vi.fn()
  app.openMap(next, done)
  expect(app.mapPreparation.value).toEqual({ error: '', progress: '1 of 2' })
  const cancelled = jobs.shift()!
  app.cancelMap()
  cancelled.reply()
  await settle()
  expect(app.authored.value).toBe(before)
  expect(app.observationSetup()).toEqual(setup)
  app.openMap(next, done)
  jobs.shift()!.reply(true)
  await settle()
  expect(app.mapPreparation.value?.error).toContain('calculated')
  expect(app.authored.value).toBe(before)
  expect(done).not.toHaveBeenCalled()
  app.retryMap()
  expect(jobs).toHaveLength(1)
  expect(jobs[0]!.job.entry.utcMs).toBe(epoch + 60000)
  jobs.shift()!.reply()
  await settle()
  expect(done).toHaveBeenCalledTimes(1)
  expect(app.mapPreparation.value).toBeNull()
  expect(app.authored.value.find(edit.base.id)).toBe(fixed)
  expect(app.authored.value.events[1]!.entry.utcMs).toBe(epoch + 60000)
  expect(app.canRestore.value).toBe(true)
  app.restoreExperiment()
  await settle()
  expect(ui.trial!.massMg).toBe(710)
  expect(ui.utcMs).toBe(epoch + 60000 + (utcMs - first.entry.utcMs))
})

it('renames an applied flight and undoes its label without solving or changing a parked study', async () => {
  const { app, actions, ui } = await workingTrial()
  const before = await app.captureWorkspace()
  assert(before.ok)
  const old = app.authored.value.events[0]!
  actions.list()
  actions.rename(old)
  actions.state.name = 'Ten seconds'
  await actions.confirm()
  const renamed = app.authored.value.events[0]!
  expect(renamed.definition).toMatchObject({ name: 'Ten seconds', version: 3, id: old.entry.id })
  expect(renamed.solution).toBe(old.solution)
  expect(renamed.emission).toBe(old.emission)
  expect(jobs).toHaveLength(0)
  actions.undo()
  await actions.confirm()
  expect(jobs).toHaveLength(0)
  expect(app.authored.value.events[0]!.solution).toBe(old.solution)
  expect(capture(app).meteors).toEqual([old.definition])
  actions.list()
  actions.rename(app.authored.value.events[0]!)
  actions.state.name = 'Changing sky'
  await actions.confirm()
  actions.close()
  await settle()
  const after = await app.captureWorkspace()
  assert(after.ok)
  expect(after.snapshot.previous).toEqual(before.snapshot.previous)
  app.restoreExperiment()
  await settle()
  expect(ui.trial!.massMg).toBe(710)
  actions.review()
  expect(actions.preview.value?.value?.definition).toMatchObject({
    name: 'Changing sky',
    id: old.entry.id,
    experiment: { massMg: 710 },
  })
})

it('rewinds off-camera authored crossings and recovers either source without rendering its original', async () => {
  const build = vi.spyOn(renderer, 'createRenderer')
  const app = await start()
  const sky = await build.mock.results[0]!.value
  build.mockRestore()
  sky.project = (direction: Parameters<typeof skyProjection>[1]) => {
    if (direction.altitudeDeg < 0) return null
    const point = skyProjection(app.view, direction, 1280 / 800)
    return point && Math.max(Math.abs(point.x), Math.abs(point.y)) <= 1
      ? { x: 50 + 50 * point.x, y: 50 - 50 * point.y }
      : null
  }
  const source = references.A08()
  const scene = revised(source, {
    sky: { ...source.sky, minimumMg: 1000 },
    meteors: source.meteors!.map((m) => ({ ...m, time: { kind: 'relative', offsetMs: 6533 } })),
  })
  const opening = app.activateScenario(scene)
  for (let i = 0; i < 2; i++) {
    await nextTick()
    jobs.shift()!.reply()
  }
  expect((await opening).ok).toBe(true)
  const active = app.authored.value
  const crossing = startUtc + 7289
  for (const [azimuth, altitude, id] of [
    [90, 0, null],
    [191, 68, 'authored:summer'],
    [349, 49, primary],
  ] as const) {
    Object.assign(app.view, { azimuth, altitude, fov: 22 })
    app.playing.value = true
    await nextTick()
    vi.advanceTimersByTime(crossing - startUtc)
    draw()
    const frame: FlightFrame = render.mock.calls.at(-1)![1]
    expect(frame.utcMs).toBe(crossing)
    expect(frame.flights.map((f) => f.entry.id)).toEqual([primary, 'authored:summer'])
    for (const f of frame.flights) expect(f).toBe(active.find(f.entry.id)!.solution)
    vi.advanceTimersByTime(1700)
    draw()
    app.playing.value = false
    await nextTick()
    expect(app.lastViewed.value?.flight.entry.id ?? null).toBe(id)
    if (id) {
      const at = app.lastViewed.value!.instant
      expect(app.inspectRecent()).toBe(true)
      await settle()
      expect(app.inspection.selected?.id).toBe(id)
      expect(app.inspection.utcMs).toBe(at)
      app.exitFlight('return')
    }
    app.skip(-10)
    expect(app.entryWindow.value!.utcMs).toBe(Math.floor(crossing - 8300))
    app.seekFlight(startUtc)
    expect(app.entryWindow.value!.utcMs).toBe(startUtc)
    expect(capture(app)).toStrictEqual(scene)
  }
})
