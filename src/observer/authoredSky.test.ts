import { expect, it, vi } from 'vitest'
import { capture, draw, jobs, render, settle, start } from './observerTestHarness'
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
