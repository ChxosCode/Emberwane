import { randomUUID } from 'node:crypto'
import { previousSessionOwner } from '../src/observer/previousSession'
import { expect, test } from '../tools/release/browser'

test.beforeEach(async ({ page }) => {
  await page.goto('/e2e/fixtures/storage.html?case=' + randomUUID())
  await page.waitForFunction(() => !!window.storageTest)
})
test.afterEach(async ({ page }) => {
  await page.evaluate(() => window.storageTest?.cleanup())
})

test('keeps one private position through competing writes and named operations without moving older studies', async ({
  page,
}) => {
  const result = await page.evaluate(async (owner) => {
    const { db, ok, open, snapshot, gem, per, sampleWorkspace, interrupt } = window.storageTest
    const unnamed = ok(await db.acquireCheckpoint(null, sampleWorkspace(gem, 'train')))
    const study = ok(await db.createWithWorkspace('Legacy', per, sampleWorkspace(gem, 'recovery')))
    const previous = ok(await db.acquireCheckpoint(owner, snapshot))
    const summary = ok(await db.listWorkspaces()).items.find((item) => item.owner === owner)!
    const named = ok(await db.create('Named', gem))
    const renamed = ok(await db.rename(named.id, named.revision, 'Renamed'))
    ok(await db.remove(renamed.id, renamed.revision, null))
    const interrupted = await interrupt('delete', () => db.discardWork(summary))
    const intact = ok(await db.readCheckpoint(owner))
    const other = ok(await open())
    try {
      const resumed = ok(await other.resumeWork(summary))
      const competing = ok(
        await other.writeCheckpoint(resumed.session, {
          ...snapshot,
          observation: { ...snapshot.observation, rate: 60 },
        }),
      )
      const staleWrite = await db.writeCheckpoint(previous.session, snapshot)
      const staleReplace = await db.replaceWork(summary, snapshot)
      const staleDiscard = await db.discardWork(summary)
      const current = ok(await db.listWorkspaces())
      const row = current.items.find((item) => item.owner === owner)!
      const active = ok(await db.resumeWork(row))
      ok(await db.discardWork(row))
      return {
        interrupted,
        intact,
        original: previous.checkpoint,
        staleWrite,
        staleReplace,
        staleDiscard,
        active,
        competing: competing.checkpoint,
        after: ok(await db.listWorkspaces()),
        oldTrain: unnamed.checkpoint,
        train: ok(await db.readCheckpoint(null)),
        oldStudy: study.checkpoint,
        study: ok(await db.readCheckpoint(study.record.id)),
      }
    } finally {
      other.close()
    }
  }, previousSessionOwner)
  expect(result.interrupted).toMatchObject({ ok: false, reason: 'interrupted' })
  expect(result.intact).toEqual(result.original)
  for (const stale of [result.staleWrite, result.staleReplace, result.staleDiscard])
    expect(stale).toMatchObject({ ok: false, reason: 'conflict' })
  expect(result.active.record).toBeNull()
  expect(result.active.checkpoint).toEqual(result.competing)
  expect(result.after.items).toHaveLength(2)
  expect(result.after.problems).toEqual([])
  expect(result.study).toEqual(result.oldStudy)
  expect(result.train).toEqual(result.oldTrain)
})

test('never replaces or discards an unavailable session on a stale review', async ({ page }) => {
  const result = await page.evaluate(async (owner) => {
    const { db, ok, raw, snapshot } = window.storageTest
    const { checkpoint } = ok(await db.acquireCheckpoint(owner, snapshot))
    const connection = await raw()
    async function damage(version: number) {
      const tx = connection.transaction('session', 'readwrite')
      tx.objectStore('session').put({ ...checkpoint, version }, 'previous')
      await new Promise<void>((resolve, reject) => {
        tx.oncomplete = () => resolve()
        tx.onabort = () => reject(tx.error)
      })
    }
    try {
      await damage(99)
      const listing = ok(await db.listWorkspaces())
      const refused = await db.acquireCheckpoint(owner, snapshot)
      const review = ok(await db.reviewUnavailable(owner))
      await damage(100)
      const stale = await db.discardUnavailable(review)
      const protectedWork = await db.readCheckpoint(owner)
      ok(await db.discardUnavailable(ok(await db.reviewUnavailable(owner))))
      return { listing, refused, stale, protectedWork, absent: await db.readCheckpoint(owner) }
    } finally {
      connection.close()
    }
  }, previousSessionOwner)
  expect(result.listing.items).toEqual([])
  expect(result.listing.problems).toMatchObject([
    { owner: previousSessionOwner, reason: 'incompatible', reviewable: true },
  ])
  expect(result.refused).toMatchObject({ ok: false, reason: 'incompatible' })
  expect(result.stale).toMatchObject({ ok: false, reason: 'conflict' })
  expect(result.protectedWork).toMatchObject({ ok: false, reason: 'incompatible' })
  expect(result.absent).toMatchObject({ ok: false, reason: 'missing' })
})
