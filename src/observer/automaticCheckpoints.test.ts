import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { guideScenario } from '../../e2e/fixtures/guideScenario'
import type {
  Library,
  LocalScenario,
  OwnedCheckpoint,
  WorkingSnapshot,
  WorkspaceSession,
} from '../persistence'
import { success, failure, checkpointVersion } from '../persistence/contracts'
import { observationWorkspace } from '../persistence/workspace'
import { sampleWorkspace } from '../persistence/workspaceFixture'
import { createAutomaticCheckpoints } from './automaticCheckpoints'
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
function later<T>() {
  let resolve!: (value: T) => void
  const promise = new Promise<T>((done) => {
    resolve = done
  })
  return { resolve, promise }
}
function setup() {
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
    createWithWorkspace,
    create,
    close,
  } as unknown as Library
  const connect = vi.fn(async () => success(db))
  const capture = vi.fn<() => Promise<WorkspaceCapture>>(async () => ({
    ok: true,
    snapshot: flight,
  }))
  const checkpoints = createAutomaticCheckpoints(links, capture, connect)
  return {
    links,
    link,
    acquire,
    write,
    copy,
    promote,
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
