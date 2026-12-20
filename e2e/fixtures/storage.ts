import { openLibrary } from '../../src/persistence'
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

// Simulate interruption after a successful delete request, before the enclosing
// transaction can commit the other stores. Keep the native transaction real.
async function interrupt<T>(operation: () => Promise<T>) {
  const remove = IDBObjectStore.prototype.delete
  IDBObjectStore.prototype.delete = function (key) {
    const req = remove.call(this, key)
    req.addEventListener('success', () => this.transaction.abort())
    return req
  }
  try {
    return await operation()
  } finally {
    IDBObjectStore.prototype.delete = remove
  }
}

const name = 'emberwane-storage-test-' + new URL(location.href).searchParams.get('case')
const db = ok(await openLibrary({ name }))
const gem = guideScenario('watch')
const per = guideScenario('watchPerseids')
const snapshot = {
  scenario: gem,
  utcMs: gem.sky.epochUtcMs + 12345.625,
  view: { azimuth: 42, altitude: 31, fov: 39 },
  rate: 10,
}

// This page has no Vue application or renderer. Raw access is limited to the
// fixture database for fault injection and independent checks of stored data.
const fixture = {
  db,
  ok,
  gem,
  per,
  snapshot,
  interrupt,
  request,
  open: (factory?: IDBFactory) => openLibrary(factory ? { name, factory } : { name }),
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
