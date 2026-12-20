import { randomUUID } from 'node:crypto'
import { expect, test } from '../tools/release/browser'
import { storageCases } from '../tools/release/storageCases'

const missing = { ok: false, reason: 'missing' }
const conflict = { ok: false, reason: 'conflict' }
const interrupted = { ok: false, reason: 'interrupted' }
const incompatible = { ok: false, reason: 'incompatible' }
const unavailable = { ok: false, reason: 'unavailable' }
const invalid = { ok: false, reason: 'invalid' }

test.beforeEach(async ({ page }) => {
  await page.goto('/e2e/fixtures/storage.html?case=' + randomUUID())
  await page.waitForFunction(() => !!window.storageTest)
})

test.afterEach(async ({ page }) => {
  await page.evaluate(() => window.storageTest?.cleanup())
})

test(storageCases.roundTrip, async ({ page }) => {
  const { originals, checkpoint } = await page.evaluate(async () => {
    const { db, ok, gem, per, snapshot } = window.storageTest
    const opening = { ...per.opening, time: { kind: 'relative', offsetMs: 7000.125 } as const }
    const saved = [
      ok(await db.create('Winter', gem)),
      ok(await db.create('Summer', { ...per, opening })),
    ]
    const checkpoint = ok(await db.writeCheckpoint(saved[1]!.id, null, snapshot))
    db.close()
    return { originals: saved, checkpoint }
  })
  await page.reload()
  await page.waitForFunction(() => !!window.storageTest)
  const { restored, resumed } = await page.evaluate(
    async (ids) => {
      const { db, ok } = window.storageTest
      const restored = await Promise.all(ids.map(async (id) => ok(await db.read(id))))
      return { restored, resumed: ok(await db.readCheckpoint(ids[1]!)) }
    },
    originals.map((item) => item.id),
  )
  expect(restored).toEqual(originals)
  expect(resumed).toEqual(checkpoint)
  expect(restored[0]!.scenario).toMatchObject({
    sky: { shower: { id: 'GEM' } },
    opening: { time: { kind: 'absolute' } },
  })
  expect(restored[1]!.scenario).toMatchObject({
    sky: { shower: { id: 'PER' } },
    opening: { time: { kind: 'relative', offsetMs: 7000.125 } },
  })
})

test(storageCases.edit, async ({ page }) => {
  const result = await page.evaluate(async () => {
    const { db, ok, gem, per, snapshot } = window.storageTest
    const opening = {
      ...gem.opening,
      time: { kind: 'relative', offsetMs: -1075.125 } as const,
      rate: 0.5,
      autoplay: true,
    }
    const before = ok(await db.create('Winter', { ...gem, opening }))
    const other = ok(await db.create('Summer', per))
    const work = ok(await db.writeCheckpoint(before.id, null, snapshot))
    const moved = { ...gem, sky: { ...gem.sky, epochUtcMs: gem.sky.epochUtcMs + 60000 } }
    // Use explicit times for the sort assertion even with coarse browser timers.
    const now = Date.now
    Date.now = () => other.modifiedAt + 1000
    try {
      const updated = ok(await db.update(before.id, before.revision, moved))
      const stale = await db.update(before.id, before.revision, per)
      const bad = await db.rename(before.id, updated.revision, '  ')
      const wrong = { ...gem, compatibility: { ...gem.compatibility, sharedScience: 999 } }
      const unavailable = await db.update(before.id, updated.revision, wrong)
      return {
        updated,
        stale,
        bad,
        unavailable,
        work,
        opening,
        target: moved.sky.epochUtcMs + opening.time.offsetMs,
        items: ok(await db.list()).items,
        current: ok(await db.read(before.id)),
        study: ok(await db.readCheckpoint(before.id)),
      }
    } finally {
      Date.now = now
    }
  })
  expect(result.current).toEqual(result.updated)
  expect(result.current.scenario.opening).toEqual(result.opening)
  expect(result.study).toEqual(result.work)
  expect(result).toMatchObject({ stale: conflict, bad: invalid, unavailable: incompatible })
  expect(result.items.map((item) => item.name)).toEqual(['Winter', 'Summer'])
  expect(result.items[0]).toEqual({
    id: result.updated.id,
    name: result.updated.name,
    revision: result.updated.revision,
    createdAt: result.updated.createdAt,
    modifiedAt: result.updated.modifiedAt,
    openingUtcMs: result.target,
    showerId: 'GEM',
    landscapeId: result.updated.scenario.sky.landscapeId,
  })
})

test(storageCases.copy, async ({ page }) => {
  const result = await page.evaluate(async () => {
    const { db, ok, gem, snapshot } = window.storageTest
    const first = ok(await db.create('First', gem))
    const work = ok(await db.writeCheckpoint(first.id, null, snapshot))
    const renamed = ok(await db.rename(first.id, first.revision, '  Valley '))
    const copy = ok(await db.duplicate(first.id, renamed.revision, renamed.name))
    return {
      first,
      renamed,
      copy,
      work,
      items: ok(await db.list()).items,
      originalWork: ok(await db.readCheckpoint(first.id)),
      copiedWork: await db.readCheckpoint(copy.id),
    }
  })
  expect(result.renamed).toMatchObject({ id: result.first.id, name: 'Valley' })
  expect(result.renamed.revision).not.toBe(result.first.revision)
  expect(result.copy.id).not.toBe(result.first.id)
  expect(result.copy.scenario).toEqual(result.first.scenario)
  expect(result.items.map((item) => item.name)).toEqual(['Valley', 'Valley'])
  expect(result.originalWork).toEqual(result.work)
  expect(result.copiedWork).toMatchObject(missing)
})

test(storageCases.promote, async ({ page }) => {
  const result = await page.evaluate(async () => {
    const { db, ok, per, gem, snapshot } = window.storageTest
    const session = ok(await db.writeCheckpoint(null, null, snapshot))
    const stale = await db.promote('Old', gem, 'expired')
    const saved = ok(await db.promote('Summer', per, session.revision))
    const { id } = saved
    const updated = ok(
      await db.update(id, saved.revision, { ...gem, sky: { ...gem.sky, seed: 77 } }),
    )
    const work = ok(await db.readCheckpoint(id))
    ok(await db.clearCheckpoint(id, work.revision))
    const sessionAfterSave = await db.readCheckpoint(null)
    const next = ok(await db.writeCheckpoint(null, null, snapshot))
    ok(await db.clearCheckpoint(null, next.revision))
    return {
      stale,
      saved,
      updated,
      snapshot,
      work,
      count: ok(await db.list()).items.length,
      sessionAfterSave,
      sessionAfterClear: await db.readCheckpoint(null),
      cleared: await db.readCheckpoint(id),
    }
  })
  expect(result.stale).toMatchObject(conflict)
  expect(result.count).toBe(1)
  expect(result.saved.scenario.sky.shower.id).toBe('PER')
  expect(result.updated.scenario.sky.seed).toBe(77)
  expect(result.updated.scenario.opening).toEqual(result.saved.scenario.opening)
  expect(result.work).toMatchObject({ owner: result.saved.id, snapshot: result.snapshot })
  expect(result.sessionAfterSave).toMatchObject(missing)
  expect(result.sessionAfterClear).toMatchObject(missing)
  expect(result.cleared).toMatchObject(missing)
})

test(storageCases.stale, async ({ page, context }) => {
  const second = await context.newPage()
  try {
    await second.goto(page.url())
    await second.waitForFunction(() => !!window.storageTest)
    const original = await page.evaluate(async () => {
      const { db, ok, gem } = window.storageTest
      return ok(await db.create('Winter', gem))
    })
    const writes = await Promise.all(
      [page, second].map((tab, i) =>
        tab.evaluate(
          async ({ id, revision, i }) => {
            const { db, snapshot } = window.storageTest
            const sky = await db.rename(id, revision, 'Tab ' + i)
            const work = await db.writeCheckpoint(id, null, { ...snapshot, rate: i + 1 })
            return { sky, work }
          },
          { id: original.id, revision: original.revision, i },
        ),
      ),
    )
    const current = await page.evaluate(async (id) => {
      const { db } = window.storageTest
      return { sky: await db.read(id), work: await db.readCheckpoint(id) }
    }, original.id)
    for (const key of ['sky', 'work'] as const) {
      const attempts = writes.map((write) => write[key])
      expect(attempts.filter((result) => result.ok)).toEqual([current[key]])
      expect(attempts.find((result) => !result.ok)).toMatchObject(conflict)
    }
  } finally {
    await second.close()
  }
})

test(storageCases.remove, async ({ page }) => {
  const result = await page.evaluate(async () => {
    const { db, ok, gem, snapshot, raw, request } = window.storageTest
    const { id, revision } = ok(await db.create('One', gem))
    const old = ok(await db.writeCheckpoint(id, null, snapshot))
    const latest = ok(await db.writeCheckpoint(id, old.revision, { ...snapshot, rate: 5 }))
    const stale = await db.remove(id, revision, old.revision)
    ok(await db.remove(id, revision, latest.revision))
    const late = await db.writeCheckpoint(id, latest.revision, snapshot)
    const connection = await raw()
    const orphaned = await request(
      connection.transaction('workspaces').objectStore('workspaces').count(id),
    )
    connection.close()
    return { stale, late, orphaned, saved: await db.read(id) }
  })
  expect(result).toMatchObject({ stale: conflict, late: missing, saved: missing, orphaned: 0 })
})

test(storageCases.abort, async ({ page }) => {
  const result = await page.evaluate(async () => {
    const { db, ok, gem, snapshot, interrupt } = window.storageTest
    const session = ok(await db.writeCheckpoint(null, null, snapshot))
    const promote = await interrupt(() => db.promote('Failed', gem, session.revision))
    const retained = ok(await db.readCheckpoint(null))
    const saved = ok(await db.promote('Kept', gem, session.revision))
    const work = ok(await db.readCheckpoint(saved.id))
    const remove = await interrupt(() => db.remove(saved.id, saved.revision, work.revision))
    return {
      promote,
      session,
      retained,
      saved,
      work,
      remove,
      count: ok(await db.list()).items.length,
      sky: ok(await db.read(saved.id)),
      checkpoint: ok(await db.readCheckpoint(saved.id)),
    }
  })
  expect(result).toMatchObject({ promote: interrupted, remove: interrupted, count: 1 })
  expect(result.retained).toEqual(result.session)
  expect(result.sky).toEqual(result.saved)
  expect(result.checkpoint).toEqual(result.work)
})

test(storageCases.failures, async ({ page }) => {
  const result = await page.evaluate(async () => {
    const { db, ok, gem, open } = window.storageTest
    const denied = await open(
      new Proxy(indexedDB, {
        get() {
          throw new DOMException('Disabled', 'SecurityError')
        },
      }),
    )
    const saved = ok(await db.create('Keep', gem))
    const put = IDBObjectStore.prototype.put
    IDBObjectStore.prototype.put = () => {
      throw new DOMException('Full', 'QuotaExceededError')
    }
    try {
      const quota = await db.rename(saved.id, saved.revision, 'Lost')
      return { denied, saved, quota, current: ok(await db.read(saved.id)) }
    } finally {
      IDBObjectStore.prototype.put = put
    }
  })
  expect(result).toMatchObject({ denied: unavailable, quota: { ok: false, reason: 'quota' } })
  expect(result.current).toEqual(result.saved)
})

test(storageCases.corrupt, async ({ page }) => {
  const result = await page.evaluate(async () => {
    const { db, ok, gem, snapshot, raw } = window.storageTest
    const good = ok(await db.create('Valid', gem))
    const broken = ok(await db.create('Broken', gem))
    const future = ok(await db.create('Incompatible', gem))
    const checkpoint = ok(await db.writeCheckpoint(good.id, null, snapshot))
    const connection = await raw()
    const tx = connection.transaction(['scenarios', 'workspaces'], 'readwrite')
    tx.objectStore('scenarios').put({ ...broken, scenario: {} }, broken.id)
    const compatibility = { ...gem.compatibility, generator: 'future' }
    tx.objectStore('scenarios').put({ ...future, scenario: { ...gem, compatibility } }, future.id)
    tx.objectStore('workspaces').put({ ...checkpoint, version: 99 }, good.id)
    await new Promise<void>((resolve, reject) => {
      tx.oncomplete = () => resolve()
      tx.onabort = () => reject(tx.error)
    })
    connection.close()
    return {
      good,
      ...ok(await db.list()),
      recovered: ok(await db.read(good.id)),
      broken: await db.read(broken.id),
      future: await db.read(future.id),
      work: await db.readCheckpoint(good.id),
    }
  })
  expect(result.items.map((item) => item.id)).toEqual([result.good.id])
  expect(result.problems.map((item) => item.reason).sort()).toEqual(['incompatible', 'invalid'])
  expect(result.recovered).toEqual(result.good)
  expect(result).toMatchObject({ broken: invalid, future: incompatible, work: incompatible })
})

test(storageCases.upgrade, async ({ page }) => {
  const result = await page.evaluate(async () => {
    const { db, ok, gem, open, raw, request } = window.storageTest
    const saved = ok(await db.create('Keep', gem))
    // A second connection holds v1 open while the test requests v2.
    const held = await raw()
    const blocked = await open(
      new Proxy(indexedDB, {
        get: () => (name: string) => indexedDB.open(name, 2),
      }),
    )
    held.close()
    const current = await raw()
    const version = current.version
    current.close()
    const next = await raw(2)
    const retained = await request(
      next.transaction('scenarios').objectStore('scenarios').get(saved.id),
    )
    next.close()
    return { blocked, version, saved, retained, retired: await db.list(), newer: await open() }
  })
  expect(result).toMatchObject({
    blocked: { ok: false, reason: 'blocked' },
    version: 1,
    retired: unavailable,
    newer: incompatible,
  })
  expect(result.retained).toEqual(result.saved)
})
