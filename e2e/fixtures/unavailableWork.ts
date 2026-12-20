import type { Page } from '../../tools/release/browser'
import { libraryDatabaseName } from '../../src/persistence/databaseName'

// Change one existing autosave. Keep its owner, revision, ID and save time
// fixed even when a test changes the contents again during confirmation.
export async function makeUnavailable(
  page: Page,
  owner: string | null = null,
  fault: 'future' | 'crossing' | 'damaged' = 'future',
) {
  await page.evaluate(
    async ({ name, owner, fault }) => {
      const db = await new Promise<IDBDatabase>((resolve, reject) => {
        const request = indexedDB.open(name)
        request.onupgradeneeded = () => request.transaction?.abort()
        request.onerror = () => reject(request.error)
        request.onsuccess = () => resolve(request.result)
      })
      try {
        await new Promise<void>((resolve, reject) => {
          const store = owner === null ? 'session' : 'workspaces'
          const tx = db.transaction(store, 'readwrite')
          tx.onabort = () => reject(tx.error ?? Error('Missing checkpoint or flight'))
          tx.oncomplete = () => resolve()
          const request = tx.objectStore(store).openCursor(owner ?? 'current')
          request.onsuccess = () => {
            const cursor = request.result
            if (!cursor || cursor.value.owner !== owner) return tx.abort()
            const work = cursor.value
            if (fault === 'future') work.version = 999
            else if (fault === 'crossing') {
              const entry = work.snapshot.investigation?.flight.entry
              if (!entry) return tx.abort()
              entry.utcMs += 1
            } else {
              work.snapshot.privateMarker = (work.snapshot.privateMarker ?? '') + 'unpublished'
            }
            cursor.update(work)
          }
        })
      } finally {
        db.close()
      }
    },
    { name: libraryDatabaseName, owner, fault },
  )
}
