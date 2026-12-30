import { computed, shallowReactive } from 'vue'
import type {
  Failure,
  Library,
  LocalScenario,
  OwnedCheckpoint,
  Result,
  UnavailableReview,
  WorkingSnapshot,
  WorkspaceSession,
  WorkspaceSummary,
} from '../persistence'
import type { Scenario } from '../scenarios'
import { changedSky, type SkyLink, type useScenarioLinks } from './scenarioLinks'
import {
  createCheckpointScheduler,
  type CheckpointActivity,
  type CheckpointScheduler,
} from './checkpointScheduler'
import type { WorkspaceCapture } from './workspaceCapture'
import {
  hasPrivateDrafts,
  ordinaryReplay,
  previousSessionOwner,
  replaceableSession,
} from './previousSession'

type Links = ReturnType<typeof useScenarioLinks>
type Open = () => Promise<Result<Library>>
type Issue = Failure['reason'] | 'not-ready' | 'transition' | 'demo'
type Scope = 'library' | 'workspace' | 'capture'
type Decision =
  | { action: 'discard' | 'replace'; review: WorkspaceSummary }
  | { action: 'unavailable'; review: UnavailableReview }

export interface CheckpointStatus {
  readonly phase: 'idle' | 'pending' | 'saving' | 'saved' | 'failed' | 'conflict'
  readonly modifiedAt: number | null
  readonly issue: Issue | null
  readonly blocked: boolean
  readonly scope?: Scope
  readonly unsaved?: boolean
}
interface Visit {
  link: SkyLink
  scheduler: CheckpointScheduler
  latest?: Promise<WorkspaceCapture>
  substantive: boolean
  position: boolean
  unsavedEdit: false | 'edit' | 'draft'
  orphaned: boolean
  awaitingEdit: boolean
  scope: Scope
  blocked: boolean
  locked: boolean
  changedWhileLocked: boolean
  departing: boolean
  issue: Issue | null
  activity: CheckpointActivity
  modifiedAt: number | null
}

function statusFor(work: Visit | undefined): CheckpointStatus {
  const { modifiedAt = null, issue = null, blocked = false } = work ?? {}
  const state = {
    modifiedAt,
    issue,
    blocked,
    ...(issue && work && { scope: work.scope }),
    ...(work?.awaitingEdit && work.unsavedEdit && { unsaved: true }),
  }
  if (issue === 'conflict') return { ...state, phase: 'conflict' }
  if (!blocked && work && work.activity !== 'settled') return { ...state, phase: work.activity }
  if (issue === 'not-ready' || issue === 'transition') return { ...state, phase: 'pending' }
  if (issue) return { ...state, phase: 'failed' }
  return { ...state, phase: modifiedAt === null ? 'idle' : 'saved' }
}

function matches(a: WorkspaceSession | null, b: WorkspaceSession) {
  return !!a && a.owner === b.owner && a.workspaceId === b.workspaceId && a.revision === b.revision
}

function interrupted(
  message = 'The working observation changed. Review it and try again.',
): Failure {
  return { ok: false, reason: 'interrupted', message }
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
    work.position ||
    (work.substantive &&
      (snapshot.kind !== 'observation' ||
        !!snapshot.previous ||
        (link.temporary && !link.record) ||
        changedSky(link, snapshot.scenario))) ||
    hasPrivateDrafts(snapshot)
  )
}

/** Each link represents one visit, even when two visits display the same sky.
 * A parked origin can finish a detached save but cannot read the example. */
export function createAutomaticCheckpoints(
  links: Links,
  capture: () => Promise<WorkspaceCapture>,
  open: Open = async () => (await import('../persistence')).openLibrary(),
  initialSession?: Promise<WorkspaceSession | null>,
) {
  // Include departing writes while they drain. A reviewed mutation has to
  // suspend every writer to its slot, even a hidden guide's parked origin.
  const visits = shallowReactive(new Map<SkyLink, Visit>())
  const status = computed(() => statusFor(visits.get(links.current.value)))
  const issue = computed(() => status.value.issue)
  const suspended = new Map<string | null, Visit[]>()
  let connection: Promise<Result<Library>> | undefined
  let disposed = false
  let previous = initialSession
  let departing: Promise<boolean> | undefined
  const legacy = new WeakSet<SkyLink>()

  // A deliberately resumed legacy study keeps its original protected slot.
  // All other ordinary observations share one slot, even after naming them.
  function ownerOf(link: SkyLink) {
    if (link.session?.owner === previousSessionOwner || (initialSession && !legacy.has(link)))
      return previousSessionOwner
    return link.record?.id ?? null
  }

  function report(link: SkyLink, work: Visit, reason: Issue | null, scope: Scope = 'workspace') {
    if (visits.get(link) !== work) return
    work.blocked = scope !== 'capture' && storageBlocks(reason)
    work.scope = scope
    work.issue = reason
  }

  async function read(link: SkyLink, work: Visit): Promise<WorkspaceCapture> {
    if (disposed || links.current.value !== link || visits.get(link) !== work)
      return { ok: false, reason: 'transition', message: 'The workspace is no longer active.' }
    try {
      const result = await capture()
      if (!result.ok || ownerOf(link) !== previousSessionOwner) return result
      // Keep a contextual replay's exact cursor and return point. Specialist
      // instruments and their earlier investigations stay in legacy slots.
      if (ordinaryReplay(result.snapshot))
        return {
          ok: true,
          snapshot: { ...result.snapshot, previous: null },
        }
      const { scenario, observation } = result.snapshot
      return {
        ok: true,
        snapshot: {
          kind: 'observation',
          scenario,
          observation,
          investigation: null,
          previous: null,
        },
      }
    } catch {
      return { ok: false, reason: 'unavailable', message: 'The workspace could not be captured.' }
    }
  }

  function schedule(link: SkyLink, saved?: WorkingSnapshot, modifiedAt: number | null = null) {
    // The outgoing sky may still be committing a detached frame. Wait for
    // that write before deciding which revision this visit may supersede.
    const predecessor = departing
    const work: Visit = shallowReactive<Visit>({
      link,
      scheduler: createCheckpointScheduler({
        ...(saved && { saved }),
        activity(phase, success) {
          work.activity = phase
          if (success && !work.blocked) {
            if (phase === 'settled' && !work.scheduler.dirty && !work.changedWhileLocked)
              work.unsavedEdit = false
            report(link, work, null)
          }
        },
        capture() {
          const result = read(link, work)
          if (links.current.value === link) work.latest = result
          return result
        },
        onFailure(error) {
          if (work.blocked) return
          // read() converts capture errors to typed failures. An exception
          // here interrupted the storage operation.
          if (error instanceof Error) report(link, work, 'interrupted', 'library')
          else report(link, work, error.reason, 'capture')
        },
        async write(snapshot, signal) {
          if (signal.aborted || work.blocked || suspended.has(ownerOf(link))) return false
          // An edit reverted before the quiet deadline need not claim a slot.
          if (!eligible(link, work, snapshot)) {
            if (!work.locked && !work.scheduler.newerEdits) {
              visits.delete(link)
              work.scheduler.retire()
            }
            return false
          }
          const owner = ownerOf(link)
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
            report(link, work, result.reason, 'library')
            return false
          }
          const db = result.value
          links.onRelease(db.releaseCheckpoint)
          const personal = owner === previousSessionOwner
          if (personal && predecessor) await predecessor
          const expected = personal && !session ? await previous : null
          if (
            signal.aborted ||
            disposed ||
            suspended.has(owner) ||
            session !== link.session ||
            owner !== ownerOf(link)
          )
            return false
          const response = session
            ? await db.writeCheckpoint(session, snapshot)
            : expected
              ? await db.replaceWork({ ...expected, owner, scenarioRevision: null }, snapshot)
              : await db.acquireCheckpoint(owner, snapshot)
          if (!response.ok) {
            if (response.reason === 'unavailable' && connection === pending) {
              db.close()
              connection = undefined
            }
            report(
              link,
              work,
              response.reason,
              storageBlocks(response.reason) ? 'workspace' : 'library',
            )
            return false
          }
          if (personal) previous = Promise.resolve(replaceableSession(response.value.checkpoint))
          if (signal.aborted || session !== link.session || owner !== ownerOf(link)) {
            db.releaseCheckpoint(response.value.session)
            return false
          }
          link.session = response.value.session
          work.modifiedAt = response.value.checkpoint.modifiedAt
          report(link, work, null)
          return true
        },
      }),
      substantive: !!saved,
      position: false,
      unsavedEdit: false,
      orphaned: false,
      awaitingEdit: false,
      scope: 'workspace',
      ...(saved && { latest: Promise.resolve({ ok: true as const, snapshot: saved }) }),
      blocked: false,
      locked: false,
      changedWhileLocked: false,
      departing: false,
      issue: null,
      activity: 'settled',
      modifiedAt,
    })
    visits.set(link, work)
    return work
  }

  function mark(kind: 'edit' | 'draft' | 'progress' | 'position') {
    if (disposed) return
    const link = links.current.value
    if (initialSession && link.temporary) return
    let work = visits.get(link)
    if (kind === 'progress' && (work?.awaitingEdit || (!work && !link.session))) return
    if (!work) {
      work = schedule(link)
      // A previously passive visit may receive its first edit while a
      // decision on the same slot is still committing.
      const writers = suspended.get(ownerOf(link))
      if (writers) {
        work.locked = true
        writers.push(work)
      }
    }
    work.awaitingEdit = false
    if (kind === 'position') work.position = true
    if (kind === 'edit') work.substantive = true
    // Preserve an applied edit even if an invalid draft is later typed
    // and canceled while the same snapshot is still pending.
    if (kind === 'edit' || (kind === 'draft' && !work.unsavedEdit)) work.unsavedEdit = kind
    if (work.locked) work.changedWhileLocked = true
    else if (!work.blocked) work.scheduler.mark()
  }

  // Capture begins synchronously. The caller may immediately park the visit.
  function flush(link = links.current.value) {
    const work = visits.get(link)
    if (!work || disposed) return Promise.resolve(true)
    if (work.awaitingEdit) return Promise.resolve(false)
    if (work.locked || suspended.has(ownerOf(link)) || link !== links.current.value || work.blocked)
      return work.scheduler.drain()
    return work.scheduler.flush()
  }

  function retry() {
    const work = visits.get(links.current.value)
    if (!work || disposed || work.blocked || work.locked) return Promise.resolve(false)
    if (work.activity === 'saving') return work.scheduler.drain()
    return flush()
  }

  function owns(summary: WorkspaceSession) {
    const link = links.current.value
    return !visits.get(link)?.blocked && matches(link.session, summary)
  }

  // When the caller already checked live and parked draft readers, only
  // pending applied edits add a risk. A canceled number can still have a
  // capture waiting for the inspector to mount.
  function unprotected(link: SkyLink, includePending: boolean | 'applied' = false) {
    const work = visits.get(link)
    if (!work) return false
    // A temporarily unmounted inspector reports 'transition' until the
    // destination is ready. This is still pending, not a failed save.
    return (
      work.blocked ||
      (work.unsavedEdit &&
        (includePending === true ||
          (includePending === 'applied' && work.unsavedEdit === 'edit') ||
          work.awaitingEdit ||
          statusFor(work).phase === 'failed'))
    )
  }

  // External removal differs from deliberate deletion. Keep this visit's
  // inputs for Save a copy, without ever treating it as an unnamed writer.
  function orphan(link: SkyLink, db: Pick<Library, 'releaseCheckpoint'>) {
    const previous = visits.get(link)
    if (
      disposed ||
      !link.record ||
      !previous ||
      previous.locked ||
      ownerOf(link) === previousSessionOwner
    )
      return false
    previous.scheduler.retire()
    if (link.session) db.releaseCheckpoint(link.session)
    link.session = null
    link.record = null
    link.custom = true
    link.diverged = false
    const work = schedule(link)
    if (previous.latest) work.latest = previous.latest
    work.substantive = work.orphaned = true
    report(link, work, 'missing')
    return true
  }

  // Discovery doesn't confer write permission. Only report another tab's
  // edit if this visit still holds the handle it had before the read began.
  function review(
    summary: WorkspaceSession | undefined,
    before: WorkspaceSession | null,
    problem?: Failure['reason'],
    verified = false,
  ) {
    const link = links.current.value
    const work = visits.get(link)
    if (
      before !== link.session ||
      !work ||
      work.orphaned ||
      (work.scope === 'library' && work.blocked) ||
      (!before && !work.blocked) ||
      work.locked ||
      work.activity === 'saving' ||
      (summary && summary.owner !== ownerOf(link))
    )
      return
    if (summary && !problem) {
      // A lightweight listing can miss an invalid crossing. It cannot
      // overturn a failed full read or authorize replay of that checkpoint.
      const unavailable =
        work.blocked && (work.issue === 'invalid' || work.issue === 'incompatible')
      if (unavailable ? !verified : matches(before, summary)) return
      // Even if a repaired record reused the same identity, its contents
      // were previously unreadable. Require a fresh explicit decision.
    }
    work.scheduler.cancelPending()
    report(link, work, problem ?? (summary ? 'conflict' : 'missing'))
  }

  // Called after the observer verifies the new workspace. A failed or
  // cancelled activation never reaches this handoff. No write on adoption.
  function adopt(link: SkyLink, { checkpoint, session }: OwnedCheckpoint) {
    if (
      disposed ||
      links.current.value !== link ||
      suspended.has(session.owner) ||
      link.session ||
      visits.has(link) ||
      !matches(session, checkpoint) ||
      (session.owner !== (link.record?.id ?? null) &&
        !(session.owner === previousSessionOwner && !link.record))
    )
      return false
    link.session = session
    if (session.owner === previousSessionOwner)
      previous = Promise.resolve(replaceableSession(checkpoint))
    else legacy.add(link)
    schedule(link, checkpoint.snapshot, checkpoint.modifiedAt)
    return true
  }

  // A pending write may have committed between the review and confirmation.
  // Drain those transactions and let storage compare the reviewed identities
  // again. Pause all other writers to this slot until the decision settles.
  async function mutate(db: Library, decision: Decision): Promise<Result<void>> {
    const link = links.current.value
    const active = visits.get(link)
    const { owner } = decision.review
    const writers = Array.from(visits.values()).filter(
      (w) => !w.orphaned && ownerOf(w.link) === owner,
    )
    if (disposed || suspended.has(owner) || writers.some((w) => w.locked)) return interrupted()
    if (
      decision.action === 'replace' &&
      (!active || active.orphaned || ownerOf(link) !== owner || owns(decision.review))
    )
      return interrupted('Review the competing work before replacing it.')

    suspended.set(owner, writers)
    for (const work of writers) {
      work.locked = true
      work.changedWhileLocked = false
      work.scheduler.cancelPending()
    }
    try {
      const fresh = decision.action === 'replace' && active ? read(link, active) : undefined
      await Promise.all(writers.map((w) => w.scheduler.drain()))
      const result = await fresh
      if (disposed || links.current.value !== link) return interrupted()
      if (result && !result.ok) return interrupted(result.message)
      let change: Result<void | OwnedCheckpoint>
      if (decision.action === 'replace') {
        if (!result || active !== visits.get(link) || ownerOf(link) !== owner) return interrupted()
        change = await db.replaceWork(decision.review, result.snapshot)
      } else if (decision.action === 'unavailable') {
        change = await db.discardUnavailable(decision.review)
      } else {
        change = await db.discardWork(decision.review)
      }
      if (!change.ok) return change
      if (owner === previousSessionOwner)
        previous = Promise.resolve(
          change.value ? replaceableSession(change.value.checkpoint) : null,
        )

      for (const work of writers) {
        const target = work.link
        if (visits.get(target) !== work) continue
        work.scheduler.retire()
        visits.delete(target)
        if (target.session) db.releaseCheckpoint(target.session)
        target.session = null
        // Removing unreadable storage does not discard a competing edit
        // in this tab. Keep it guardable and explicitly savable, even when
        // it belongs to an observation parked behind a guide.
        if (decision.action === 'unavailable' && (work.unsavedEdit || work.substantive)) {
          const retained = schedule(target)
          retained.awaitingEdit = true
          retained.unsavedEdit = work.unsavedEdit
          retained.substantive = work.substantive
          if (work.latest) retained.latest = work.latest
        }
      }
      // After a discard, progress and visibility signals alone cannot
      // acquire a new slot. A fresh edit can start a new workspace.
      if (change.value) {
        const { session, checkpoint } = change.value
        if (disposed || links.current.value !== link || ownerOf(link) !== owner) {
          db.releaseCheckpoint(session)
        } else {
          link.session = session
          const updated = schedule(link, checkpoint.snapshot, checkpoint.modifiedAt)
          if (active?.changedWhileLocked) updated.scheduler.mark()
        }
      }
      return { ok: true, value: undefined }
    } finally {
      suspended.delete(owner)
      for (const work of writers) {
        work.locked = false
        const changed = work.changedWhileLocked
        work.changedWhileLocked = false
        if (
          visits.get(work.link) === work &&
          links.current.value === work.link &&
          !work.blocked &&
          (work.scheduler.dirty || changed)
        )
          work.scheduler.mark()
      }
    }
  }

  function depart() {
    const link = links.current.value
    const work = visits.get(link)
    if (!work) return
    // A conflicting visit can still be explicitly saved as a separate copy.
    // Capture before parking it, even when further writes would be refused.
    if (work.blocked || work.awaitingEdit) {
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
    // Removing the named record detaches it from the live sky. The private
    // writer, including a first write still in flight, is independent.
    if (removed && !disposed && ownerOf(link) === previousSessionOwner) return
    work.scheduler.cancelPending()
    function finish() {
      work?.scheduler.retire()
      if (visits.get(link) === work) visits.delete(link)
      release()
    }
    // Only a requested final flush may outlive departure. Deletion invalidates
    // even that request. No captured handle is ever assigned to a successor.
    if (!removed && work.departing) {
      const pending = work.scheduler.drain().finally(finish)
      if (ownerOf(link) === previousSessionOwner) departing = pending
    } else finish()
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
    if (disposed || suspended.has(ownerOf(link)) || work?.locked) return interrupted()
    if (!work) return db.create(name, sky)
    if (ownerOf(link) === previousSessionOwner) {
      if (link === links.current.value) await flush(link)
      return db.create(name, sky)
    }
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
      const updated = schedule(link, checkpoint.snapshot, checkpoint.modifiedAt)
      report(link, updated, null)
      if (work.changedWhileLocked) updated.scheduler.mark()
      return { ok: true, value: record }
    } finally {
      work.locked = false
      const changed = work.changedWhileLocked
      work.changedWhileLocked = false
      if (
        visits.get(link) === work &&
        links.current.value === link &&
        !work.blocked &&
        (work.scheduler.dirty || changed)
      )
        work.scheduler.mark()
    }
  }

  function selected(link: SkyLink, previous: SkyLink) {
    visits.get(previous)?.scheduler.cancelPending()
    const work = visits.get(link)
    if (work?.scheduler.dirty && !work.blocked && !work.locked && !suspended.has(ownerOf(link)))
      work.scheduler.mark()
  }
  // Naming a snapshot cannot back up private input. Verify the exact private
  // revision before a guarded replacement retires its live or parked editor.
  async function draftsProtected(link: SkyLink, db: Library) {
    const work = visits.get(link)
    if (!work || work.blocked || work.awaitingEdit || work.locked) return false
    try {
      if (!(await flush(link)) || !link.session) return false
      const session = link.session
      const result = await db.readCheckpoint(session.owner)
      return (
        result.ok &&
        visits.get(link) === work &&
        link.session === session &&
        !work.scheduler.dirty &&
        !work.blocked &&
        matches(session, result.value) &&
        hasPrivateDrafts(result.value.snapshot)
      )
    } catch {
      return false
    }
  }
  function close() {
    disposed = true
    links.dispose()
    for (const work of visits.values()) work.scheduler.retire()
    visits.clear()
    void connection?.then(
      (result) => {
        if (result.ok) result.value.close()
      },
      () => {},
    )
  }
  return {
    owner: ownerOf,
    draftsProtected,
    personal: initialSession !== undefined,
    mark,
    flush,
    retry,
    owns,
    orphan,
    unprotected,
    review,
    adopt,
    discard: (db: Library, review: WorkspaceSummary) => mutate(db, { action: 'discard', review }),
    discardUnavailable: (db: Library, review: UnavailableReview) =>
      mutate(db, { action: 'unavailable', review }),
    replace: (db: Library, review: WorkspaceSummary) => mutate(db, { action: 'replace', review }),
    depart,
    selected,
    status,
    issue,
    close,
    has: (link: SkyLink) => visits.has(link),
    name,
  }
}

export type AutomaticCheckpoints = ReturnType<typeof createAutomaticCheckpoints>
