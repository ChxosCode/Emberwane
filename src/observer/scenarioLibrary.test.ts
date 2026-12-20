import { afterEach, expect, it, vi } from 'vitest'
import type { LibrarySummary, LocalScenario, Result } from '../persistence'
import type { Scenario } from '../scenarios'
import { capture, settle, start } from './observerTestHarness'
import { changedSky, skyLink } from './scenarioLinks'
import { useScenarioLibrary } from './useScenarioLibrary'

const { connect, read, create, promote, readCheckpoint } = vi.hoisted(() => ({
  connect: vi.fn(),
  read: vi.fn(),
  create: vi.fn(),
  promote: vi.fn(),
  readCheckpoint: vi.fn(),
}))
vi.mock('../components/ScenarioLibrary.vue', () => ({
  default: {},
  openLibrary: connect,
  suggestCopyName: (name: string) => name + ' copy',
}))

afterEach(() => vi.resetAllMocks())
function record(name: string, scenario: Scenario): LocalScenario {
  return { id: name, name, scenario, revision: 'saved', createdAt: 1, modifiedAt: 1 }
}
const success = <T>(value: T): Result<T> => ({ ok: true, value })
function deferRecord() {
  let resolve!: (value: Result<LocalScenario>) => void
  const promise = new Promise<Result<LocalScenario>>((accept) => (resolve = accept))
  return { promise, resolve }
}
async function setup() {
  const app = await start()
  app.playing.value = false
  await settle()
  const sky = capture(app)
  const saved = record('Winter', sky)
  const summary: LibrarySummary = {
    ...saved,
    showerId: 'GEM',
    landscapeId: 'open-prairie',
    openingUtcMs: sky.sky.epochUtcMs,
  }
  const repo = {
    read,
    create,
    promote,
    readCheckpoint,
    close: vi.fn(),
    list: async () => success({ items: [summary], problems: [] }),
  }
  connect.mockResolvedValue(success(repo))
  read.mockResolvedValue(success(saved))
  create.mockImplementation((name: string, value: Scenario) => success(record(name, value)))
  readCheckpoint.mockResolvedValue({ ok: false, reason: 'missing' })
  const message = vi.fn()
  return { ...useScenarioLibrary(app, message), app, sky, saved, summary, message }
}

async function flush() {
  await vi.dynamicImportSettled()
  await vi.advanceTimersByTimeAsync(0)
}

it('visiting Explore checks committed changes without opening storage or tracking navigation', async () => {
  const { sync, app, ui, sky } = await setup()
  const link = skyLink(sky)
  app.view.fov = 32
  app.skip(10)
  app.rate.value = 10
  sync()
  expect(ui.dirty).toBe(false)
  app.inspection.paths = !sky.presentation.paths
  sync()
  expect(ui.dirty).toBe(true)
  app.inspection.paths = sky.presentation.paths
  sync()
  expect(ui.dirty).toBe(false)
  expect(changedSky(link, { ...sky, sky: { ...sky.sky, seed: 11 } })).toBe(true)
  expect(connect).not.toHaveBeenCalled()
})

it('binds only after a successful write, without reinstalling the observation', async () => {
  const { ui, app, message, sky } = await setup()
  const revision = app.observationRevision.value
  const save = deferRecord()
  create.mockReturnValueOnce(save.promise)
  ui.begin('create')
  await flush()
  ui.name = 'Winter'
  ui.submit()
  ui.submit()
  await flush()
  expect(create).toHaveBeenCalledTimes(1)
  expect(ui.active).toBeNull()
  expect(message).not.toHaveBeenCalled()
  save.resolve(success(record('Winter', sky)))
  await flush()
  expect(ui.active?.name).toBe('Winter')
  expect(app.observationRevision.value).toBe(revision)
  expect(message).toHaveBeenCalledOnce()
  app.skip(10)
  app.view.azimuth = 23
  expect(capture(app).opening).toEqual(sky.opening)
  ui.begin('copy')
  await flush()
  expect(ui.opening?.opening).toEqual(sky.opening)
  ui.currentView = true
  expect(ui.opening?.opening.view.azimuth).toBe(23)
  ui.back()
  expect(capture(app).opening).toEqual(sky.opening)
})

it('cancels an outstanding read without a late activation', async () => {
  const { ui, app, saved, summary } = await setup()
  const pending = deferRecord()
  const open = vi.spyOn(app, 'activateScenario')
  read.mockReturnValueOnce(pending.promise)
  ui.begin('list')
  await flush()
  ui.open(summary)
  await flush()
  expect(read).toHaveBeenCalled()
  ui.back()
  pending.resolve(success(saved))
  await flush()
  expect(open).not.toHaveBeenCalled()
  expect(ui.host).toBeNull()
})

it('moves an eligible unnamed checkpoint once and leaves an unrelated one alone', async () => {
  const { ui, sky, saved, app } = await setup()
  readCheckpoint.mockResolvedValue(success({ revision: 'first', snapshot: { scenario: sky } }))
  promote.mockResolvedValue(success(saved))
  ui.begin('create')
  await flush()
  ui.name = 'Winter'
  ui.submit()
  await flush()
  expect(promote).toHaveBeenCalledWith('Winter', sky, 'first')
  expect(create).not.toHaveBeenCalled()
  app.openMap({ ...app.observationSetup(), seed: 123 })
  await settle()
  ui.begin('create')
  await flush()
  ui.submit()
  await flush()
  expect(promote).toHaveBeenCalledOnce()
  expect(create).toHaveBeenCalledOnce()
})

it('protects the changes behind a temporary guide only for a permanent replacement', async () => {
  const { ui, app, protect } = await setup()
  app.inspection.paths = !app.inspection.paths
  app.launchExample('watchPerseids')
  await settle()
  const replace = vi.fn()
  protect(replace, true)
  expect(replace).toHaveBeenCalledOnce()
  protect(replace)
  await flush()
  expect(ui.page).toBe('guard')
  ui.saveInstead()
  await flush()
  expect(ui.opening?.sky.shower.id).toBe('GEM')
  ui.back()
  expect(replace).toHaveBeenCalledOnce()
  expect(capture(app).sky.shower.id).toBe('PER')
  protect(replace)
  await flush()
  ui.discard()
  expect(replace).toHaveBeenCalledTimes(2)
})

it('renaming a newer row cannot give a stale live or parked sky permission to overwrite it', async () => {
  const { app, sky, saved } = await setup()
  const { links } = app
  links.current.value.record = saved
  const otherSky = { ...sky, sky: { ...sky.sky, seed: 42 } }
  const other = { ...saved, scenario: otherSky, name: 'Renamed elsewhere', revision: 'third' }
  links.rename(other, 'second')
  expect(links.current.value.record).toEqual({ ...saved, name: other.name })
  links.visit(sky)
  links.rename({ ...other, name: 'Same ID' }, 'third')
  expect(links.origin()?.link.record?.revision).toBe(saved.revision)
  links.leave()
  expect(links.current.value.record?.scenario).toEqual(sky)
  expect(changedSky(links.current.value, sky)).toBe(false)
  expect(changedSky(links.current.value, otherSky)).toBe(true)
  links.rename({ ...saved, revision: 'valid' }, saved.revision)
  expect(links.current.value.record?.revision).toBe('valid')
})

it('keeps an unready custom observation protected without writing incomplete settings', async () => {
  const { ui, app, protect } = await setup()
  app.openMap({ ...app.observationSetup(), seed: 432 })
  await settle()
  const proceed = vi.fn()
  vi.spyOn(app, 'captureScenario').mockReturnValue({
    ok: false,
    reason: 'transition',
    message: 'Wait for the landscape.',
  })
  protect(proceed)
  await flush()
  expect(ui.page).toBe('guard')
  ui.saveInstead()
  await flush()
  expect(ui.error).toBe('Wait for the landscape.')
  expect(create).not.toHaveBeenCalled()
  ui.back()
  expect(proceed).not.toHaveBeenCalled()
})

it('keeps both a changed example and its parked original protected during replacement', async () => {
  const { ui, app, saved, protect } = await setup()
  app.links.current.value.record = saved
  app.inspection.paths = !app.inspection.paths
  app.launchExample('watchPerseids')
  await settle()
  app.links.current.value.record = record('Summer', capture(app))
  app.inspection.paths = !app.inspection.paths
  const proceed = vi.fn()
  protect(proceed)
  await flush()
  expect(ui.warning).toContain('Summer')
  expect(ui.canReload).toBe(false)
  ui.discard()
  await flush()
  expect(ui.warning).toContain('Winter')
  ui.back()
  expect(proceed).not.toHaveBeenCalled()
  expect(app.links.current.value.record.name).toBe('Summer')
  expect(app.links.origin()?.link.record).toEqual(saved)
})
