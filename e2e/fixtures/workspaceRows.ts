import { expect, type Page } from '../../tools/release/browser'
import type { Checkpoint, LocalScenario } from '../../src/persistence'
import { libraryDatabaseName } from '../../src/persistence/databaseName'

export async function nameSky(page: Page, name: string) {
  const field = page.getByRole('textbox', { name: 'Name', exact: true })
  await field.fill(name)
  await field.press('Enter')
  await expect(page.getByRole('dialog')).toHaveCount(0)
}
export async function openSky(page: Page, name: string, activationTimeout = 15_000) {
  for (const label of ['Explore', 'My scenarios'])
    await page.getByRole('button', { name: label, exact: true }).click()
  await page
    .getByRole('group', { name, exact: true })
    .getByRole('button', { name: 'Open', exact: true })
    .click()
  await expect(page.getByRole('dialog')).toHaveCount(0, { timeout: activationTimeout })
}

export function shareButton(page: Page, name: string) {
  return page
    .getByRole('group', { name, exact: true })
    .getByRole('button', { name: 'Share', exact: true })
}

// Observe the persisted rows directly without creating a database in an idle
// visit. Read all three stores together to detect partial promotions and copies.
export async function rows(page: Page) {
  return page.evaluate(async (name) => {
    const exists = (await indexedDB.databases()).some((db) => db.name === name)
    if (!exists) return { skies: [], named: [], unnamed: [] }
    const db = await new Promise<IDBDatabase>((resolve, reject) => {
      const request = indexedDB.open(name)
      request.onupgradeneeded = () => request.transaction?.abort()
      request.onsuccess = () => resolve(request.result)
      request.onerror = () => reject(request.error)
    })
    try {
      const tx = db.transaction(['scenarios', 'workspaces', 'session'], 'readonly')
      const read = <T>(store: string) =>
        new Promise<T[]>((resolve, reject) => {
          const request = tx.objectStore(store).getAll()
          request.onsuccess = () => resolve(request.result)
          request.onerror = () => reject(request.error)
        })
      const [skies, named, unnamed] = await Promise.all([
        read<LocalScenario>('scenarios'),
        read<Checkpoint>('workspaces'),
        read<Checkpoint>('session'),
      ])
      return { skies, named, unnamed }
    } finally {
      db.close()
    }
  }, libraryDatabaseName)
}
