import { afterEach, assert, expect, it, vi } from 'vitest'
import { guideScenario } from '../../e2e/fixtures/guideScenario'
import type { Library, ResumedWorkspace, WorkingSnapshot } from '../persistence'
import { checkpointVersion, failure, success, summarizeCheckpoint } from '../persistence/contracts'
import { observationWorkspace } from '../persistence/workspace'
import { capture, start, settle, verifyOpeningFrame } from './observerTestHarness'
import { createAutomaticCheckpoints } from './automaticCheckpoints'
import { resumeWorkspace } from './resumeWorkspace'
import { workspaceDirectory } from './workspaceDirectory'
import { previousSessionOwner } from './previousSession'
import { useScenarioLinks } from './scenarioLinks'

const winter = guideScenario('watch')
const summer = guideScenario('watchPerseids')
const working = observationWorkspace(
  summer,
  summer.sky.epochUtcMs + 5375.125,
  { azimuth: 13, altitude: 70, fov: 17 },
  60,
)
function setup(snapshot: WorkingSnapshot = working) {
  const session = { owner: 'sky', revision: 'checkpoint', workspaceId: 'work' }
  const resume: ResumedWorkspace = {
    session,
    checkpoint: { ...session, version: checkpointVersion, modifiedAt: 555, snapshot },
    record: {
      id: 'sky',
      name: 'Different opening',
      scenario: winter,
      revision: 'definition',
      createdAt: 100,
      modifiedAt: 500,
    },
  }
  const summary = summarizeCheckpoint(resume.checkpoint, resume.record)
  assert(summary.ok)
  const readCheckpoint = vi
    .fn<Library['readCheckpoint']>()
    .mockResolvedValue(success(resume.checkpoint))
  const resumeWork = vi.fn<Library['resumeWork']>().mockResolvedValue(success(resume))
  const releaseCheckpoint = vi.fn<Library['releaseCheckpoint']>()
  const listWorkspaces = vi
    .fn<Library['listWorkspaces']>()
    .mockResolvedValue(success({ items: [summary.value], problems: [] }))
  const db = { readCheckpoint, resumeWork, releaseCheckpoint, listWorkspaces } as unknown as Library
  return {
    db,
    summary: summary.value,
    resume,
    readCheckpoint,
    resumeWork,
    releaseCheckpoint,
    listWorkspaces,
  }
}
afterEach(() => vi.restoreAllMocks())

it('offers an exact, paused previous session separately from saved observations', async () => {
  const ui = await start()
  const { db, resume, readCheckpoint, resumeWork, listWorkspaces } = setup()
  const session = { ...resume.session, owner: previousSessionOwner }
  const checkpoint = { ...resume.checkpoint, ...session }
  const row = summarizeCheckpoint(checkpoint, null, true)
  assert(row.ok)
  expect(row.value).toMatchObject({
    owner: previousSessionOwner,
    name: null,
    scenarioRevision: null,
    utcMs: working.observation.utcMs,
  })
  readCheckpoint.mockResolvedValue(success(checkpoint))
  resumeWork.mockResolvedValue(success({ session, checkpoint, record: null }))
  listWorkspaces.mockResolvedValue(success({ items: [row.value], problems: [] }))
  const research = useScenarioLinks()
  const legacy = createAutomaticCheckpoints(research, ui.captureWorkspace)
  const studies = workspaceDirectory(research, legacy)
  await studies.load(db)
  expect(studies.listing.value.items).toEqual([])
  legacy.close()
  const writer = createAutomaticCheckpoints(
    ui.links,
    ui.captureWorkspace,
    undefined,
    Promise.resolve(session),
  )
  const directory = workspaceDirectory(ui.links, writer)
  const startup = capture(ui)
  await directory.load(db)
  expect(directory.listing.value.items).toEqual([row.value])
  expect(capture(ui)).toEqual(startup)
  expect(ui.links.current.value.session).toBeNull()
  expect(await resumeWorkspace(ui, writer, db, row.value, () => true)).toEqual({ ok: true })
  expect(writer.owns(row.value)).toBe(true)
  expect(ui.links.current.value.record).toBeNull()
  expect(ui.links.current.value.custom).toBe(false)
  expect(ui.playing.value).toBe(false)
  expect(ui.view).toEqual(working.observation.view)
  expect(ui.rate.value).toBe(working.observation.rate)
  const resumed = await ui.captureWorkspace()
  assert(resumed.ok)
  expect(resumed.snapshot.observation.utcMs).toBe(working.observation.utcMs)
  expect(resumed.snapshot.scenario).toEqual(summer)
  writer.close()
})

it('keeps an older Perseid working sky, camera and opening linked to the newer Geminid definition through a guide', async () => {
  const ui = await start()
  const { db, summary, resume, releaseCheckpoint } = setup()
  const writer = createAutomaticCheckpoints(ui.links, ui.captureWorkspace)
  expect(await resumeWorkspace(ui, writer, db, summary, () => true)).toEqual({ ok: true })
  const link = ui.links.current.value
  expect(link.record?.scenario).toEqual(winter)
  expect(link.session).toBe(resume.session)
  expect(link.diverged).toBe(true)
  expect(ui.rate.value).toBe(60)
  expect(ui.playing.value).toBe(false)
  expect(capture(ui)).toEqual(summer)
  expect(ui.view).toEqual(working.observation.view)
  expect(writer.status.value.phase).toBe('saved')
  ui.launchExample('watch')
  await settle()
  expect(ui.links.current.value.session).toBeNull()
  ui.leaveExample()
  await settle()
  expect(ui.links.current.value).toBe(link)
  expect(capture(ui)).toEqual(summer)
  expect(releaseCheckpoint).not.toHaveBeenCalled()
  writer.close()
})

it('refuses a changed review without installing any of the new sky', async () => {
  const ui = await start()
  const original = capture(ui)
  const { db, summary, resumeWork, releaseCheckpoint } = setup()
  const writer = createAutomaticCheckpoints(ui.links, ui.captureWorkspace)
  resumeWork.mockResolvedValue(failure('conflict', 'New work'))
  expect(await resumeWorkspace(ui, writer, db, summary, () => true)).toMatchObject({
    ok: false,
    reason: 'conflict',
  })
  expect(resumeWork).toHaveBeenCalledWith(summary)
  expect(verifyOpeningFrame).not.toHaveBeenCalled()
  expect(releaseCheckpoint).not.toHaveBeenCalled()
  expect(ui.playing.value).toBe(true)
  expect(capture(ui)).toEqual(original)
  expect(writer.status.value.phase).toBe('idle')
})

it('retires the provisional handle on failed presentation and keeps the old visit usable', async () => {
  const ui = await start()
  const link = ui.links.current.value
  const original = capture(ui)
  const { db, summary, resume, releaseCheckpoint } = setup()
  const writer = createAutomaticCheckpoints(ui.links, ui.captureWorkspace)
  verifyOpeningFrame.mockImplementationOnce(() => {
    throw new Error('GPU unavailable')
  })
  expect(await resumeWorkspace(ui, writer, db, summary, () => true)).toMatchObject({
    ok: false,
    reason: 'failed',
  })
  expect(releaseCheckpoint).toHaveBeenCalledExactlyOnceWith(resume.session)
  expect(ui.links.current.value).toBe(link)
  expect(capture(ui)).toEqual(original)
  expect(ui.playing.value).toBe(true)
  expect(ui.activation.value).toBe('idle')
})

it('releases a late session granted after cancellation during the final revision check', async () => {
  const ui = await start()
  const { db, summary, resume, resumeWork, releaseCheckpoint } = setup()
  const writer = createAutomaticCheckpoints(ui.links, ui.captureWorkspace)
  let finish!: () => void
  resumeWork.mockImplementation(
    () =>
      new Promise((done) => {
        finish = () => done(success(resume))
      }),
  )
  const pending = resumeWorkspace(ui, writer, db, summary, () => true)
  await vi.waitFor(() => expect(resumeWork).toHaveBeenCalledOnce())
  ui.cancelActivation()
  expect(await pending).toMatchObject({ ok: false, reason: 'canceled' })
  finish()
  await vi.waitFor(() => expect(releaseCheckpoint).toHaveBeenCalledExactlyOnceWith(resume.session))
  expect(ui.links.current.value.session).toBeNull()
  expect(verifyOpeningFrame).not.toHaveBeenCalled()
})

it('drops stale discovery and never takes authority over a preview', async () => {
  const ui = await start()
  const { db, summary, listWorkspaces, resumeWork, readCheckpoint } = setup()
  const writer = createAutomaticCheckpoints(ui.links, ui.captureWorkspace)
  const discovery = workspaceDirectory(ui.links, writer)
  let complete!: () => void
  listWorkspaces.mockImplementationOnce(
    () =>
      new Promise((resolve) => {
        complete = () => resolve(success({ items: [summary], problems: [] }))
      }),
  )
  const pending = discovery.load(db)
  discovery.cancel()
  complete()
  await pending
  expect(discovery.listing.value.items).toHaveLength(0)
  await discovery.load(db)
  expect(discovery.listing.value.items).toEqual([summary])
  expect(ui.links.current.value.session).toBeNull()
  expect(readCheckpoint).not.toHaveBeenCalled()
  expect(resumeWork).not.toHaveBeenCalled()
})
