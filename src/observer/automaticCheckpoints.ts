import { shallowRef } from 'vue'
import type { Failure, Library, LocalScenario, Result, WorkingSnapshot } from '../persistence'
import type { Scenario } from '../scenarios'
import { changedSky, type SkyLink, type useScenarioLinks } from './scenarioLinks'
import { createCheckpointScheduler, type CheckpointScheduler } from './checkpointScheduler'
import type { WorkspaceCapture } from './workspaceCapture'

type Links = ReturnType<typeof useScenarioLinks>
type Open = () => Promise<Result<Library>>
type Issue = Failure['reason'] | 'not-ready' | 'transition' | 'demo'
interface Visit {
  scheduler: CheckpointScheduler
  latest?: Promise<WorkspaceCapture>
  substantive: boolean
  blocked: boolean
  locked: boolean
  changedWhileLocked: boolean
  departing: boolean
  issue: Issue | null
}

// Only a storage refusal requires a different destination or an explicit
// decision. A malformed capture can be corrected in the same editor.
function storageBlocks(reason: Issue | null) {
  return (
    reason === 'conflict' ||
    reason === 'missing' ||
    reason === 'incompatible' ||
    reason === 'invalid'
  )
}

function eligible(link: SkyLink, work: Visit, snapshot: WorkingSnapshot) {
  return (
    !!link.session ||
    (work.substantive &&
      (snapshot.kind !== 'observation' ||
        !!snapshot.previous ||
        (link.temporary && !link.record) ||
        changedSky(link, snapshot.scenario))) ||
    snapshot.observation.drafts.length > 0 ||
    !!snapshot.investigation?.drafts.length ||
    !!snapshot.previous?.drafts.length
  )
}

/** Each link represents one visit, even when two visits display the same sky.
 * A parked origin can finish a detached save but cannot read the example. */
export function createAutomaticCheckpoints(
  links: Links,
  capture: () => Promise<WorkspaceCapture>,
  open: Open = async () => (await import('../persistence')).openLibrary(),
) {
  const visits = new WeakMap<SkyLink, Visit>()
  const issue = shallowRef<Issue | null>(null)
  let connection: Promise<Result<Library>> | undefined
  let disposed = false

  function report(link: SkyLink, work: Visit, reason: Issue | null, storage = true) {
    if (visits.get(link) !== work) return
    work.blocked = storage && storageBlocks(reason)
    work.issue = reason
    if (links.current.value === link) issue.value = reason
  }

  async function read(link: SkyLink, work: Visit): Promise<WorkspaceCapture> {
    if (disposed || links.current.value !== link || visits.get(link) !== work)
      return { ok: false, reason: 'transition', message: 'The workspace is no longer active.' }
    try {
      const result = await capture()
      if (
        result.ok &&
        !work.blocked &&
        (work.issue === 'transition' || work.issue === 'not-ready' || work.issue === 'invalid')
      )
        report(link, work, null)
      return result
    } catch {
      return { ok: false, reason: 'unavailable', message: 'The workspace could not be captured.' }
    }
  }

  function schedule(link: SkyLink, saved?: WorkingSnapshot) {
    const work: Visit = {
      scheduler: createCheckpointScheduler({
        ...(saved && { saved }),
        capture() {
          const result = read(link, work)
          if (links.current.value === link) work.latest = result
          return result
        },
        onFailure(error) {
          if (!work.blocked)
            report(link, work, error instanceof Error ? 'interrupted' : error.reason, false)
        },
        async write(snapshot, signal) {
          if (signal.aborted || work.blocked) return false
          // An edit reverted before the quiet deadline need not claim a slot.
          if (!eligible(link, work, snapshot)) {
            if (!work.locked && !work.scheduler.newerEdits) {
              visits.delete(link)
              work.scheduler.retire()
            }
            return false
          }
          const owner = link.record?.id ?? null
          const session = link.session
          if (session && session.owner !== owner) {
            report(link, work, 'conflict')
            return false
          }
          const pending = (connection ??= open())
          let result: Result<Library>
          try {
            result = await pending
          } catch (error) {
            if (connection === pending) connection = undefined
            throw error
          }
          if (!result.ok) {
            if (connection === pending) connection = undefined
            report(link, work, result.reason)
            return false
          }
          const db = result.value
          links.onRelease(db.releaseCheckpoint)
          if (
            signal.aborted ||
            disposed ||
            session !== link.session ||
            owner !== (link.record?.id ?? null)
          )
            return false
          const response = session
            ? await db.writeCheckpoint(session, snapshot)
            : await db.acquireCheckpoint(owner, snapshot)
          if (!response.ok) {
            if (response.reason === 'unavailable' && connection === pending) {
              db.close()
              connection = undefined
            }
            report(link, work, response.reason)
            return false
          }
          if (signal.aborted || session !== link.session || owner !== (link.record?.id ?? null)) {
            db.releaseCheckpoint(response.value.session)
            return false
          }
          link.session = response.value.session
          report(link, work, null)
          return true
        },
      }),
      substantive: !!saved,
      ...(saved && { latest: Promise.resolve({ ok: true as const, snapshot: saved }) }),
      blocked: false,
      locked: false,
      changedWhileLocked: false,
      departing: false,
      issue: null,
    }
    visits.set(link, work)
    return work
  }

  function mark(kind: 'edit' | 'draft' | 'progress') {
    if (disposed) return
    const link = links.current.value
    let work = visits.get(link)
    if (!work) {
      if (kind === 'progress' && !link.session) return
      work = schedule(link)
    }
    if (kind === 'edit') work.substantive = true
    if (work.locked) work.changedWhileLocked = true
    else if (!work.blocked) work.scheduler.mark()
  }

  // Capture begins synchronously. The caller may immediately park the visit.
  function flush(link = links.current.value) {
    const work = visits.get(link)
    if (!work || disposed) return Promise.resolve(true)
    if (work.locked || link !== links.current.value || work.blocked) return work.scheduler.drain()
    return work.scheduler.flush()
  }

  function depart() {
    const link = links.current.value
    const work = visits.get(link)
    if (!work) return
    // A conflicting visit can still be explicitly saved as a separate copy.
    // Capture before parking it, even when further writes would be refused.
    if (work.blocked) {
      work.latest = read(link, work)
      return
    }
    work.departing = true
    void flush(link).finally(() => {
      work.departing = false
    })
  }

  links.onRetire((link, removed, release) => {
    const work = visits.get(link)
    if (!work) return release()
    work.scheduler.cancelPending()
    function finish() {
      work?.scheduler.retire()
      if (visits.get(link) === work) visits.delete(link)
      release()
    }
    // Only a requested final flush may outlive departure. Deletion invalidates
    // even that request. No captured handle is ever assigned to a successor.
    if (!removed && work.departing) void work.scheduler.drain().finally(finish)
    else finish()
  })

  // The Save transaction must see the revision returned by any outstanding
  // writer. A pending edit goes directly into the destination in the same
  // transaction as naming/copying, without modifying the source copy.
  async function name(
    link: SkyLink,
    db: Library,
    name: string,
    sky: Scenario,
  ): Promise<Result<LocalScenario>> {
    const work = visits.get(link)
    if (!work) return db.create(name, sky)
    work.locked = true
    work.scheduler.cancelPending()
    try {
      const latest = link === links.current.value ? read(link, work) : work.latest
      await work.scheduler.drain()
      const resultAtSave = await latest
      if (resultAtSave && !resultAtSave.ok)
        return { ok: false, reason: 'interrupted', message: resultAtSave.message }
      const snapshot = resultAtSave?.snapshot
      if (!snapshot || disposed || visits.get(link) !== work)
        return {
          ok: false,
          reason: 'interrupted',
          message: 'The working observation changed. Retry saving.',
        }
      if (!eligible(link, work, snapshot)) {
        work.scheduler.retire()
        visits.delete(link)
        return db.create(name, sky)
      }
      const input = { ...snapshot, scenario: { ...snapshot.scenario, opening: sky.opening } }
      const session = link.session
      if (session && session.owner !== (link.record?.id ?? null))
        return {
          ok: false,
          reason: 'conflict',
          message: 'This checkpoint belongs to a different sky.',
        }
      const result =
        !session || work.blocked
          ? await db.createWithWorkspace(name, sky, input)
          : session.owner === null
            ? await db.promote(name, sky, session, input)
            : await db.copyWithWorkspace(name, sky, session, input)
      if (!result.ok) {
        if (result.reason === 'conflict' || result.reason === 'missing')
          report(link, work, result.reason)
        return result
      }
      if (session) db.releaseCheckpoint(session)
      const { record, checkpoint, session: next } = result.value
      if (disposed || visits.get(link) !== work) {
        db.releaseCheckpoint(next)
        return { ok: true, value: record }
      }
      work.scheduler.retire()
      link.session = next
      link.record = record
      const updated = schedule(link, checkpoint.snapshot)
      report(link, updated, null)
      if (work.changedWhileLocked) updated.scheduler.mark()
      return { ok: true, value: record }
    } finally {
      work.locked = false
      if (
        visits.get(link) === work &&
        links.current.value === link &&
        !work.blocked &&
        (work.scheduler.dirty || work.changedWhileLocked)
      )
        work.scheduler.mark()
    }
  }

  function selected(link: SkyLink, previous: SkyLink) {
    visits.get(previous)?.scheduler.cancelPending()
    const work = visits.get(link)
    issue.value = work?.issue ?? null
    if (work?.scheduler.dirty && !work.blocked && !work.locked) work.scheduler.mark()
  }
  function close() {
    disposed = true
    links.dispose()
    void connection?.then(
      (result) => {
        if (result.ok) result.value.close()
      },
      () => {},
    )
  }
  return {
    mark,
    flush,
    depart,
    selected,
    issue,
    close,
    has: (link: SkyLink) => visits.has(link),
    name,
  }
}

export type AutomaticCheckpoints = ReturnType<typeof createAutomaticCheckpoints>
