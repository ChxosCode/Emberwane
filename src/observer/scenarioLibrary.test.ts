import { afterEach, expect, it, vi } from 'vitest'
import type { LibrarySummary, LocalScenario, Result } from '../persistence'
import { resolveTime, type Scenario } from '../scenarios'
import { capture, settle, start } from './observerTestHarness'
import { changedSky, skyLink } from './scenarioLinks'
import { useScenarioLibrary } from './useScenarioLibrary'

const { connect, read, create, promote, copyWithWorkspace, readCheckpoint } = vi.hoisted(() => ({
  connect: vi.fn(),
  read: vi.fn(),
  create: vi.fn(),
  promote: vi.fn(),
  copyWithWorkspace: vi.fn(),
  readCheckpoint: vi.fn(),
}))
vi.mock('../components/ScenarioLibrary.vue', async () => ({
  default: {},
  reviewSavedSky: (await import('../scenarios/file')).reviewSavedSky,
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
async function setup(drafts?: Parameters<typeof useScenarioLibrary>[3], guided = false) {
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
    update: vi.fn().mockResolvedValue(success(saved)),
    create,
    promote,
    copyWithWorkspace,
    readCheckpoint,
    close: vi.fn(),
    releaseCheckpoint: vi.fn(),
    list: async () => success({ items: [summary], problems: [] }),
  }
  connect.mockResolvedValue(success(repo))
  read.mockResolvedValue(success(saved))
  create.mockImplementation((name: string, value: Scenario) => success(record(name, value)))
  readCheckpoint.mockResolvedValue({ ok: false, reason: 'missing' })
  const message = vi.fn()
  return {
    ...useScenarioLibrary(app, message, undefined, drafts, guided),
    app,
    sky,
    saved,
    summary,
    message,
    repo,
  }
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

it('never infers ownership of an unnamed study from an identical sky', async () => {
  const { ui, sky } = await setup()
  readCheckpoint.mockResolvedValue(success({ revision: 'first', snapshot: { scenario: sky } }))
  ui.begin('create')
  await flush()
  ui.submit()
  await flush()
  expect(create).toHaveBeenCalledOnce()
  expect(readCheckpoint).not.toHaveBeenCalled()
  expect(promote).not.toHaveBeenCalled()
})

it('moves and then forks only the explicitly owned private session', async () => {
  const { ui, sky, saved, app, repo } = await setup()
  const first = { owner: null, workspaceId: 'work', revision: 'first' }
  const moved = { owner: saved.id, workspaceId: 'work', revision: 'second' }
  const next = { owner: 'Variation', workspaceId: 'other', revision: 'new' }
  app.links.current.value.session = first
  promote.mockResolvedValue(success({ record: saved, session: moved }))
  copyWithWorkspace.mockResolvedValue(success({ record: record('Variation', sky), session: next }))
  ui.begin('create')
  await flush()
  ui.name = 'Winter'
  ui.submit()
  await flush()
  expect(promote).toHaveBeenCalledWith('Winter', sky, first)
  expect(app.links.current.value.session).toBe(moved)
  ui.begin('copy')
  await flush()
  ui.name = 'Variation'
  ui.submit()
  await flush()
  expect(copyWithWorkspace).toHaveBeenCalledWith('Variation', sky, moved)
  expect(app.links.current.value.session).toBe(next)
  expect(create).not.toHaveBeenCalled()
  app.launchExample('watchPerseids')
  await settle()
  expect(app.links.current.value.session).toBeNull()
  app.leaveExample()
  await settle()
  expect(app.links.current.value.session).toBe(next)
  expect(repo.releaseCheckpoint).not.toHaveBeenCalled()
  app.links.forget('Variation')
  expect(app.links.current.value.session).toBeNull()
  expect(repo.releaseCheckpoint).toHaveBeenCalledWith(next)
})

it('protects the changes behind a temporary guide only for a permanent replacement', async () => {
  const { ui, app, protect } = await setup()
  app.inspection.paths = !app.inspection.paths
  app.launchExample('watchPerseids')
  await settle()
  const replace = vi.fn()
  protect(replace, 'guide')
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

it('names the visit and parked observation without committing a return until the visit is saved', async () => {
  const { ui, app, protect, sky, saved } = await setup(undefined, true)
  app.links.current.value.record = saved
  app.links.visit(sky)
  app.links.current.value.baseline = sky
  app.inspection.paths = !sky.presentation.paths
  const leave = vi.fn()
  const request = () => protect(leave, 'guide', { current: 'First light' })
  request()
  await flush()
  expect(ui.page).toBe('guard')
  expect(ui.visitDecision).toMatchObject({
    title: 'Leave First light?',
    discard: 'Leave without saving',
    save: 'Save visit and return',
  })
  expect(ui.warning).toContain('“Winter” in Chicago')
  expect(ui.warning).not.toContain('experiment')
  ui.back()
  expect(leave).not.toHaveBeenCalled()
  expect(ui.visitDecision).toBeNull()
  request()
  await flush()
  ui.saveInstead()
  await flush()
  expect(ui.page).toBe('create')
  expect(ui.visitDecision?.afterSave).toContain('“Winter” in Chicago')
  expect(leave).not.toHaveBeenCalled()
  ui.name = 'A different sky'
  ui.saveSnapshot(ui.opening!.opening, 'new')
  await flush()
  expect(leave).toHaveBeenCalledOnce()
  expect(ui.visitDecision).toBeNull()
  expect(app.links.origin()?.link.record).toEqual(saved)
})

it('distinguishes switching visits from replacing an unnamed sky', async () => {
  const { ui, app, protect, sky } = await setup(undefined, true)
  app.links.visit(sky)
  app.links.current.value.baseline = sky
  app.inspection.paths = !sky.presentation.paths
  const proceed = vi.fn()
  protect(proceed, 'guide', { current: 'First light', next: 'Milky Way core' })
  await flush()
  expect(ui.visitDecision).toMatchObject({
    title: 'Switch to Milky Way core?',
    discard: 'Switch without saving',
    save: 'Save visit and switch',
  })
  expect(ui.warning).toContain('First light')
  expect(ui.warning).toContain('return to Chicago')
  ui.back()
  protect(proceed, 'replace')
  await flush()
  expect(ui.visitDecision).toBeNull()
  expect(ui.warning).toContain('unnamed sky')
  expect(proceed).not.toHaveBeenCalled()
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

it('a changed or missing private study cannot detach the named sky on copy failure', async () => {
  const { app, saved, ui, repo } = await setup()
  const session = { owner: saved.id, workspaceId: 'work', revision: 'old' }
  const link = app.links.current.value
  link.session = session
  link.record = saved
  copyWithWorkspace.mockResolvedValue({
    ok: false,
    reason: 'missing',
    message: 'No checkpoint saved.',
  })
  ui.begin('copy')
  await flush()
  ui.submit()
  await flush()
  expect(ui.error).toBe('No checkpoint saved.')
  expect(link.record).toBe(saved)
  expect(ui.active).toBe(saved)
  expect(link.session).toBe(session)
  expect(repo.releaseCheckpoint).not.toHaveBeenCalled()
  ui.back()
  app.links.start(null)
  expect(repo.releaseCheckpoint).toHaveBeenCalledWith(session)
  expect(link.session).toBeNull()
})

it('compares the reviewed definition with a stale live sky even after refreshing the listing', async () => {
  const { ui, app, saved, sky, summary, explore, sync } = await setup()
  app.links.current.value.record = saved
  app.scenarioOpening.value = sky.opening
  app.view.azimuth = 100
  sync()
  expect(ui.dirty).toBe(false)
  explore(true)
  ui.begin('list')
  await flush()
  const other = { ...saved, revision: 'next', name: 'Another title' }
  const refreshed = { ...summary, revision: 'next', name: other.name }
  read.mockResolvedValueOnce(success(other))
  ui.reviewExport(refreshed)
  await flush()
  expect(ui.fileChanged).toBe(false)
  expect(ui.workingOpeningUtcMs).toBe(resolveTime(sky.sky.epochUtcMs, sky.opening.time))
  ui.back()
  expect(ui.workingOpeningUtcMs).toBeNull()
  const revised = { ...sky, sky: { ...sky.sky, seed: 37 } }
  read.mockResolvedValueOnce(success({ ...other, scenario: revised }))
  ui.reviewExport(refreshed)
  await flush()
  expect(ui.filePreview?.scenario).toEqual(revised)
  expect(ui.fileChanged).toBe(true)
  expect(ui.active).toBe(saved)
  expect(app.seed.value).toBe(sky.sky.seed)
})

it('returns to the standalone library list after canceling a save with no Explore dialog', async () => {
  const { ui } = await setup()
  ui.begin('list')
  await flush()
  ui.begin('create')
  await flush()
  expect(ui.page).toBe('create')
  ui.back()
  expect(ui.host).toBe('standalone')
  expect(ui.page).toBe('list')
  ui.close()
  expect(ui.host).toBeNull()
})

it('returns from a canceled export only to its caller and releases it on a stale revision retry', async () => {
  const { ui, app, saved } = await setup()
  app.links.current.value.record = saved
  const resume = vi.fn()
  ui.shareSaved(resume)
  await flush()
  ui.back()
  expect(ui.host).toBeNull()
  expect(resume).toHaveBeenCalledOnce()

  ui.shareSaved(resume)
  await flush()
  ui.close()
  ui.shareSaved()
  await flush()
  ui.back()
  expect(resume).toHaveBeenCalledOnce()

  read.mockResolvedValueOnce(success({ ...saved, revision: 'new' }))
  ui.shareSaved(resume)
  await flush()
  expect(ui.filePreview).toBeNull()
  expect(ui.error).toMatch(/changed/)
  ui.retry()
  await flush()
  expect(ui.page).toBe('list')
  ui.back()
  expect(ui.host).toBeNull()
  expect(resume).toHaveBeenCalledOnce()
})

it('checks parked edits before closing the launcher or writing a named sky', async () => {
  const drafts = vi.fn<(commit: (covered: boolean) => void) => void>()
  const { ui, app, repo, saved } = await setup(drafts)
  app.links.current.value.record = saved
  const accepted = vi.fn()
  ui.begin('update', accepted)
  await flush()
  expect(accepted).not.toHaveBeenCalled()
  expect(ui.host).toBeNull()
  expect(repo.update).not.toHaveBeenCalled()
  drafts.mock.calls[0]![0](false)
  await flush()
  expect(accepted).toHaveBeenCalledOnce()
  expect(repo.update).toHaveBeenCalledOnce()
  expect(drafts).toHaveBeenCalledOnce()
})

it('excludes an already reviewed setup only, retaining guards for other edits', async () => {
  const { ui, app, protect, repo, saved } = await setup((commit) => commit(true))
  const proceed = vi.fn()
  app.links.current.value.record = saved
  vi.spyOn(app, 'hasObservationDrafts').mockImplementation((skipSetup) => !skipSetup)
  protect(proceed)
  expect(proceed).toHaveBeenCalledOnce()
  app.inspection.paths = !app.inspection.paths
  protect(proceed)
  await flush()
  expect(ui.page).toBe('guard')
  expect(proceed).toHaveBeenCalledOnce()
  ui.saveInstead()
  await flush()
  expect(repo.update).toHaveBeenCalledOnce()
  expect(proceed).toHaveBeenCalledTimes(2)
})
