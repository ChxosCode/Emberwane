import { afterEach, expect, it, vi } from 'vitest'
import type { Checkpoint, Library, LibrarySummary, WorkingSnapshot } from '../persistence'
import {
  checkpointVersionFor,
  failure,
  success,
  summarizeCheckpoint,
} from '../persistence/contracts'
import { reviewSavedSky } from '../scenarios/file'
import { createAutomaticCheckpoints } from './automaticCheckpoints'
import { capture, settle, start } from './observerTestHarness'
import { previousSessionOwner } from './previousSession'
import { useScenarioLibrary } from './useScenarioLibrary'

const connect = vi.hoisted(() => vi.fn())
vi.mock('../components/ScenarioLibrary.vue', () => ({
  default: {},
  openLibrary: connect,
  suggestCopyName: (name: string) => name + ' copy',
}))
vi.mock('./savedPhotos', () => ({
  savedPhotos: () => ({ save: vi.fn(), dispose: vi.fn() }),
}))

afterEach(() => vi.restoreAllMocks())

async function flush() {
  await vi.dynamicImportSettled()
  await vi.advanceTimersByTimeAsync(0)
}

async function setup() {
  const app = await start()
  app.playing.value = false
  await settle()
  const sky = capture(app)
  const source = await app.captureWorkspace()
  if (!source.ok) throw Error(source.message)
  const snapshot: WorkingSnapshot = {
    ...source.snapshot,
    observation: {
      ...source.snapshot.observation,
      drafts: [{ editor: 'camera', field: 'azimuth', text: 'unfinished' }],
    },
  }
  const identity = { workspaceId: 'private', revision: 'v1', owner: previousSessionOwner }
  const checkpoint: Checkpoint = {
    ...identity,
    snapshot,
    modifiedAt: 1,
    version: checkpointVersionFor(sky),
  }
  const create = vi.fn<Library['create']>(async (name, scenario) =>
    success({ id: 'copy', name, scenario, createdAt: 1, modifiedAt: 1, revision: 'saved' }),
  )
  const readCheckpoint = vi.fn<Library['readCheckpoint']>(async () => success(checkpoint))
  const acquire = vi.fn<Library['acquireCheckpoint']>(async () =>
    success({ session: identity, checkpoint }),
  )
  const remove = vi.fn<Library['remove']>()
  const listWorkspaces = vi.fn<Library['listWorkspaces']>(async () =>
    success({ items: [], problems: [] }),
  )
  const db = {
    create,
    remove,
    acquireCheckpoint: acquire,
    readCheckpoint,
    releaseCheckpoint() {},
    close() {},
    list: async () => success({ items: [], problems: [] }),
    listWorkspaces,
    reviewUnavailable: async (owner: string | null) =>
      success({ owner, name: null, reason: 'invalid', modifiedAt: 1 }),
    discardUnavailable: async () => success(undefined),
  } as unknown as Library
  connect.mockResolvedValue(success(db))
  const writer = createAutomaticCheckpoints(
    app.links,
    async () => ({ ok: true, snapshot }),
    async () => success(db),
    Promise.resolve(null),
  )
  const { ui, protect } = useScenarioLibrary(app, vi.fn(), writer, undefined, true)
  const proceed = vi.fn()
  async function saveGuard() {
    await flush()
    expect(ui.page).toBe('guard')
    ui.saveInstead()
    await flush()
    ui.name = 'Applied observation'
    ui.saveSnapshot(ui.opening!.opening, 'new')
    await flush()
    expect(create).toHaveBeenCalledOnce()
    expect(JSON.stringify(create.mock.calls[0])).not.toContain('unfinished')
  }
  return {
    app,
    sky,
    writer,
    ui,
    protect,
    proceed,
    saveGuard,
    create,
    acquire,
    readCheckpoint,
    listWorkspaces,
    checkpoint,
    remove,
  }
}

it('lets a regular snapshot succeed without clearing a competing private session or its review', async () => {
  const { app, writer, ui, acquire, create, readCheckpoint } = await setup()
  vi.spyOn(app, 'hasObservationDrafts').mockReturnValue(true)
  acquire.mockResolvedValue(failure('conflict', 'Other tab'))
  writer.mark('draft')
  ui.begin('create')
  await flush()
  ui.saveSnapshot(ui.opening!.opening, 'new')
  await flush()
  expect(ui.host).toBeNull()
  expect(create).toHaveBeenCalledOnce()
  expect(ui.canResolve).toBe(true)
  expect(ui.checkpointAction).toBe('Review work')
  expect(readCheckpoint).not.toHaveBeenCalled()
  expect(writer.unprotected(app.links.current.value, true)).toBe(true)
  writer.close()
})

it('cancels a nested replacement without losing the save editor or its return to the library', async () => {
  const { writer, ui, acquire, listWorkspaces, checkpoint } = await setup()
  const row = summarizeCheckpoint(checkpoint, null, true)
  if (!row.ok) throw Error(row.message)
  listWorkspaces.mockResolvedValue(success({ items: [row.value], problems: [] }))
  acquire.mockResolvedValue(failure('conflict', 'Other tab'))
  writer.mark('draft')
  await writer.flush()
  ui.begin('list')
  await flush()
  ui.begin('create')
  await flush()
  ui.name = 'Private return'
  const opening = ui.opening
  ui.checkWork()
  await flush()
  ui.reviewReplace()
  expect(ui.page).toBe('replaceWork')
  ui.back()
  expect(ui.page).toBe('create')
  expect(ui.name).toBe('Private return')
  expect(ui.opening).toBe(opening)
  ui.back()
  expect(ui.page).toBe('list')
  expect(ui.host).toBe('standalone')
  writer.close()
})

it.each(['live', 'parked'])(
  'continues a replacement after verifying the exact %s private draft',
  async (where) => {
    const { app, sky, writer, protect, proceed, saveGuard, readCheckpoint } = await setup()
    writer.mark('draft')
    if (where === 'parked') {
      writer.depart()
      app.links.visit(sky, true)
    } else vi.spyOn(app, 'hasObservationDrafts').mockReturnValue(true)
    protect(proceed)
    await saveGuard()
    expect(readCheckpoint).toHaveBeenCalledWith(previousSessionOwner)
    expect(proceed).toHaveBeenCalledOnce()
    writer.close()
  },
)

it.each(['conflict', 'interrupted', 'stale', 'temporary'])(
  'keeps the applied save and waits for a draft decision after %s protection',
  async (reason) => {
    const {
      app,
      sky,
      writer,
      ui,
      protect,
      proceed,
      saveGuard,
      create,
      acquire,
      readCheckpoint,
      checkpoint,
    } = await setup()
    vi.spyOn(app, 'hasObservationDrafts').mockReturnValue(true)
    if (reason === 'temporary') app.links.visit(sky)
    if (reason === 'conflict') acquire.mockResolvedValueOnce(failure('conflict', 'Other tab'))
    if (reason === 'stale')
      readCheckpoint.mockResolvedValueOnce(success({ ...checkpoint, revision: 'v2' }))
    if (reason === 'interrupted') readCheckpoint.mockRejectedValueOnce(Error('Interrupted'))
    writer.mark('draft')
    protect(proceed)
    await saveGuard()
    expect(ui.page).toBe('guard')
    expect(ui.warning).toContain('Unfinished fields')
    expect(ui.canSave).toBe(false)
    expect(proceed).not.toHaveBeenCalled()
    ui.saveInstead()
    expect(create).toHaveBeenCalledOnce()
    if (reason === 'temporary') {
      expect(acquire).not.toHaveBeenCalled()
      ui.back()
      expect(proceed).not.toHaveBeenCalled()
    } else {
      ui.discard()
      expect(proceed).toHaveBeenCalledOnce()
    }
    writer.close()
  },
)

it('keeps the reviewed import and the typed save name through a nested unavailable-work review', async () => {
  const { app, ui, sky, writer } = await setup()
  const activate = vi.spyOn(app, 'activateScenario').mockResolvedValue({ ok: true, scenario: sky })
  app.inspection.paths = !app.inspection.paths
  ui.begin('list')
  await flush()
  ui.page = 'importFile'
  ui.filePreview = reviewSavedSky('Incoming', sky)
  ui.openFile()
  await flush()
  ui.saveInstead()
  await flush()
  ui.name = 'Keep my title'
  const opening = ui.opening!
  ui.reviewUnavailable(null)
  await flush()
  ui.keepWork()
  expect(ui.name).toBe('Keep my title')
  expect(ui.opening).toBe(opening)
  ui.saveSnapshot(opening.opening, 'new')
  await flush()
  expect(activate).toHaveBeenCalledExactlyOnceWith(sky)
  writer.close()
})

it('returns to the same editor and library after explicitly discarding an unavailable legacy row', async () => {
  const { ui, writer } = await setup()
  ui.begin('list')
  await flush()
  ui.begin('create')
  await flush()
  const opening = ui.opening
  ui.name = 'Keep my fields'
  ui.reviewUnavailable(null)
  await flush()
  ui.confirmUnavailable()
  ui.discardUnavailable()
  await flush()
  expect(ui.page).toBe('create')
  expect(ui.name).toBe('Keep my fields')
  expect(ui.opening).toBe(opening)
  ui.back()
  expect(ui.page).toBe('list')
  expect(ui.host).toBe('standalone')
  writer.close()
})

it('refuses deletion when the private-work lookup was interrupted', async () => {
  const { ui, readCheckpoint, remove, writer } = await setup()
  ui.begin('list')
  await flush()
  readCheckpoint.mockResolvedValueOnce(failure('interrupted', 'No review'))
  const item: LibrarySummary = {
    id: 'named',
    name: 'Saved',
    revision: 'v1',
    createdAt: 1,
    modifiedAt: 1,
    openingUtcMs: 1,
    landscapeId: 'open-sky',
    showerId: 'GEM',
  }
  ui.edit('delete', item)
  await flush()
  expect(ui.error).not.toBe('')
  ui.submit()
  await flush()
  expect(remove).not.toHaveBeenCalled()
  writer.close()
})
