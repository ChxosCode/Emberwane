import type { Page } from '../../tools/release/browser'
import { libraryDatabaseName } from '../../src/persistence/databaseName'

// The runner performs only readonly queries. Observe the application's writes
// through transaction completion, including the conflict in a competing tab.
export async function measureCheckpoints(page: Page) {
  await page.addInitScript((name) => {
    IDBDatabase.prototype.transaction = new Proxy(IDBDatabase.prototype.transaction, {
      apply(start, db: IDBDatabase, args) {
        const tx: IDBTransaction = Reflect.apply(start, db, args)
        if (
          db.name !== name ||
          tx.mode !== 'readwrite' ||
          !(tx.objectStoreNames.contains('workspaces') || tx.objectStoreNames.contains('session'))
        )
          return tx
        const data = document.documentElement.dataset
        const at = performance.now()
        tx.addEventListener('complete', () => {
          data.checkpointCommits = String(Number(data.checkpointCommits ?? 0) + 1)
          data.checkpointDuration = (performance.now() - at).toFixed(1)
        })
        tx.addEventListener('abort', () => {
          data.checkpointAborted = 'true'
        })
        return tx
      },
    })
  }, libraryDatabaseName)
}
