import { failure, success, type Failure, type Result } from './contracts'
import { libraryDatabaseName } from './databaseName'

export type Store = 'scenarios' | 'workspaces' | 'session'
export interface LibraryOptions {
  readonly name?: string
  readonly factory?: IDBFactory
  readonly existingOnly?: boolean
}

// Independent of both the portable format and the private checkpoint version.
const databaseVersion = 1
const stores: readonly Store[] = ['scenarios', 'workspaces', 'session']

function upgrade(db: IDBDatabase, previous: number) {
  if (previous < 1) for (const name of stores) db.createObjectStore(name)
}

function storageFailure(error: unknown, fallback: 'unavailable' | 'interrupted'): Failure {
  const name = error instanceof Error || error instanceof DOMException ? error.name : ''
  switch (name) {
    case 'VersionError':
      return failure('incompatible', 'The library requires a newer version of Emberwane.')
    case 'QuotaExceededError':
      return failure('quota', 'There is not enough browser storage to save these changes.')
    case 'ConstraintError':
      return failure('conflict', 'A saved record already exists.')
    case 'SecurityError':
    case 'InvalidStateError':
    case 'NotAllowedError':
      return failure('unavailable', 'Browser storage is unavailable or closed.')
    case 'AbortError':
      return failure('interrupted', 'The browser canceled the storage operation.')
    default:
      return fallback === 'unavailable'
        ? failure('unavailable', 'Could not open the local library.')
        : failure('interrupted', 'The storage operation did not complete.')
  }
}

export function connect(options: LibraryOptions): Promise<Result<IDBDatabase>> {
  return new Promise((resolve) => {
    const existingOnly = options.existingOnly
    let request: IDBOpenDBRequest
    try {
      const factory = options.factory ?? globalThis.indexedDB
      request = factory.open(options.name ?? libraryDatabaseName, databaseVersion)
    } catch (error) {
      resolve(storageFailure(error, 'unavailable'))
      return
    }

    // A blocked open request cannot be canceled directly. If it wakes after
    // the caller has received a failure, never let it upgrade or retain a handle.
    let retired = false
    let missing = false
    request.onblocked = () => {
      retired = true
      resolve(failure('blocked', 'Close other Emberwane tabs and reopen the library.'))
    }
    request.onupgradeneeded = (event) => {
      // A library can disappear after databases() and before open(). Never
      // create or migrate a library merely to look for autosaves.
      if (existingOnly || retired) {
        missing = event.oldVersion === 0
        request.transaction?.abort()
      } else upgrade(request.result, event.oldVersion)
    }
    request.onerror = () =>
      resolve(
        missing
          ? failure('missing', 'No local library exists.')
          : storageFailure(request.error, 'unavailable'),
      )
    request.onsuccess = () => {
      const db = request.result
      if (retired) return db.close()
      if (!stores.every((name) => db.objectStoreNames.contains(name))) {
        db.close()
        resolve(failure('invalid', 'The local library is missing a required store.'))
        return
      }
      db.onversionchange = () => db.close()
      resolve(success(db))
    }
  })
}

export function requestValue<T>(request: IDBRequest<T>): Promise<T> {
  return new Promise((resolve, reject) => {
    request.onsuccess = () => resolve(request.result)
    request.onerror = () => reject(request.error)
  })
}

// Operations may await only requests belonging to this transaction. Never
// yield to a timer, renderer or external calculation during a read/modify/write.
export function transaction<T>(
  db: IDBDatabase,
  names: Store[],
  mode: IDBTransactionMode,
  run: (tx: IDBTransaction) => Promise<Result<T>>,
): Promise<Result<T>> {
  return new Promise((resolve) => {
    let tx: IDBTransaction
    try {
      tx = db.transaction(names, mode)
    } catch (error) {
      resolve(storageFailure(error, 'unavailable'))
      return
    }
    let outcome: Result<T> | undefined
    tx.oncomplete = () =>
      resolve(outcome ?? failure('interrupted', 'The transaction closed early.'))
    tx.onabort = () =>
      resolve(outcome && !outcome.ok ? outcome : storageFailure(tx.error, 'interrupted'))

    function abort(reason: Failure) {
      outcome = reason
      try {
        tx.abort()
      } catch {
        // A failed request can already have started aborting the transaction.
        resolve(reason)
      }
    }
    void run(tx).then(
      (result) => {
        if (result.ok) outcome = result
        else abort(result)
      },
      (error: unknown) => abort(storageFailure(error, 'interrupted')),
    )
  })
}

// IDs and write tokens must be independent of the simulation seeds and time.
// getRandomValues also works on a development machine served over local HTTP.
export function token() {
  return Array.from(crypto.getRandomValues(new Uint8Array(16)), (n) =>
    n.toString(16).padStart(2, '0'),
  ).join('')
}
