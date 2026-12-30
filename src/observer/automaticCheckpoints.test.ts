import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { guideScenario } from '../../e2e/fixtures/guideScenario'
import type {
  Library,
  LocalScenario,
  OwnedCheckpoint,
  Result,
  UnavailableReview,
  WorkingSnapshot,
  WorkspaceSession,
  WorkspaceSummary,
} from '../persistence'
import { success, failure, checkpointVersion } from '../persistence/contracts'
import { observationWorkspace } from '../persistence/workspace'
import { sampleWorkspace } from '../persistence/workspaceFixture'
import { createAutomaticCheckpoints } from './automaticCheckpoints'
import { previousSessionOwner } from './previousSession'
import { useScenarioLinks } from './scenarioLinks'
import type { WorkspaceCapture } from './workspaceCapture'

const sky = guideScenario()
const plain = observationWorkspace(sky, sky.sky.epochUtcMs, sky.opening.view, 1)
const flight = sampleWorkspace(sky, 'flight')
const train = sampleWorkspace(sky, 'train')
const recovery = sampleWorkspace(sky, 'recovery')
function record(id: string): LocalScenario {
  return { id, name: id, createdAt: 1, modifiedAt: 1, revision: 'v1', scenario: sky }
}
function owned(
  owner: string | null,
  snapshot: WorkingSnapshot,
  revision = '1',
  workspaceId = 'a',
): OwnedCheckpoint {
  const session = { owner, workspaceId, revision }
  return {
    session,
    checkpoint: { ...session, snapshot, version: checkpointVersion, modifiedAt: 1 },
  }
}
function summary({ session, checkpoint }: OwnedCheckpoint): WorkspaceSummary {
  const { owner } = session
  return {
    ...session,
    name: owner,
    scenarioRevision: owner ? 'v1' : null,
    modifiedAt: checkpoint.modifiedAt,
    kind: checkpoint.snapshot.kind,
    showerId: sky.sky.shower.id,
    landscapeId: sky.sky.landscapeId,
    utcMs: checkpoint.snapshot.observation.utcMs,
    diverged: false,
  }
}
function unavailable(owner: string | null = null): UnavailableReview {
  return { owner, name: owner, reason: 'incompatible', modifiedAt: null }
}
function later<T>() {
  let resolve!: (value: T) => void
  const promise = new Promise<T>((done) => {
    resolve = done
  })
  return { resolve, promise }
}
function setup(previous?: WorkspaceSession | null) {
  const links = useScenarioLinks()
  links.start(sky)
  const link = links.current.value
  const session = owned(null, flight)
  const acquire = vi.fn<Library['acquireCheckpoint']>(async () => success(session))
  const write = vi.fn<Library['writeCheckpoint']>(async (s, snapshot) =>
    success(owned(s.owner, snapshot, String(Number(s.revision) + 1), s.workspaceId)),
  )
  const copy = vi.fn<Library['copyWithWorkspace']>()
  const promote = vi.fn<Library['promote']>()
  const discardWork = vi.fn<Library['discardWork']>(async () => success(undefined))
  const discardUnavailable = vi.fn<Library['discardUnavailable']>(async () => success(undefined))
  const replaceWork = vi.fn<Library['replaceWork']>()
  const createWithWorkspace = vi.fn<Library['createWithWorkspace']>()
  const create = vi.fn<Library['create']>()
  const release = vi.fn<(handle: WorkspaceSession) => void>()
  const close = vi.fn()
  const db = {
    acquireCheckpoint: acquire,
    writeCheckpoint: write,
    releaseCheckpoint: release,
    copyWithWorkspace: copy,
    promote,
    discardWork,
    discardUnavailable,
    replaceWork,
    createWithWorkspace,
    create,
    close,
  } as unknown as Library
  const connect = vi.fn<() => Promise<Result<Library>>>(async () => success(db))
  const capture = vi.fn<() => Promise<WorkspaceCapture>>(async () => ({
    ok: true,
    snapshot: flight,
  }))
  const checkpoints = createAutomaticCheckpoints(
    links,
    capture,
    connect,
    previous === undefined ? undefined : Promise.resolve(previous),
  )
  links.onRelease(release)
  return {
    links,
    link,
    acquire,
    write,
    copy,
    promote,
    discardWork,
    discardUnavailable,
    replaceWork,
    createWithWorkspace,
    create,
    release,
    close,
    db,
    connect,
    capture,
    checkpoints,
    session: session.session,
  }
}

beforeEach(() => {
  vi.useFakeTimers()
})
afterEach(() => {
  vi.useRealTimers()
})

it('starts fresh and advances a single independent session through naming, a detour and deletion', async () => {
  const prior = owned(previousSessionOwner, plain, 'old')
  const {
    checkpoints,
    db,
    links,
    link,
    connect,
    capture,
    replaceWork,
    acquire,
    write,
    create,
    promote,
    copy,
  } = setup(prior.session)
  capture.mockResolvedValue({ ok: true, snapshot: plain })
  checkpoints.mark('progress')
  await checkpoints.flush()
  checkpoints.depart()
  expect(connect).not.toHaveBeenCalled()
  expect(link.session).toBeNull()

  const active = owned(previousSessionOwner, plain)
  replaceWork.mockResolvedValueOnce(success(active))
  checkpoints.mark('position')
  expect(checkpoints.unprotected(link, true)).toBe(false)
  expect(await checkpoints.flush()).toBe(true)
  expect(replaceWork).toHaveBeenCalledExactlyOnceWith(
    { ...prior.session, scenarioRevision: null },
    plain,
  )
  expect(acquire).not.toHaveBeenCalled()
  const saved = record('winter')
  create.mockResolvedValue(success(saved))
  expect(await checkpoints.name(link, db, 'winter', sky)).toEqual(success(saved))
  link.record = saved
  expect(link.session).toBe(active.session)
  expect(promote).not.toHaveBeenCalled()
  expect(copy).not.toHaveBeenCalled()

  checkpoints.depart()
  links.visit(sky)
  links.current.value.record = record('named-guide')
  capture.mockResolvedValue({ ok: true, snapshot: train })
  for (const change of ['edit', 'position', 'draft', 'progress'] as const) checkpoints.mark(change)
  await checkpoints.flush()
  await vi.advanceTimersByTimeAsync(6000)
  expect(checkpoints.has(links.current.value)).toBe(false)
  expect(write).not.toHaveBeenCalled()
  links.leave()
  expect(links.current.value).toBe(link)
  expect(checkpoints.orphan(link, db)).toBe(false)
  links.forget(saved.id)
  expect(link.record).toBeNull()
  expect(link.session).toBe(active.session)
  const next = { ...plain, observation: { ...plain.observation, rate: 5 } }
  capture.mockResolvedValue({ ok: true, snapshot: next })
  checkpoints.mark('position')
  await checkpoints.flush()
  expect(write).toHaveBeenCalledExactlyOnceWith(active.session, next)
})

it('waits for a departing ordinary write before replacing that exact revision in a new sky', async () => {
  const { checkpoints, links, capture, acquire, replaceWork } = setup(null)
  const gate = later<Result<OwnedCheckpoint>>()
  acquire.mockReturnValueOnce(gate.promise)
  capture.mockResolvedValue({ ok: true, snapshot: plain })
  checkpoints.mark('position')
  checkpoints.depart()
  links.start(sky)
  links.current.value.record = record('summer')
  const next = { ...plain, observation: { ...plain.observation, rate: 60 } }
  capture.mockResolvedValue({ ok: true, snapshot: next })
  checkpoints.mark('position')
  const flush = checkpoints.flush()
  await vi.advanceTimersByTimeAsync(0)
  expect(acquire).toHaveBeenCalledExactlyOnceWith(previousSessionOwner, plain)
  expect(replaceWork).not.toHaveBeenCalled()
  const saved = owned(previousSessionOwner, plain)
  const replacement = owned(previousSessionOwner, next, '2', 'different')
  replaceWork.mockResolvedValueOnce(success(replacement))
  gate.resolve(success(saved))
  expect(await flush).toBe(true)
  expect(replaceWork).toHaveBeenCalledExactlyOnceWith(
    { ...saved.session, scenarioRevision: null },
    next,
  )
  expect(links.current.value.session).toBe(replacement.session)
})

it('protects a competing ordinary session through a refresh, failed write and explicit save', async () => {
  const first = owned(previousSessionOwner, plain)
  const newer = owned(previousSessionOwner, plain, '2')
  const { checkpoints, db, link, capture, create, acquire, replaceWork, write } = setup(
    first.session,
  )
  capture.mockResolvedValue({ ok: true, snapshot: plain })
  link.record = record('summer')
  checkpoints.mark('position')
  checkpoints.review(newer.session, null)
  replaceWork.mockResolvedValueOnce(failure('conflict', 'Another tab edited the session.'))
  expect(await checkpoints.flush()).toBe(false)
  expect(checkpoints.status.value.phase).toBe('conflict')
  create.mockResolvedValue(success(record('my copy')))
  expect((await checkpoints.name(link, db, 'my copy', sky)).ok).toBe(true)
  expect(replaceWork).toHaveBeenCalledExactlyOnceWith(
    { ...first.session, scenarioRevision: null },
    plain,
  )
  expect(acquire).not.toHaveBeenCalled()
  expect(write).not.toHaveBeenCalled()
  expect(link.session).toBeNull()
})

it('requires a decision before a later observation overwrites private drafts in the same tab', async () => {
  const { checkpoints, links, capture, acquire, replaceWork } = setup(null)
  const draft = {
    ...plain,
    observation: {
      ...plain.observation,
      drafts: [{ editor: 'camera' as const, field: 'azimuth', text: '-' }],
    },
  }
  capture.mockResolvedValue({ ok: true, snapshot: draft })
  acquire.mockResolvedValueOnce(success(owned(previousSessionOwner, draft)))
  checkpoints.mark('draft')
  expect(await checkpoints.flush()).toBe(true)
  checkpoints.depart()
  links.start(sky)
  capture.mockResolvedValue({ ok: true, snapshot: plain })
  acquire.mockResolvedValueOnce(failure('conflict', 'Protected draft'))
  checkpoints.mark('position')
  expect(await checkpoints.flush()).toBe(false)
  expect(checkpoints.status.value.phase).toBe('conflict')
  expect(replaceWork).not.toHaveBeenCalled()
})

it('retains ordinary replay while resuming prior private studies in their original slots', async () => {
  const { checkpoints, links, capture, acquire, write } = setup(null)
  if (flight.kind !== 'flight') throw Error('Fixture requires a flight.')
  const replay = {
    ...flight,
    investigation: {
      ...flight.investigation,
      flight: { ...flight.investigation.flight, guided: true },
    },
  }
  capture.mockResolvedValue({ ok: true, snapshot: replay })
  acquire.mockResolvedValueOnce(success(owned(previousSessionOwner, replay)))
  checkpoints.mark('edit')
  expect(await checkpoints.flush()).toBe(true)
  expect(acquire).toHaveBeenCalledExactlyOnceWith(previousSessionOwner, replay)
  links.start(sky)
  const legacy = owned(null, train)
  expect(checkpoints.adopt(links.current.value, legacy)).toBe(true)
  capture.mockResolvedValue({ ok: true, snapshot: recovery })
  checkpoints.mark('edit')
  expect(await checkpoints.flush()).toBe(true)
  expect(write).toHaveBeenCalledExactlyOnceWith(legacy.session, recovery)
})

it('keeps an orphaned legacy study available to save without claiming the ordinary session', async () => {
  const { checkpoints, acquire, replaceWork, capture, db, link, createWithWorkspace } = setup(
    owned(previousSessionOwner, plain).session,
  )
  link.record = record('winter')
  expect(checkpoints.adopt(link, owned('winter', train))).toBe(true)
  expect(checkpoints.orphan(link, db)).toBe(true)
  capture.mockResolvedValue({ ok: true, snapshot: recovery })
  createWithWorkspace.mockResolvedValueOnce(
    success({ ...owned('copy', recovery), record: record('copy') }),
  )
  expect((await checkpoints.name(link, db, 'copy', sky)).ok).toBe(true)
  expect(createWithWorkspace).toHaveBeenCalledExactlyOnceWith('copy', sky, recovery)
  expect(replaceWork).not.toHaveBeenCalled()
  expect(acquire).not.toHaveBeenCalled()
})

it('does not touch storage for viewing, navigation or a reverted draft, even on immediate Save', async () => {
  const { checkpoints, db, link, connect, capture, create, createWithWorkspace } = setup()
  checkpoints.mark('progress')
  await checkpoints.flush()
  expect(capture).not.toHaveBeenCalled()
  capture.mockResolvedValue({ ok: true, snapshot: plain })
  checkpoints.mark('draft')
  await vi.advanceTimersByTimeAsync(800)
  expect(checkpoints.has(link)).toBe(false)
  checkpoints.mark('draft')
  create.mockResolvedValue(success(record('new')))
  await checkpoints.name(link, db, 'new', sky)
  expect(create).toHaveBeenCalledOnce()
  expect(createWithWorkspace).not.toHaveBeenCalled()
  expect(connect).not.toHaveBeenCalled()
})

it('acquires once and advances the exact issued handle, skipping equivalent snapshots', async () => {
  const { checkpoints, link, capture, acquire, write, session } = setup()
  checkpoints.mark('edit')
  expect(await checkpoints.flush()).toBe(true)
  expect(link.session).toBe(session)
  capture.mockResolvedValue({ ok: true, snapshot: structuredClone(flight) })
  await checkpoints.flush()
  expect(write).not.toHaveBeenCalled()
  for (const snapshot of [train, recovery]) {
    const handle = link.session
    capture.mockResolvedValue({ ok: true, snapshot })
    await checkpoints.flush()
    expect(write.mock.lastCall?.[0]).toBe(handle)
    expect(write.mock.lastCall?.[1]).toEqual(snapshot)
    expect(link.session).not.toBe(handle)
  }
  expect(acquire).toHaveBeenCalledOnce()
  expect(link.session?.revision).toBe('3')
})

it('waits for a pending acquisition and moves the latest edits atomically when naming', async () => {
  const { checkpoints, db, link, acquire, capture, promote, create, write } = setup()
  const gate = later<Awaited<ReturnType<Library['acquireCheckpoint']>>>()
  acquire.mockReturnValue(gate.promise)
  checkpoints.mark('edit')
  const old = checkpoints.flush()
  await vi.advanceTimersByTimeAsync(0)
  expect(acquire).toHaveBeenCalledOnce()
  capture.mockResolvedValue({ ok: true, snapshot: train })
  checkpoints.mark('edit')
  const moved = owned('winter', train, '2')
  promote.mockResolvedValue(success({ ...moved, record: record('winter') }))
  const saving = checkpoints.name(link, db, 'winter', sky)
  await vi.advanceTimersByTimeAsync(6000)
  expect(promote).not.toHaveBeenCalled()
  const claimed = owned(null, flight)
  gate.resolve(success(claimed))
  await old
  expect((await saving).ok).toBe(true)
  expect(promote.mock.lastCall?.[2]).toBe(claimed.session)
  expect(promote.mock.lastCall?.[3]).toEqual(train)
  expect(create).not.toHaveBeenCalled()
  expect(link.session).toBe(moved.session)
  await checkpoints.flush()
  expect(write).not.toHaveBeenCalled()
})

it('saves a competing variation from the parked origin without consuming its guide or replacing another tab', async () => {
  const { checkpoints, link, links, acquire, capture, write, db, createWithWorkspace, promote } =
    setup()
  acquire.mockResolvedValue(failure('conflict', 'Existing work'))
  checkpoints.mark('edit')
  expect(await checkpoints.flush()).toBe(false)
  expect(checkpoints.issue.value).toBe('conflict')
  capture.mockResolvedValue({ ok: true, snapshot: recovery })
  checkpoints.mark('edit')
  checkpoints.depart()
  links.visit(sky)
  capture.mockResolvedValue({ ok: true, snapshot: plain })
  createWithWorkspace.mockResolvedValue(
    success({ ...owned('copy', recovery), record: record('copy') }),
  )
  await checkpoints.name(link, db, 'copy', sky)
  expect(createWithWorkspace).toHaveBeenCalledWith('copy', sky, recovery)
  expect(acquire).toHaveBeenCalledOnce()
  expect(write).not.toHaveBeenCalled()
  expect(promote).not.toHaveBeenCalled()
  expect(links.current.value.session).toBeNull()
  links.leave()
  expect(links.current.value.session?.owner).toBe('copy')
})

it('does not read a temporary example through an older pending timer', async () => {
  const { checkpoints, links, capture, acquire } = setup()
  checkpoints.mark('edit')
  links.visit(sky)
  await vi.advanceTimersByTimeAsync(2000)
  expect(capture).not.toHaveBeenCalled()
  expect(acquire).not.toHaveBeenCalled()
})

it('only lets the departing detached write complete, then releases that exact handle', async () => {
  const { checkpoints, links, link, release, acquire, session, capture } = setup()
  checkpoints.mark('edit')
  checkpoints.depart()
  links.start(sky)
  capture.mockResolvedValue({ ok: true, snapshot: recovery })
  await vi.advanceTimersByTimeAsync(5000)
  expect(acquire).toHaveBeenCalledExactlyOnceWith(null, flight)
  expect(release).toHaveBeenCalledExactlyOnceWith(session)
  expect(link.session).toBeNull()
  expect(links.current.value.session).toBeNull()
  expect(checkpoints.has(link)).toBe(false)
})

it('retires a deleted link before its late open or transfer can claim the newly unnamed visit', async () => {
  const { checkpoints, links, link, connect, acquire, db } = setup()
  const gate = later<ReturnType<typeof success<Library>>>()
  connect.mockReturnValue(gate.promise)
  link.record = record('winter')
  checkpoints.mark('edit')
  const flushing = checkpoints.flush()
  await vi.advanceTimersByTimeAsync(0)
  expect(connect).toHaveBeenCalledOnce()
  links.forget('winter')
  gate.resolve(success(db))
  expect(await flushing).toBe(false)
  expect(acquire).not.toHaveBeenCalled()
  expect(link.session).toBeNull()
})

it('retains the prior checkpoint through a quota failure and retries only on a later signal', async () => {
  const { checkpoints, link, write, capture, session } = setup()
  checkpoints.mark('edit')
  await checkpoints.flush()
  capture.mockResolvedValue({ ok: true, snapshot: recovery })
  write.mockResolvedValueOnce(failure('quota', 'Full'))
  expect(await checkpoints.flush()).toBe(false)
  expect(checkpoints.issue.value).toBe('quota')
  await vi.advanceTimersByTimeAsync(120000)
  expect(write).toHaveBeenCalledOnce()
  expect(link.session).toBe(session)
  checkpoints.mark('progress')
  await vi.advanceTimersByTimeAsync(1000)
  expect(write).toHaveBeenCalledTimes(2)
  expect(checkpoints.issue.value).toBeNull()
})

it('retains the current handle and edits when a copy fails and writes only the original after canceling', async () => {
  const { checkpoints, db, link, capture, write, copy, acquire } = setup()
  const claimed = owned('winter', flight)
  link.record = record('winter')
  acquire.mockResolvedValue(success(claimed))
  checkpoints.mark('edit')
  await checkpoints.flush()
  capture.mockResolvedValue({ ok: true, snapshot: recovery })
  checkpoints.mark('edit')
  copy.mockResolvedValue(failure('quota', 'Disk full'))
  expect(await checkpoints.name(link, db, 'new', sky)).toMatchObject({ ok: false, reason: 'quota' })
  expect(link.session).toBe(claimed.session)
  await vi.advanceTimersByTimeAsync(1000)
  expect(write).toHaveBeenCalledExactlyOnceWith(claimed.session, recovery)
  expect(link.session?.owner).toBe('winter')
})

it('keeps the last successful inputs while an invalid capture is corrected', async () => {
  const { checkpoints, capture, write, link, session } = setup()
  checkpoints.mark('edit')
  await checkpoints.flush()
  capture.mockResolvedValueOnce({ ok: false, reason: 'invalid', message: 'Outside the window.' })
  expect(await checkpoints.flush()).toBe(false)
  expect(link.session).toBe(session)
  expect(write).not.toHaveBeenCalled()
  capture.mockResolvedValue({ ok: true, snapshot: train })
  checkpoints.mark('edit')
  await vi.advanceTimersByTimeAsync(701)
  expect(write).toHaveBeenCalledExactlyOnceWith(session, train)
  expect(checkpoints.issue.value).toBeNull()
})

it('keeps a damaged persisted record protected, even after a later edit', async () => {
  const { checkpoints, acquire, capture, write } = setup()
  acquire.mockResolvedValue(failure('invalid', 'Unreadable checkpoint'))
  checkpoints.mark('edit')
  await checkpoints.flush()
  capture.mockResolvedValue({ ok: true, snapshot: recovery })
  checkpoints.mark('edit')
  await checkpoints.flush()
  expect(acquire).toHaveBeenCalledOnce()
  expect(write).not.toHaveBeenCalled()
  expect(checkpoints.issue.value).toBe('invalid')
})

it('keeps the original link parked during a guide and carries only the guide’s own draft when applying', async () => {
  const { links, link, checkpoints, acquire, capture, write, release } = setup()
  const winter = owned('winter', flight)
  const summer = owned(null, train)
  link.record = record('winter')
  acquire.mockResolvedValueOnce(success(winter)).mockResolvedValueOnce(success(summer))
  checkpoints.mark('edit')
  await checkpoints.flush()
  links.visit(sky)
  capture.mockResolvedValue({ ok: true, snapshot: train })
  checkpoints.mark('edit')
  await checkpoints.flush()
  const guide = links.current.value
  links.configure(sky, true)
  capture.mockResolvedValue({ ok: true, snapshot: recovery })
  checkpoints.mark('edit')
  await checkpoints.flush()
  expect(release).toHaveBeenCalledExactlyOnceWith(winter.session)
  expect(links.origin()).toBeNull()
  expect(links.current.value).toBe(guide)
  expect(guide.temporary).toBe(false)
  expect(write).toHaveBeenCalledExactlyOnceWith(summer.session, recovery)
})

it('does not retire a newer draft while validation of a canceled field is still pending', async () => {
  const { checkpoints, acquire, capture } = setup()
  const validating = later<WorkspaceCapture>()
  capture.mockReturnValueOnce(validating.promise)
  checkpoints.mark('draft')
  const older = checkpoints.flush()
  const next = {
    ...plain,
    observation: {
      ...plain.observation,
      drafts: [{ editor: 'camera' as const, field: 'altitude', text: '99' }],
    },
  }
  capture.mockResolvedValue({ ok: true, snapshot: next })
  checkpoints.mark('draft')
  validating.resolve({ ok: true, snapshot: plain })
  await older
  await vi.advanceTimersByTimeAsync(701)
  expect(acquire).toHaveBeenCalledExactlyOnceWith(null, next)
})

it('does not occupy the unnamed slot when an ordinary sky edit is undone before capture', async () => {
  const { checkpoints, link, connect, capture } = setup()
  capture.mockResolvedValue({ ok: true, snapshot: plain })
  checkpoints.mark('edit')
  await vi.advanceTimersByTimeAsync(710)
  expect(checkpoints.has(link)).toBe(false)
  expect(connect).not.toHaveBeenCalled()
})

it('shuts down both visit schedulers and releases a parked session on unmount', async () => {
  const { checkpoints, links, link, release, close, session, acquire } = setup()
  checkpoints.mark('edit')
  await checkpoints.flush()
  links.visit(sky)
  checkpoints.mark('edit')
  checkpoints.close()
  await vi.advanceTimersByTimeAsync(1000)
  expect(release).toHaveBeenCalledExactlyOnceWith(session)
  expect(link.session).toBeNull()
  expect(close).toHaveBeenCalledOnce()
  expect(acquire).toHaveBeenCalledOnce()
  expect(vi.getTimerCount()).toBe(0)
})

it('reports real changes in the active visit, including the last committed time through a failed write', async () => {
  const { checkpoints, links, capture, write } = setup()
  const { status } = checkpoints
  expect(status.value).toMatchObject({ phase: 'idle', modifiedAt: null })
  checkpoints.mark('edit')
  expect(status.value.phase).toBe('pending')
  await checkpoints.flush()
  expect(status.value).toMatchObject({ phase: 'saved', modifiedAt: 1 })
  capture.mockResolvedValue({ ok: true, snapshot: recovery })
  const gate = later<Awaited<ReturnType<Library['writeCheckpoint']>>>()
  write.mockReturnValueOnce(gate.promise)
  checkpoints.mark('edit')
  const writing = checkpoints.flush()
  await vi.advanceTimersByTimeAsync(0)
  expect(status.value.phase).toBe('saving')
  gate.resolve(failure('quota', 'Storage full'))
  expect(await writing).toBe(false)
  expect(status.value).toMatchObject({
    phase: 'failed',
    modifiedAt: 1,
    issue: 'quota',
    blocked: false,
  })
  links.visit(sky)
  expect(status.value).toMatchObject({ phase: 'idle', modifiedAt: null })
  links.leave()
  expect(status.value.issue).toBe('quota')
  const newer = owned(null, recovery, '2')
  write.mockResolvedValueOnce(
    success({ ...newer, checkpoint: { ...newer.checkpoint, modifiedAt: 45 } }),
  )
  expect(await checkpoints.retry()).toBe(true)
  expect(status.value).toEqual({ phase: 'saved', modifiedAt: 45, issue: null, blocked: false })
})

it('keeps the original session while opening and retrying a temporarily blocked database', async () => {
  const { checkpoints, links, link, db } = setup()
  const open =
    vi.fn<() => Promise<ReturnType<typeof success<Library>> | ReturnType<typeof failure>>>()
  open
    .mockResolvedValueOnce(failure('blocked', 'Storage blocked'))
    .mockResolvedValueOnce(success(db))
  const writer = createAutomaticCheckpoints(
    links,
    async () => ({ ok: true, snapshot: flight }),
    open,
  )
  writer.mark('edit')
  expect(await writer.flush()).toBe(false)
  expect(writer.status.value).toMatchObject({ phase: 'failed', issue: 'blocked', blocked: false })
  expect(link.session).toBeNull()
  expect(await writer.retry()).toBe(true)
  expect(writer.status.value.phase).toBe('saved')
  expect(link.session).not.toBeNull()
  expect(checkpoints.has(link)).toBe(false)
})

it.each([null, 'winter'])(
  'adopts only the reviewed %s handle on a fresh active link and deduplicates the first flush',
  async (owner) => {
    const { checkpoints, link, links, connect, write, capture, acquire, release } = setup()
    const work = owned(owner, flight)
    const reviewed = summary(work)
    if (owner) link.record = record(owner)
    expect(
      checkpoints.adopt(link, { ...work, session: { ...work.session, revision: 'different' } }),
    ).toBe(false)
    expect(checkpoints.adopt(link, owned(owner ? null : 'winter', flight))).toBe(false)
    links.visit(sky)
    expect(checkpoints.adopt(link, work)).toBe(false)
    links.leave()
    expect(checkpoints.adopt(link, work)).toBe(true)
    expect(checkpoints.adopt(link, work)).toBe(false)
    expect(checkpoints.owns(reviewed)).toBe(true)
    expect(checkpoints.owns({ ...work.session, revision: 'changed' })).toBe(false)
    expect(checkpoints.owns({ ...work.session, workspaceId: 'other' })).toBe(false)
    expect(checkpoints.status.value).toMatchObject({ phase: 'saved', modifiedAt: 1 })
    await vi.advanceTimersByTimeAsync(1000)
    expect(capture).not.toHaveBeenCalled()
    checkpoints.mark('progress')
    await checkpoints.flush()
    expect(connect).not.toHaveBeenCalled()
    capture.mockResolvedValue({ ok: true, snapshot: recovery })
    checkpoints.mark('edit')
    expect(await checkpoints.flush()).toBe(true)
    expect(write).toHaveBeenCalledExactlyOnceWith(work.session, recovery)
    expect(acquire).not.toHaveBeenCalled()
    const latest = link.session
    links.start(sky)
    expect(release).toHaveBeenCalledExactlyOnceWith(latest)
    expect(checkpoints.status.value.phase).toBe('idle')
  },
)

it('ignores stale discovery during a local write but flags a more recent competing version', async () => {
  const { checkpoints, link, capture, write, db, createWithWorkspace } = setup()
  const loaded = owned(null, flight)
  checkpoints.adopt(link, loaded)
  const before = link.session
  capture.mockResolvedValue({ ok: true, snapshot: recovery })
  await checkpoints.flush()
  checkpoints.review(summary(loaded), before)
  expect(checkpoints.status.value.phase).toBe('saved')
  const newer = summary(owned(null, train, '3'))
  checkpoints.mark('edit')
  checkpoints.review(newer, link.session)
  expect(checkpoints.status.value).toMatchObject({
    phase: 'conflict',
    issue: 'conflict',
    blocked: true,
  })
  expect(checkpoints.owns(newer)).toBe(false)
  expect(await checkpoints.retry()).toBe(false)
  await vi.advanceTimersByTimeAsync(12000)
  expect(write).toHaveBeenCalledOnce()
  createWithWorkspace.mockResolvedValue(
    success({ ...owned('copy', recovery), record: record('copy') }),
  )
  await checkpoints.name(link, db, 'copy', sky)
  expect(createWithWorkspace).toHaveBeenCalledExactlyOnceWith('copy', sky, recovery)
  expect(checkpoints.status.value.phase).toBe('saved')
})

it('discards a reviewed workspace without a pending validation or repeated page hides recreating it', async () => {
  const { link, checkpoints, capture, db, discardWork, write, acquire, release } = setup()
  const loaded = owned(null, flight)
  checkpoints.adopt(link, loaded)
  const gate = later<WorkspaceCapture>()
  capture.mockReturnValueOnce(gate.promise)
  const old = checkpoints.flush()
  const removed = checkpoints.discard(db, summary(loaded))
  expect(discardWork).not.toHaveBeenCalled()
  checkpoints.mark('progress')
  const hidden = checkpoints.flush()
  gate.resolve({ ok: true, snapshot: train })
  await Promise.all([old, hidden])
  expect(await removed).toEqual(success(undefined))
  checkpoints.mark('progress')
  await checkpoints.flush()
  await vi.advanceTimersByTimeAsync(5000)
  expect(discardWork).toHaveBeenCalledExactlyOnceWith(summary(loaded))
  expect(release).toHaveBeenCalledExactlyOnceWith(loaded.session)
  expect(write).not.toHaveBeenCalled()
  expect(acquire).not.toHaveBeenCalled()
  expect(link.session).toBeNull()
  expect(checkpoints.has(link)).toBe(false)
  expect(checkpoints.status.value.phase).toBe('idle')
  checkpoints.mark('edit')
  await vi.advanceTimersByTimeAsync(800)
  expect(acquire).toHaveBeenCalledOnce()
})

it('waits for a preceding commit and requires renewed review when disk advanced during discard', async () => {
  const { checkpoints, link, db, capture, write, discardWork, release } = setup()
  const old = owned(null, flight)
  const newer = owned(null, recovery, '2')
  checkpoints.adopt(link, old)
  capture.mockResolvedValue({ ok: true, snapshot: recovery })
  const gate = later<Awaited<ReturnType<Library['writeCheckpoint']>>>()
  write.mockReturnValueOnce(gate.promise)
  const updating = checkpoints.flush()
  await vi.advanceTimersByTimeAsync(0)
  discardWork.mockResolvedValueOnce(failure('conflict', 'Newer version'))
  const discarded = checkpoints.discard(db, summary(old))
  expect(discardWork).not.toHaveBeenCalled()
  gate.resolve(success(newer))
  await updating
  expect(await discarded).toMatchObject({ ok: false, reason: 'conflict' })
  expect(link.session).toBe(newer.session)
  expect(checkpoints.status.value.phase).toBe('saved')
  expect(release).not.toHaveBeenCalled()
  expect(await checkpoints.discard(db, summary(newer))).toMatchObject({ ok: true })
  expect(link.session).toBeNull()
})

it('releases competing tabs’ local and parked writers for the discarded slot while leaving the live sky alone', async () => {
  const { checkpoints, links, link, db, acquire, capture, release } = setup()
  const original = owned(null, flight)
  checkpoints.adopt(link, original)
  links.visit(sky)
  const guide = links.current.value
  capture.mockResolvedValue({ ok: true, snapshot: train })
  acquire.mockResolvedValueOnce(failure('conflict', 'Occupied'))
  checkpoints.mark('edit')
  await checkpoints.flush()
  expect(checkpoints.status.value.phase).toBe('conflict')
  expect(await checkpoints.discard(db, summary(original))).toMatchObject({ ok: true })
  expect(release).toHaveBeenCalledExactlyOnceWith(original.session)
  expect(checkpoints.has(guide)).toBe(false)
  expect(checkpoints.status.value.phase).toBe('idle')
  links.leave()
  checkpoints.mark('progress')
  await checkpoints.flush()
  expect(checkpoints.has(link)).toBe(false)
  expect(acquire).toHaveBeenCalledOnce()
})

it('replaces only after reviewing the competing slot and writes the exact latest snapshot', async () => {
  const { checkpoints, link, db, acquire, capture, replaceWork, write } = setup()
  const reviewed = summary(owned(null, train))
  expect((await checkpoints.replace(db, reviewed)).ok).toBe(false)
  acquire.mockResolvedValueOnce(failure('conflict', 'Occupied'))
  checkpoints.mark('edit')
  await checkpoints.flush()
  expect(checkpoints.status.value.phase).toBe('conflict')
  expect((await checkpoints.replace(db, summary(owned('different', flight)))).ok).toBe(false)
  capture.mockResolvedValue({ ok: true, snapshot: recovery })
  replaceWork.mockResolvedValueOnce(failure('conflict', 'Changed since review'))
  expect(await checkpoints.replace(db, reviewed)).toMatchObject({ ok: false, reason: 'conflict' })
  expect(link.session).toBeNull()
  expect(checkpoints.status.value.phase).toBe('conflict')
  const other = summary(owned(null, train, '2'))
  const replacement = owned(null, recovery, '3', 'replacement')
  replaceWork.mockResolvedValueOnce(success(replacement))
  expect(await checkpoints.replace(db, other)).toEqual(success(undefined))
  expect(replaceWork).toHaveBeenCalledTimes(2)
  expect(replaceWork).toHaveBeenLastCalledWith(other, recovery)
  expect(link.session).toBe(replacement.session)
  expect(checkpoints.owns(summary(replacement))).toBe(true)
  expect(checkpoints.status.value.phase).toBe('saved')
  await checkpoints.flush()
  expect(write).not.toHaveBeenCalled()
  capture.mockResolvedValue({ ok: true, snapshot: train })
  await checkpoints.flush()
  expect(write).toHaveBeenCalledExactlyOnceWith(replacement.session, train)
})

it('leaves storage untouched after a failed capture, aborts duplicate decisions, and handles disposal during replacement', async () => {
  const { checkpoints, link, db, capture, acquire, replaceWork, release } = setup()
  const reviewed = summary(owned(null, train))
  acquire.mockResolvedValueOnce(failure('conflict', 'Occupied'))
  checkpoints.mark('edit')
  await checkpoints.flush()
  capture.mockResolvedValueOnce({ ok: false, reason: 'transition', message: 'Not ready.' })
  expect(await checkpoints.replace(db, reviewed)).toMatchObject({
    ok: false,
    reason: 'interrupted',
  })
  expect(replaceWork).not.toHaveBeenCalled()
  const gate = later<Awaited<ReturnType<Library['replaceWork']>>>()
  replaceWork.mockReturnValueOnce(gate.promise)
  const replaced = checkpoints.replace(db, reviewed)
  await vi.advanceTimersByTimeAsync(0)
  expect(replaceWork).toHaveBeenCalledOnce()
  expect(await checkpoints.discard(db, reviewed)).toMatchObject({
    ok: false,
    reason: 'interrupted',
  })
  checkpoints.close()
  const late = owned(null, train, '2')
  gate.resolve(success(late))
  await replaced
  expect(release).toHaveBeenCalledExactlyOnceWith(late.session)
  expect(link.session).toBeNull()
  expect(checkpoints.has(link)).toBe(false)
})

it.each([undefined, 'invalid', 'incompatible'] as const)(
  'flags a removed or protected listing (%s) only for an affected editing visit',
  async (reason) => {
    const { checkpoints, link, capture, write, acquire, createWithWorkspace, db } = setup()
    checkpoints.mark('edit')
    checkpoints.review(undefined, null, reason)
    expect(checkpoints.status.value.phase).toBe('pending')
    expect(await checkpoints.flush()).toBe(true)
    const before = link.session
    capture.mockResolvedValue({ ok: true, snapshot: train })
    await checkpoints.flush()
    checkpoints.review(undefined, before, reason)
    expect(checkpoints.status.value.phase).toBe('saved')
    checkpoints.review(undefined, link.session, reason)
    expect(checkpoints.status.value).toMatchObject({
      phase: 'failed',
      issue: reason ?? 'missing',
      blocked: true,
    })
    expect(await checkpoints.retry()).toBe(false)
    capture.mockResolvedValue({ ok: true, snapshot: recovery })
    checkpoints.mark('edit')
    await vi.advanceTimersByTimeAsync(2000)
    expect(acquire).toHaveBeenCalledOnce()
    expect(write).toHaveBeenCalledOnce()
    createWithWorkspace.mockResolvedValue(
      success({ ...owned('new', recovery), record: record('new') }),
    )
    await checkpoints.name(link, db, 'new', sky)
    expect(createWithWorkspace).toHaveBeenCalledExactlyOnceWith('new', sky, recovery)
  },
)

it('keeps a named sky and its divergence explicitly savable after discarding work', async () => {
  const { checkpoints, link, db, create, acquire } = setup()
  const loaded = owned('winter', flight)
  const original = record('winter')
  link.record = original
  link.diverged = true
  expect(checkpoints.adopt(link, loaded)).toBe(true)
  expect(await checkpoints.discard(db, summary(loaded))).toEqual(success(undefined))
  expect(link.record).toBe(original)
  expect(link.diverged).toBe(true)
  create.mockResolvedValue(success(record('new')))
  expect(await checkpoints.name(link, db, 'new', sky)).toMatchObject({ ok: true })
  expect(create).toHaveBeenCalledExactlyOnceWith('new', sky)
  expect(acquire).not.toHaveBeenCalled()
})

it('shows the latest failed capture even after an earlier successful transaction', async () => {
  const { checkpoints, capture, write, link } = setup()
  const loaded = owned(null, flight)
  checkpoints.adopt(link, loaded)
  const gate = later<Awaited<ReturnType<Library['writeCheckpoint']>>>()
  write.mockReturnValueOnce(gate.promise)
  capture.mockResolvedValueOnce({ ok: true, snapshot: train })
  const first = checkpoints.flush()
  await vi.advanceTimersByTimeAsync(0)
  capture.mockResolvedValueOnce({ ok: false, reason: 'invalid', message: 'Invalid.' })
  const second = checkpoints.flush()
  gate.resolve(success(owned(null, train, '2')))
  await Promise.all([first, second])
  expect(checkpoints.status.value).toMatchObject({
    phase: 'failed',
    issue: 'invalid',
    blocked: false,
  })
  // The still valid snapshot matches disk and requires no redundant retry write.
  capture.mockResolvedValueOnce({ ok: true, snapshot: train })
  expect(await checkpoints.retry()).toBe(true)
  expect(checkpoints.status.value.phase).toBe('saved')
  expect(write).toHaveBeenCalledOnce()
})

it.each(['live', 'parked'])(
  'saves the %s study as a new copy when its named scenario was deleted elsewhere',
  async (which) => {
    const {
      checkpoints,
      link,
      links,
      db,
      capture,
      write,
      acquire,
      createWithWorkspace,
      release,
      replaceWork,
    } = setup()
    const original = owned('winter', flight)
    link.record = record('winter')
    link.diverged = true
    checkpoints.adopt(link, original)
    capture.mockResolvedValue({ ok: true, snapshot: recovery })
    checkpoints.mark('edit')
    if (which === 'parked') {
      checkpoints.depart()
      links.visit(sky)
      capture.mockResolvedValue({ ok: true, snapshot: train })
    }
    expect(checkpoints.orphan(link, db)).toBe(true)
    expect(release).toHaveBeenCalledWith(original.session)
    expect(link).toMatchObject({ record: null, session: null, custom: true, diverged: false })
    expect(checkpoints.unprotected(link)).toBe(true)
    const unrelated = summary(owned(null, plain, 'different', 'unrelated'))
    if (which === 'live') {
      checkpoints.review(unrelated, null)
      expect(checkpoints.status.value).toMatchObject({
        phase: 'failed',
        blocked: true,
        issue: 'missing',
      })
      expect((await checkpoints.replace(db, unrelated)).ok).toBe(false)
      expect(replaceWork).not.toHaveBeenCalled()
      expect((await checkpoints.discard(db, unrelated)).ok).toBe(true)
      checkpoints.mark('edit')
      await checkpoints.flush()
    }
    await vi.advanceTimersByTimeAsync(3000)
    expect(write).not.toHaveBeenCalled()
    expect(acquire).not.toHaveBeenCalled()
    createWithWorkspace.mockResolvedValue(
      success({ ...owned('copy', recovery), record: record('copy') }),
    )
    expect((await checkpoints.name(link, db, 'copy', sky)).ok).toBe(true)
    expect(createWithWorkspace).toHaveBeenCalledExactlyOnceWith('copy', sky, recovery)
    expect(link.session?.owner).toBe('copy')
    expect(checkpoints.unprotected(link)).toBe(false)
    if (which === 'parked') expect(links.current.value.session).toBeNull()
  },
)

it('guards a meaningful edit during a slow or failed save but permits navigation-only progress', async () => {
  const { checkpoints, links, link, write, capture } = setup()
  expect(checkpoints.unprotected(link)).toBe(false)
  checkpoints.mark('progress')
  expect(checkpoints.unprotected(link)).toBe(false)
  checkpoints.adopt(link, owned(null, flight))
  checkpoints.mark('progress')
  expect(checkpoints.unprotected(link)).toBe(false)
  await checkpoints.flush()
  capture.mockResolvedValue({ ok: true, snapshot: train })
  write.mockResolvedValueOnce(failure('quota', 'No space'))
  checkpoints.mark('draft')
  expect(checkpoints.unprotected(link)).toBe(false)
  expect(checkpoints.unprotected(link, true)).toBe(true)
  await checkpoints.flush()
  expect(checkpoints.unprotected(link)).toBe(true)
  links.visit(sky)
  expect(checkpoints.unprotected(links.current.value)).toBe(false)
  expect(checkpoints.unprotected(link)).toBe(true)
  links.leave()
  await checkpoints.retry()
  expect(checkpoints.unprotected(link)).toBe(false)
  checkpoints.mark('progress')
  expect(checkpoints.unprotected(link)).toBe(false)
  expect(checkpoints.unprotected(link, true)).toBe(false)
})

it('distinguishes a pending inspector handoff from a failed save when leaving an example', async () => {
  const { checkpoints, links, capture } = setup()
  links.visit(sky)
  const guide = links.current.value
  checkpoints.mark('draft')
  capture.mockResolvedValueOnce({
    ok: false,
    reason: 'transition',
    message: 'The study is mounting.',
  })
  await checkpoints.flush()
  expect(checkpoints.status.value.phase).toBe('pending')
  expect(checkpoints.unprotected(guide)).toBe(false)
  expect(checkpoints.unprotected(guide, true)).toBe(true)
  expect(checkpoints.unprotected(guide, 'applied')).toBe(false)
  checkpoints.mark('edit')
  checkpoints.mark('draft')
  expect(checkpoints.unprotected(guide, 'applied')).toBe(true)
  capture.mockResolvedValueOnce({ ok: false, reason: 'unavailable', message: 'Storage failed.' })
  await checkpoints.flush()
  expect(checkpoints.unprotected(guide)).toBe(true)
})

it.each(['invalid', 'incompatible'] as const)(
  'keeps a library-wide %s failure separate from any one workspace',
  async (reason) => {
    const { checkpoints, link, connect, acquire } = setup()
    connect.mockResolvedValueOnce(failure(reason, 'Library cannot be opened'))
    checkpoints.mark('edit')
    expect(await checkpoints.flush()).toBe(false)
    const status = { phase: 'failed', scope: 'library', blocked: true, issue: reason }
    expect(checkpoints.status.value).toMatchObject(status)
    checkpoints.review(undefined, null)
    checkpoints.review(summary(owned(null, recovery)), null)
    expect(checkpoints.status.value).toMatchObject(status)
    expect(checkpoints.unprotected(link)).toBe(true)
    expect(await checkpoints.retry()).toBe(false)
    expect(connect).toHaveBeenCalledOnce()
    expect(acquire).not.toHaveBeenCalled()
  },
)

it.each(['blocked', 'unavailable', 'quota', 'interrupted'] as const)(
  'retries a temporary %s storage failure with a fresh connection and the latest inputs',
  async (reason) => {
    const { checkpoints, link, connect, capture, acquire } = setup()
    connect.mockResolvedValueOnce(failure(reason, 'Try again'))
    checkpoints.mark('edit')
    await checkpoints.flush()
    expect(checkpoints.status.value).toMatchObject({
      phase: 'failed',
      scope: 'library',
      blocked: false,
      issue: reason,
    })
    expect(checkpoints.unprotected(link)).toBe(true)
    capture.mockResolvedValue({ ok: true, snapshot: recovery })
    const next = owned(null, recovery)
    const gate = later<Result<OwnedCheckpoint>>()
    acquire.mockReturnValueOnce(gate.promise)
    const retry = checkpoints.retry()
    await vi.advanceTimersByTimeAsync(0)
    const duplicate = checkpoints.retry()
    gate.resolve(success(next))
    expect(await Promise.all([retry, duplicate])).toEqual([true, true])
    expect(acquire).toHaveBeenCalledExactlyOnceWith(null, recovery)
    expect(connect).toHaveBeenCalledTimes(2)
    expect(link.session).toBe(next.session)
    expect(checkpoints.status.value.scope).toBeUndefined()
    expect(checkpoints.unprotected(link)).toBe(false)
  },
)

it('distinguishes invalid capture inputs from a persisted invalid crossing and trusts only a full recheck', async () => {
  const { checkpoints, capture, acquire } = setup()
  capture.mockResolvedValueOnce({ ok: false, reason: 'invalid', message: 'Outside the window.' })
  checkpoints.mark('edit')
  await checkpoints.flush()
  expect(checkpoints.status.value).toMatchObject({
    scope: 'capture',
    issue: 'invalid',
    blocked: false,
  })
  acquire.mockResolvedValueOnce(failure('invalid', 'Unrecognized crossing'))
  await checkpoints.retry()
  const unavailableStatus = { scope: 'workspace', issue: 'invalid', blocked: true }
  expect(checkpoints.status.value).toMatchObject(unavailableStatus)
  const item = summary(owned(null, train))
  checkpoints.review(item, null)
  expect(checkpoints.status.value).toMatchObject(unavailableStatus)
  checkpoints.review(item, null, undefined, true)
  expect(checkpoints.status.value).toMatchObject({ scope: 'workspace', phase: 'conflict' })
  expect(await checkpoints.retry()).toBe(false)
})

it.each([null, 'winter'])(
  'retires an unavailable %s writer without losing pending edits or re-creating work on hide',
  async (owner) => {
    const {
      checkpoints,
      db,
      link,
      capture,
      write,
      acquire,
      discardUnavailable,
      discardWork,
      release,
    } = setup()
    if (owner) link.record = record(owner)
    const prior = owned(owner, flight)
    checkpoints.adopt(link, prior)
    capture.mockResolvedValue({ ok: true, snapshot: train })
    checkpoints.mark('edit')
    const gate = later<Result<OwnedCheckpoint>>()
    write.mockReturnValueOnce(gate.promise)
    const flush = checkpoints.flush()
    await vi.advanceTimersByTimeAsync(0)
    expect(write).toHaveBeenCalledOnce()
    const review = unavailable(owner)
    const decision = checkpoints.discardUnavailable(db, review)
    const duplicate = checkpoints.discardUnavailable(db, review)
    expect(await duplicate).toMatchObject({ ok: false, reason: 'interrupted' })
    expect(discardUnavailable).not.toHaveBeenCalled()
    gate.resolve(failure('incompatible', 'Newer work'))
    await flush
    expect(await decision).toEqual(success(undefined))
    expect(discardUnavailable).toHaveBeenCalledExactlyOnceWith(review)
    expect(discardWork).not.toHaveBeenCalled()
    expect(release).toHaveBeenCalledExactlyOnceWith(prior.session)
    expect(link.session).toBeNull()
    expect(checkpoints.status.value).toMatchObject({
      phase: 'idle',
      modifiedAt: null,
      unsaved: true,
    })
    checkpoints.review(undefined, null)
    checkpoints.mark('progress')
    await checkpoints.flush()
    expect(await checkpoints.retry()).toBe(false)
    await vi.advanceTimersByTimeAsync(6000)
    expect(checkpoints.unprotected(link)).toBe(true)
    expect(acquire).not.toHaveBeenCalled()
    expect(write).toHaveBeenCalledOnce()
    const fresh = owned(owner, recovery, '1', 'fresh')
    acquire.mockResolvedValueOnce(success(fresh))
    capture.mockResolvedValue({ ok: true, snapshot: recovery })
    checkpoints.mark('edit')
    await vi.advanceTimersByTimeAsync(700)
    expect(acquire).toHaveBeenCalledExactlyOnceWith(owner, recovery)
    expect(link.session).toBe(fresh.session)
    expect(checkpoints.unprotected(link)).toBe(false)
    expect(checkpoints.status.value.phase).toBe('saved')
    expect(checkpoints.status.value.unsaved).toBeUndefined()
  },
)

it('keeps both parked and live edits explicitly savable when clearing the unavailable unnamed slot', async () => {
  const { links, checkpoints, db, link, acquire, capture, createWithWorkspace, promote } = setup()
  acquire.mockResolvedValue(failure('incompatible', 'Protected'))
  checkpoints.mark('edit')
  await checkpoints.flush()
  capture.mockResolvedValue({ ok: true, snapshot: recovery })
  checkpoints.mark('edit')
  checkpoints.depart()
  links.visit(sky)
  const guide = links.current.value
  capture.mockResolvedValue({ ok: true, snapshot: train })
  checkpoints.mark('edit')
  // Remove before the new guide's debounce fires.
  expect(await checkpoints.discardUnavailable(db, unavailable())).toEqual(success(undefined))
  expect(checkpoints.unprotected(guide)).toBe(true)
  expect(checkpoints.unprotected(link)).toBe(true)
  checkpoints.mark('progress')
  await checkpoints.flush()
  await vi.advanceTimersByTimeAsync(6000)
  expect(acquire).toHaveBeenCalledOnce()
  createWithWorkspace.mockResolvedValueOnce(
    success({ ...owned('parked', recovery), record: record('parked') }),
  )
  expect((await checkpoints.name(link, db, 'parked', sky)).ok).toBe(true)
  expect(createWithWorkspace).toHaveBeenCalledExactlyOnceWith('parked', sky, recovery)
  expect(checkpoints.unprotected(link)).toBe(false)
  expect(checkpoints.unprotected(guide)).toBe(true)
  createWithWorkspace.mockResolvedValueOnce(
    success({ ...owned('visit', train), record: record('visit') }),
  )
  expect((await checkpoints.name(guide, db, 'visit', sky)).ok).toBe(true)
  expect(createWithWorkspace).toHaveBeenLastCalledWith('visit', sky, train)
  expect(promote).not.toHaveBeenCalled()
  expect(link.session?.owner).toBe('parked')
  expect(guide.session?.owner).toBe('visit')
})

it('retains the blocked session after a rejected unavailable discard and leaves other owners untouched', async () => {
  const { links, checkpoints, db, link, capture, write, release, discardUnavailable } = setup()
  link.record = record('winter')
  const parked = owned('winter', flight)
  checkpoints.adopt(link, parked)
  links.visit(sky)
  const current = owned(null, train)
  const guide = links.current.value
  checkpoints.adopt(guide, current)
  capture.mockResolvedValue({ ok: true, snapshot: recovery })
  checkpoints.mark('edit')
  write.mockResolvedValueOnce(failure('incompatible', 'Unsupported'))
  await checkpoints.flush()
  discardUnavailable.mockResolvedValueOnce(failure('conflict', 'Newer revision'))
  expect(await checkpoints.discardUnavailable(db, unavailable())).toMatchObject({
    ok: false,
    reason: 'conflict',
  })
  expect(checkpoints.status.value).toMatchObject({ issue: 'incompatible', scope: 'workspace' })
  expect(checkpoints.unprotected(guide)).toBe(true)
  expect(guide.session).toBe(current.session)
  expect(link.session).toBe(parked.session)
  expect(release).not.toHaveBeenCalled()
  expect(await checkpoints.discardUnavailable(db, unavailable())).toEqual(success(undefined))
  expect(release).toHaveBeenCalledExactlyOnceWith(current.session)
  expect(link.session).toBe(parked.session)
})

it('protects a first edit received during a discard without writing until a later draft', async () => {
  const { checkpoints, db, link, acquire, discardUnavailable } = setup()
  const gate = later<Result<void>>()
  discardUnavailable.mockReturnValueOnce(gate.promise)
  const removal = checkpoints.discardUnavailable(db, unavailable())
  await vi.advanceTimersByTimeAsync(0)
  checkpoints.mark('edit')
  gate.resolve(success(undefined))
  await removal
  await vi.advanceTimersByTimeAsync(6000)
  expect(checkpoints.unprotected(link)).toBe(true)
  expect(acquire).not.toHaveBeenCalled()
  checkpoints.mark('draft')
  await vi.advanceTimersByTimeAsync(700)
  expect(acquire).toHaveBeenCalledExactlyOnceWith(null, flight)
})

it('requires fresh consent after an in-place repair with the same workspace identity', async () => {
  const { checkpoints, db, link, write, replaceWork, release } = setup()
  const loaded = owned(null, flight)
  checkpoints.adopt(link, loaded)
  const item = summary(loaded)
  checkpoints.review(undefined, link.session, 'invalid')
  checkpoints.review(item, link.session)
  expect(checkpoints.status.value).toMatchObject({
    scope: 'workspace',
    issue: 'invalid',
    blocked: true,
  })
  checkpoints.review(item, link.session, undefined, true)
  expect(checkpoints.status.value.phase).toBe('conflict')
  expect(checkpoints.owns(item)).toBe(false)
  checkpoints.mark('edit')
  expect(await checkpoints.retry()).toBe(false)
  await vi.advanceTimersByTimeAsync(1000)
  expect(write).not.toHaveBeenCalled()
  const replacement = owned(null, flight, '2', 'fresh')
  replaceWork.mockResolvedValueOnce(success(replacement))
  expect(await checkpoints.replace(db, item)).toEqual(success(undefined))
  expect(replaceWork).toHaveBeenCalledExactlyOnceWith(item, flight)
  expect(release).toHaveBeenCalledExactlyOnceWith(loaded.session)
  expect(checkpoints.owns(summary(replacement))).toBe(true)
})
