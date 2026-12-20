import { openLibrary, type WorkspaceSession } from '../../src/persistence'
import { observationWorkspace } from '../../src/persistence/workspace'
import { sampleWorkspace } from '../../src/persistence/workspaceFixture'
import { guideScenario } from './guideScenario'

function ok<T>(result: { ok: true; value: T } | { ok: false; reason: string }): T {
  if (!result.ok) throw Error('Unexpected storage failure ' + result.reason)
  return result.value
}

function request<T>(req: IDBRequest<T>): Promise<T> {
  return new Promise((resolve, reject) => {
    req.onsuccess = () => resolve(req.result)
    req.onerror = () => reject(req.error)
  })
}

// Abort after a native write succeeds, before the transaction can commit.
async function interrupt<T, M extends 'delete' | 'add'>(method: M, operation: () => Promise<T>) {
  const prototype = IDBObjectStore.prototype
  const original = prototype[method]
  prototype[method] = new Proxy(original, {
    apply(write, store: IDBObjectStore, args) {
      const req = Reflect.apply(write, store, args)
      req.addEventListener('success', () => store.transaction.abort())
      return req
    },
  })
  try {
    return await operation()
  } finally {
    prototype[method] = original
  }
}

const name = 'emberwane-storage-test-' + new URL(location.href).searchParams.get('case')
const db = ok(await openLibrary({ name }))
const gem = guideScenario('watch')
const per = guideScenario('watchPerseids')
const snapshot = observationWorkspace(
  gem,
  gem.sky.epochUtcMs + 12345.625,
  { azimuth: 42, altitude: 31, fov: 39 },
  10,
)

// Inject an older or incompatible record, or inspect its exact stored form
// independently of the application reader. Wait for commit before continuing.
async function rawWorkspace(id: string, record?: unknown): Promise<unknown> {
  const connection = await request(indexedDB.open(name))
  try {
    const tx = connection.transaction('workspaces', record === undefined ? 'readonly' : 'readwrite')
    const store = tx.objectStore('workspaces')
    const req = record === undefined ? store.get(id) : store.put(record, id)
    return await new Promise((resolve, reject) => {
      tx.oncomplete = () => resolve(req.result)
      tx.onabort = () => reject(tx.error)
    })
  } finally {
    connection.close()
  }
}

// This page has no Vue application or renderer. Raw access is limited to the
// fixture database for fault injection and independent checks of stored data.
const fixture = {
  session: null as WorkspaceSession | null,
  db,
  ok,
  gem,
  per,
  snapshot,
  sampleWorkspace,
  interrupt,
  request,
  rawWorkspace,
  open: (factory?: IDBFactory, existingOnly = false) =>
    openLibrary({ name, existingOnly, ...(factory && { factory }) }),
  raw: (version?: number) => request(indexedDB.open(name, version)),
  cleanup() {
    db.close()
    return request(indexedDB.deleteDatabase(name))
  },
}

declare global {
  interface Window {
    storageTest: typeof fixture
  }
}
window.storageTest = fixture
