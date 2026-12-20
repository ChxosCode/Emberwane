import { resolveTime, type Scenario } from '../scenarios'
import {
  checkpointVersion,
  checkRevision,
  failure,
  scenarioName,
  success,
  validateCheckpoint,
  validateScenarioRecord,
  validateSky,
  validateSnapshot,
  type Checkpoint,
  type LibraryListing,
  type LibrarySummary,
  type LocalScenario,
  type Result,
  type WorkingSnapshot,
} from './contracts'
import { connect, requestValue, transaction, type LibraryOptions, type Store } from './database'

export { scenarioName, suggestCopyName } from './contracts'
export type {
  Checkpoint,
  Failure,
  LibraryListing,
  LibrarySummary,
  LocalScenario,
  Result,
  WorkingSnapshot,
} from './contracts'
export type { LibraryOptions } from './database'

// IDs and write tokens must be independent of the simulation seeds and time.
// getRandomValues also works on a development machine served over local HTTP.
function token() {
  return Array.from(crypto.getRandomValues(new Uint8Array(16)), (n) =>
    n.toString(16).padStart(2, '0'),
  ).join('')
}

async function saved(tx: IDBTransaction, id: string): Promise<Result<LocalScenario>> {
  const cursor = await requestValue(tx.objectStore('scenarios').openCursor(id))
  return cursor
    ? validateScenarioRecord(cursor.value, id)
    : failure('missing', 'Scenario not found.')
}

// Only mutations use this check. Never skip a conflict test because a caller
// omitted an expected revision.
function atRevision<T extends { readonly revision: string } | null>(
  record: Result<T>,
  expected: string | null,
): Result<T> {
  if (!record.ok) return record
  const matches = checkRevision(record.value?.revision ?? null, expected)
  return matches.ok ? record : matches
}

function insert(tx: IDBTransaction, name: string, scenario: Scenario) {
  const id = token()
  const now = Date.now()
  const record = Object.freeze({
    id,
    name,
    revision: token(),
    createdAt: now,
    modifiedAt: now,
    scenario,
  })
  tx.objectStore('scenarios').add(record, id)
  return record
}

function checkpointStores(owner: string | null): Store[] {
  return owner === null ? ['session'] : ['scenarios', 'workspaces']
}

function slot(tx: IDBTransaction, owner: string | null) {
  return {
    store: tx.objectStore(owner === null ? 'session' : 'workspaces'),
    key: owner ?? 'current',
  }
}

async function checkpoint(
  tx: IDBTransaction,
  owner: string | null,
): Promise<Result<Checkpoint | null>> {
  // Check membership in the same transaction as the write. The current saved
  // sky can be newer or incompatible without invalidating the private sky.
  if (
    owner !== null &&
    (await requestValue(tx.objectStore('scenarios').getKey(owner))) === undefined
  )
    return failure('missing', 'The owner of this checkpoint no longer exists.')
  const { store, key } = slot(tx, owner)
  const cursor = await requestValue(store.openCursor(key))
  return cursor ? validateCheckpoint(cursor.value, owner) : success(null)
}

function putCheckpoint(tx: IDBTransaction, owner: string | null, snapshot: WorkingSnapshot) {
  const { store, key } = slot(tx, owner)
  const value = Object.freeze({
    owner,
    version: checkpointVersion,
    revision: token(),
    modifiedAt: Date.now(),
    snapshot,
  })
  store.put(value, key)
  return value
}

function library(db: IDBDatabase) {
  function change(id: string, expected: string, edits: { name: string } | { scenario: Scenario }) {
    return transaction<LocalScenario>(db, ['scenarios'], 'readwrite', async (tx) => {
      // Take ownership before the first asynchronous read.
      const input = 'name' in edits ? scenarioName(edits.name) : validateSky(edits.scenario)
      if (!input.ok) return input
      const current = atRevision(await saved(tx, id), expected)
      if (!current.ok) return current
      const previous = current.value
      const next =
        typeof input.value === 'string'
          ? { name: input.value }
          : { scenario: { ...input.value, opening: previous.scenario.opening } }
      // A relative opening must still resolve against a changed epoch.
      const updated = validateScenarioRecord(
        {
          ...previous,
          ...next,
          revision: token(),
          modifiedAt: Math.max(Date.now(), previous.modifiedAt),
        },
        id,
      )
      if (updated.ok) tx.objectStore('scenarios').put(updated.value, id)
      return updated
    })
  }

  return {
    close: () => db.close(),

    list() {
      return transaction<LibraryListing>(db, ['scenarios'], 'readonly', async (tx) => {
        const store = tx.objectStore('scenarios')
        const [keys, records] = await Promise.all([
          requestValue(store.getAllKeys()),
          requestValue(store.getAll()),
        ])
        const items: LibrarySummary[] = []
        const problems: LibraryListing['problems'][number][] = []
        for (const [i, key] of keys.entries()) {
          const id = typeof key === 'string' ? key : ''
          const record = validateScenarioRecord(records[i], id)
          if (!record.ok) {
            problems.push({ ...record, id })
            continue
          }
          const {
            scenario: { sky, opening },
            ...metadata
          } = record.value
          items.push({
            ...metadata,
            showerId: sky.shower.id,
            landscapeId: sky.landscapeId,
            openingUtcMs: resolveTime(sky.epochUtcMs, opening.time),
          })
        }
        // IndexedDB returns keys in order. Keep that stable order for ties.
        items.sort((a, b) => b.modifiedAt - a.modifiedAt)
        return success({ items, problems })
      })
    },

    read(id: string) {
      return transaction(db, ['scenarios'], 'readonly', (tx) => saved(tx, id))
    },

    create(name: string, scenario: Scenario) {
      return transaction<LocalScenario>(db, ['scenarios'], 'readwrite', async (tx) => {
        const title = scenarioName(name)
        if (!title.ok) return title
        const sky = validateSky(scenario)
        if (!sky.ok) return sky
        return success(insert(tx, title.value, sky.value))
      })
    },

    update(id: string, expected: string, scenario: Scenario) {
      return change(id, expected, { scenario })
    },

    rename(id: string, expected: string, name: string) {
      return change(id, expected, { name })
    },

    duplicate(id: string, expected: string, name: string) {
      return transaction<LocalScenario>(db, ['scenarios'], 'readwrite', async (tx) => {
        const title = scenarioName(name)
        if (!title.ok) return title
        const current = atRevision(await saved(tx, id), expected)
        if (!current.ok) return current
        return success(insert(tx, title.value, current.value.scenario))
      })
    },

    remove(id: string, expected: string, expectedWorkspace: string | null) {
      return transaction<void>(db, ['scenarios', 'workspaces'], 'readwrite', async (tx) => {
        const current = atRevision(await saved(tx, id), expected)
        if (!current.ok) return current
        const work = atRevision(await checkpoint(tx, id), expectedWorkspace)
        if (!work.ok) return work
        tx.objectStore('scenarios').delete(id)
        tx.objectStore('workspaces').delete(id)
        return success(undefined)
      })
    },

    readCheckpoint(owner: string | null) {
      return transaction<Checkpoint>(db, checkpointStores(owner), 'readonly', async (tx) => {
        const current = await checkpoint(tx, owner)
        if (!current.ok) return current
        return current.value ? success(current.value) : failure('missing', 'No checkpoint saved.')
      })
    },

    writeCheckpoint(owner: string | null, expected: string | null, snapshot: WorkingSnapshot) {
      return transaction<Checkpoint>(db, checkpointStores(owner), 'readwrite', async (tx) => {
        const input = validateSnapshot(snapshot)
        if (!input.ok) return input
        const current = atRevision(await checkpoint(tx, owner), expected)
        if (!current.ok) return current
        return success(putCheckpoint(tx, owner, input.value))
      })
    },

    clearCheckpoint(owner: string | null, expected: string) {
      return transaction<void>(db, checkpointStores(owner), 'readwrite', async (tx) => {
        const current = atRevision(await checkpoint(tx, owner), expected)
        if (!current.ok) return current
        const { store, key } = slot(tx, owner)
        store.delete(key)
        return success(undefined)
      })
    },

    /** First save moves exactly the unnamed checkpoint the caller reviewed. */
    promote(name: string, scenario: Scenario, expectedSession: string) {
      return transaction<LocalScenario>(
        db,
        ['session', 'scenarios', 'workspaces'],
        'readwrite',
        async (tx) => {
          const title = scenarioName(name)
          if (!title.ok) return title
          const sky = validateSky(scenario)
          if (!sky.ok) return sky
          const pending = atRevision(await checkpoint(tx, null), expectedSession)
          if (!pending.ok) return pending
          if (!pending.value) return failure('missing', 'No unnamed session to move.')
          const record = insert(tx, title.value, sky.value)
          putCheckpoint(tx, record.id, pending.value.snapshot)
          const { store, key } = slot(tx, null)
          store.delete(key)
          return success(record)
        },
      )
    },
  }
}

export type Library = ReturnType<typeof library>

export async function openLibrary(options: LibraryOptions = {}): Promise<Result<Library>> {
  const result = await connect(options)
  return result.ok ? success(library(result.value)) : result
}
