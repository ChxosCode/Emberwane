import { token } from './identity'
import { hasWorkspaceParent, previousSessionKey, previousSessionOwner } from './databaseName'
import type { Scenario } from '../scenarios'
import {
  checkpointVersionFor,
  checkRevision,
  failure,
  scenarioName,
  success,
  validateCheckpoint,
  validateScenarioRecord,
  validateSky,
  validateSnapshot,
  type Checkpoint,
  type LocalScenario,
  type NamedWorkspace,
  type OwnedCheckpoint,
  type ResumedWorkspace,
  type Result,
  type UnavailableReview,
  type WorkspaceSummary,
  type WorkspaceSession,
  type WorkingSnapshot,
} from './contracts'
import { requestValue, transaction, type Store } from './database'
import { describeUnavailable, sameStoredData } from './unavailable'
import { listWorkspaces } from './workspaceListing'
import { field, identifier, nullable, read, record } from './workspaceReader'

type Owner = string | null
const sessionFields = record<WorkspaceSession>({
  owner: nullable(identifier),
  workspaceId: identifier,
  revision: identifier,
})

// Read only the identity the person reviewed. Neither a display name nor a
// timestamp can authorize a replacement. Capture before the transaction waits.
type Review = Pick<WorkspaceSummary, 'owner' | 'workspaceId' | 'revision' | 'scenarioRevision'>
function reviewIdentity(summary: Review) {
  return read((value, path) => {
    const owner = nullable(identifier)(field(value, 'owner', path), path + '.owner')
    const revision = identifier(field(value, 'revision', path), path + '.revision')
    const workspaceId = identifier(field(value, 'workspaceId', path), path + '.workspaceId')
    const scenarioRevision = nullable(identifier)(
      field(value, 'scenarioRevision', path),
      path + '.scenarioRevision',
    )
    return { owner, revision, workspaceId, scenarioRevision }
  }, summary)
}
const stores = (owner: Owner): Store[] =>
  hasWorkspaceParent(owner) ? ['scenarios', 'workspaces'] : ['session']

function slot(tx: IDBTransaction, owner: Owner) {
  return {
    store: tx.objectStore(hasWorkspaceParent(owner) ? 'workspaces' : 'session'),
    key: owner === previousSessionOwner ? previousSessionKey : (owner ?? 'current'),
  }
}

export async function checkpoint(
  tx: IDBTransaction,
  owner: Owner,
): Promise<Result<Checkpoint | null>> {
  // Membership matters even when the current saved sky has changed. Never
  // recreate a private row for a deleted scenario.
  if (
    hasWorkspaceParent(owner) &&
    (await requestValue(tx.objectStore('scenarios').getKey(owner))) === undefined
  )
    return failure('missing', 'The owner of this checkpoint no longer exists.')
  const { store, key } = slot(tx, owner)
  const cursor = await requestValue(store.openCursor(key))
  return cursor ? validateCheckpoint(cursor.value, owner) : success(null)
}

async function reviewed(
  tx: IDBTransaction,
  owner: Owner,
  expected: string,
): Promise<Result<Checkpoint>> {
  const current = await checkpoint(tx, owner)
  if (!current.ok) return current
  if (!current.value) return failure('missing', 'No checkpoint saved.')
  const matches = checkRevision(current.value.revision, expected)
  return matches.ok ? success(current.value) : matches
}

type Insert = (tx: IDBTransaction, name: string, sky: Scenario) => LocalScenario
type Transfer =
  | { kind: 'new'; snapshot: WorkingSnapshot }
  | { kind: 'move' | 'copy'; session: WorkspaceSession; snapshot: WorkingSnapshot | undefined }

// A live tab may reconnect to its library, but neither reading a row nor
// cloning a handle conveys ownership. Independent resumes can still race.
// IndexedDB checks the persisted workspace ID and revision on every write.
const issued = new WeakMap<WorkspaceSession, string>()
function releaseCheckpoint(session: WorkspaceSession) {
  issued.delete(session)
}

export function workspaceStore(db: IDBDatabase, insert: Insert) {
  // The ticket carries only the display summary. Keep the detached IndexedDB
  // values private and local to this connection until the review is released.
  const tickets = new WeakMap<UnavailableReview, { work: unknown; parent: unknown }>()

  async function inspectUnavailable(tx: IDBTransaction, owner: Owner) {
    const { store, key } = slot(tx, owner)
    const cursor = await requestValue(store.openCursor(key))
    if (!cursor) return failure('missing', 'The autosave no longer exists.')
    const parent = hasWorkspaceParent(owner)
      ? await requestValue(tx.objectStore('scenarios').get(owner))
      : null
    const work: unknown = cursor.value
    const review = describeUnavailable(owner, work, parent)
    if (!review.ok) return review
    return success({ work, parent, review: review.value })
  }

  function owned(checkpoint: Checkpoint): OwnedCheckpoint {
    const { owner, workspaceId, revision } = checkpoint
    const session = Object.freeze({ owner, workspaceId, revision })
    issued.set(session, db.name)
    return { checkpoint, session }
  }

  function put(tx: IDBTransaction, owner: Owner, workspaceId: string, snapshot: WorkingSnapshot) {
    const { store, key } = slot(tx, owner)
    const value: Checkpoint = Object.freeze({
      owner,
      workspaceId,
      version: checkpointVersionFor(snapshot.scenario),
      revision: token(),
      modifiedAt: Date.now(),
      snapshot,
    })
    store.put(value, key)
    return owned(value)
  }

  async function authorize(
    tx: IDBTransaction,
    session: WorkspaceSession,
    handle: WorkspaceSession,
  ) {
    const result = await reviewed(tx, session.owner, session.revision)
    if (!result.ok) return result
    if (issued.get(handle) !== db.name || result.value.workspaceId !== session.workspaceId)
      return failure('conflict', 'This editing session no longer owns the workspace.')
    return result
  }

  // Review the saved sky and the private slot in the same transaction as
  // the action. A renamed sky or a changed autosave requires a fresh choice.
  async function withReview<T>(
    summary: Review,
    mode: IDBTransactionMode,
    action: (tx: IDBTransaction, work: Checkpoint, record: LocalScenario | null) => T,
  ): Promise<Result<T>> {
    const ticket = reviewIdentity(summary)
    if (!ticket.ok) return ticket
    const { owner, revision, workspaceId, scenarioRevision } = ticket.value
    if (hasWorkspaceParent(owner) !== (scenarioRevision !== null))
      return failure('invalid', 'Invalid workspace owner.')
    return transaction<T>(db, stores(owner), mode, async (tx) => {
      const work = await reviewed(tx, owner, revision)
      if (!work.ok) return work
      if (work.value.workspaceId !== workspaceId)
        return failure('conflict', 'This workspace was replaced. Review the latest work.')
      let saved: LocalScenario | null = null
      if (hasWorkspaceParent(owner)) {
        const record = validateScenarioRecord(
          await requestValue(tx.objectStore('scenarios').get(owner)),
          owner,
        )
        if (!record.ok) return record
        const matches = checkRevision(record.value.revision, scenarioRevision)
        if (!matches.ok) return matches
        saved = record.value
      }
      return success(action(tx, work.value, saved))
    })
  }

  function claim(owner: Owner, expected: string | null, snapshot: WorkingSnapshot) {
    return transaction<OwnedCheckpoint>(db, stores(owner), 'readwrite', async (tx) => {
      if (owner !== null && (typeof owner !== 'string' || !owner.trim()))
        return failure('invalid', 'Invalid workspace owner.')
      const input = validateSnapshot(snapshot)
      if (!input.ok) return input
      const current = await checkpoint(tx, owner)
      if (!current.ok) return current
      const match = checkRevision(current.value?.revision ?? null, expected)
      if (!match.ok) return match
      return success(put(tx, owner, token(), input.value))
    })
  }

  async function transfer(name: string, scenario: Scenario, operation: Transfer) {
    const result = await transaction<NamedWorkspace>(
      db,
      ['scenarios', 'workspaces', 'session'],
      'readwrite',
      async (tx) => {
        const title = scenarioName(name)
        if (!title.ok) return title
        const sky = validateSky(scenario)
        if (!sky.ok) return sky
        const latest =
          operation.snapshot === undefined ? undefined : validateSnapshot(operation.snapshot)
        if (latest && !latest.ok) return latest
        let snapshot = latest?.value
        let id = token()
        if (operation.kind !== 'new') {
          const session = read(sessionFields, operation.session)
          if (!session.ok) return session
          if (session.value.owner === previousSessionOwner)
            return failure(
              'conflict',
              'The previous session stays separate from saved observations.',
            )
          if (operation.kind === 'move' && session.value.owner !== null)
            return failure('conflict', 'Only an unnamed workspace can be promoted.')
          const source = await authorize(tx, session.value, operation.session)
          if (!source.ok) return source
          snapshot ??= source.value.snapshot
          if (operation.kind === 'move') id = session.value.workspaceId
        }
        if (!snapshot) return failure('invalid', 'A working sky is required.')
        const record = insert(tx, title.value, sky.value)
        const next = put(tx, record.id, id, snapshot)
        if (operation.kind === 'move') {
          const { store, key } = slot(tx, null)
          store.delete(key)
        }
        return success({ record, ...next })
      },
    )
    if (result.ok && operation.kind !== 'new') issued.delete(operation.session)
    return result
  }

  // Clearing is an explicit command. A missing or malformed snapshot passed
  // to writeCheckpoint must never be interpreted as a request to delete.
  async function mutate<T>(
    handle: WorkspaceSession,
    action: (tx: IDBTransaction, session: WorkspaceSession) => T,
  ) {
    const session = read(sessionFields, handle)
    if (!session.ok) return session
    const result = await transaction<T>(
      db,
      stores(session.value.owner),
      'readwrite',
      async (tx) => {
        const current = await authorize(tx, session.value, handle)
        if (!current.ok) return current
        return success(action(tx, session.value))
      },
    )
    if (result.ok) issued.delete(handle)
    return result
  }

  return {
    releaseCheckpoint,
    listWorkspaces: () => listWorkspaces(db),
    async reviewUnavailable(owner: Owner): Promise<Result<UnavailableReview>> {
      if (owner !== null && (typeof owner !== 'string' || !owner.trim()))
        return failure('invalid', 'This autosave cannot be safely identified.')
      const result = await transaction(db, stores(owner), 'readonly', (tx) =>
        inspectUnavailable(tx, owner),
      )
      if (!result.ok) return result
      const { review, work, parent } = result.value
      tickets.set(review, { work, parent })
      return success(review)
    },
    async discardUnavailable(review: UnavailableReview): Promise<Result<void>> {
      const previous = tickets.get(review)
      const stale = failure('conflict', 'This work changed. Review the latest version.')
      if (!previous) return stale
      // Consume before the first await. Even an aborted transaction requires
      // another deliberate review. A clone cannot stand in for this object.
      tickets.delete(review)
      const { owner } = review
      return transaction<void>(db, stores(owner), 'readwrite', async (tx) => {
        const current = await inspectUnavailable(tx, owner)
        if (
          !current.ok ||
          current.value.review.reason !== review.reason ||
          !sameStoredData(previous.work, current.value.work) ||
          !sameStoredData(previous.parent, current.value.parent)
        )
          return stale
        const { store, key } = slot(tx, owner)
        store.delete(key)
        return success(undefined)
      })
    },
    resumeWork(summary: WorkspaceSummary) {
      return withReview<ResumedWorkspace>(summary, 'readonly', (_, work, record) => ({
        ...owned(work),
        record,
      }))
    },
    discardWork(summary: WorkspaceSummary) {
      return withReview<void>(summary, 'readwrite', (tx, work) => {
        const { store, key } = slot(tx, work.owner)
        store.delete(key)
      })
    },
    async replaceWork(
      summary: Review,
      snapshot: WorkingSnapshot,
    ): Promise<Result<OwnedCheckpoint>> {
      const input = validateSnapshot(snapshot)
      if (!input.ok) return input
      return withReview(summary, 'readwrite', (tx, work) =>
        put(tx, work.owner, token(), input.value),
      )
    },
    readCheckpoint(owner: Owner) {
      return transaction<Checkpoint>(db, stores(owner), 'readonly', async (tx) => {
        const result = await checkpoint(tx, owner)
        if (!result.ok) return result
        return result.value ? success(result.value) : failure('missing', 'No checkpoint saved.')
      })
    },
    acquireCheckpoint(owner: Owner, snapshot: WorkingSnapshot) {
      return claim(owner, null, snapshot)
    },
    resumeCheckpoint(owner: Owner, expected: string) {
      return transaction<OwnedCheckpoint>(db, stores(owner), 'readonly', async (tx) => {
        const current = await reviewed(tx, owner, expected)
        return current.ok ? success(owned(current.value)) : current
      })
    },
    replaceCheckpoint(owner: Owner, expected: string, snapshot: WorkingSnapshot) {
      return claim(owner, expected, snapshot)
    },
    async writeCheckpoint(session: WorkspaceSession, snapshot: WorkingSnapshot) {
      const input = validateSnapshot(snapshot)
      if (!input.ok) return input
      return mutate(session, (tx, { owner, workspaceId }) =>
        put(tx, owner, workspaceId, input.value),
      )
    },
    clearCheckpoint(session: WorkspaceSession) {
      return mutate(session, (tx, { owner }) => {
        const { store, key } = slot(tx, owner)
        store.delete(key)
      })
    },
    promote(
      name: string,
      scenario: Scenario,
      session: WorkspaceSession,
      snapshot?: WorkingSnapshot,
    ) {
      return transfer(name, scenario, { kind: 'move', session, snapshot })
    },
    copyWithWorkspace(
      name: string,
      scenario: Scenario,
      session: WorkspaceSession,
      snapshot?: WorkingSnapshot,
    ) {
      return transfer(name, scenario, { kind: 'copy', session, snapshot })
    },
    createWithWorkspace(name: string, scenario: Scenario, snapshot: WorkingSnapshot) {
      return transfer(name, scenario, { kind: 'new', snapshot })
    },
  }
}
