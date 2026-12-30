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
  const { originals, checkpoints } = await page.evaluate(async () => {
    const { db, ok, gem, per, snapshot, sampleWorkspace } = window.storageTest
    const opening = { ...per.opening, time: { kind: 'relative', offsetMs: 7000.125 } as const }
    const saved = [
      ok(await db.create('Winter', gem)),
      ok(await db.create('Summer', { ...per, opening })),
      ok(await db.create('Train', gem)),
      ok(await db.create('Recovery', gem)),
    ]
    const work = [
      snapshot,
      sampleWorkspace(gem, 'flight'),
      sampleWorkspace(gem, 'train'),
      sampleWorkspace(gem, 'recovery'),
    ]
    const checkpoints = await Promise.all(
      saved.map(async (item, i) => ok(await db.acquireCheckpoint(item.id, work[i]!)).checkpoint),
    )
    db.close()
    return { originals: saved, checkpoints }
  })
  await page.reload()
  await page.waitForFunction(() => !!window.storageTest)
  const { restored, resumed } = await page.evaluate(
    async (ids) => {
      const { db, ok } = window.storageTest
      const restored = await Promise.all(ids.map(async (id) => ok(await db.read(id))))
      const resumed = await Promise.all(ids.map(async (id) => ok(await db.readCheckpoint(id))))
      return { restored, resumed }
    },
    originals.map((item) => item.id),
  )
  expect(restored).toEqual(originals)
  expect(resumed).toEqual(checkpoints)
  expect(resumed.map((item) => item.version)).toEqual([2, 2, 2, 2])
  // A saved Perseid opening can own a study that still uses a Geminid.
  expect(resumed[1]!.snapshot.scenario.sky.shower.id).toBe('GEM')
  expect(restored[0]!.scenario).toMatchObject({
    sky: { shower: { id: 'GEM' } },
    opening: { time: { kind: 'absolute' } },
  })
  expect(restored[1]!.scenario).toMatchObject({
    sky: { shower: { id: 'PER' } },
    opening: { time: { kind: 'relative', offsetMs: 7000.125 } },
  })
})

test(storageCases.legacy, async ({ page }) => {
  const result = await page.evaluate(async () => {
    const { db, ok, gem, snapshot, rawWorkspace } = window.storageTest
    const { id } = ok(await db.create('First release', gem))
    const { utcMs, view, rate } = snapshot.observation
    const legacy = {
      owner: id,
      version: 1,
      revision: 'v1-token',
      modifiedAt: 123,
      snapshot: { scenario: gem, utcMs, view, rate },
    }
    await rawWorkspace(id, legacy)
    const first = ok(await db.readCheckpoint(id))
    db.releaseCheckpoint(ok(await db.resumeCheckpoint(id, first.revision)).session)
    const summary = ok(await db.listWorkspaces()).items[0]!
    const resumed = ok(await db.resumeWork(summary))
    const rejected = await db.writeCheckpoint({ ...resumed.session, revision: 'wrong' }, snapshot)
    const before = await rawWorkspace(id)
    const updated = ok(await db.writeCheckpoint(resumed.session, resumed.checkpoint.snapshot))
    return {
      legacy,
      first,
      summary,
      snapshot,
      rejected,
      before,
      updated,
      after: await rawWorkspace(id),
    }
  })
  expect(result.first).toMatchObject({
    version: 1,
    revision: 'v1-token',
    snapshot: result.snapshot,
  })
  expect(result.rejected).toMatchObject(conflict)
  expect(result.summary).toMatchObject({
    kind: 'observation',
    workspaceId: 'legacy-v1-token',
    diverged: false,
  })
  expect(result.before).toEqual(result.legacy)
  expect(result.after).toEqual(result.updated.checkpoint)
  expect(result.updated.checkpoint).toMatchObject({ version: 2, snapshot: result.snapshot })
  expect(result.updated.checkpoint.revision).not.toBe('v1-token')
})

test(storageCases.discover, async ({ page }) => {
  const result = await page.evaluate(async () => {
    const { db, ok, gem, per, snapshot, sampleWorkspace, rawWorkspace } = window.storageTest
    const unnamed = ok(await db.acquireCheckpoint(null, snapshot))
    const first = ok(await db.listWorkspaces())
    const promoted = ok(await db.promote('Winter', gem, unnamed.session))
    const saved = ok(await db.create('Winter', per))
    const broken = ok(await db.create('Broken', gem))
    const damaged = ok(await db.acquireCheckpoint(broken.id, snapshot))
    await rawWorkspace(broken.id, { ...damaged.checkpoint, version: 99 })
    const secret = 'private-field-text'
    const study = sampleWorkspace(gem, 'recovery')
    const now = Date.now
    Date.now = () => promoted.checkpoint.modifiedAt + 1000
    try {
      const active = ok(
        await db.acquireCheckpoint(saved.id, {
          ...study,
          observation: {
            ...study.observation,
            drafts: [{ editor: 'activity', field: 'seed', text: secret }],
          },
        }),
      )
      const listing = ok(await db.listWorkspaces())
      const newest = listing.items[0]!
      const resume = ok(await db.resumeWork(newest))
      const authority = await db.writeCheckpoint(
        { owner: newest.owner, workspaceId: newest.workspaceId, revision: newest.revision },
        snapshot,
      )
      const retained = await rawWorkspace(saved.id)
      db.releaseCheckpoint(resume.session)
      const released = await db.writeCheckpoint(resume.session, snapshot)
      return { first, listing, authority, released, active, saved, retained, resume, secret }
    } finally {
      Date.now = now
    }
  })
  expect(result.first.items).toMatchObject([
    { owner: null, name: null, scenarioRevision: null, kind: 'observation' },
  ])
  expect(result.listing.problems).toMatchObject([incompatible])
  expect(result.listing.items).toMatchObject([
    {
      name: 'Winter',
      owner: result.saved.id,
      scenarioRevision: result.saved.revision,
      kind: 'recovery',
      showerId: 'GEM',
      diverged: true,
    },
    {
      name: 'Winter',
      workspaceId: result.first.items[0]!.workspaceId,
      kind: 'observation',
      diverged: false,
    },
  ])
  expect(JSON.stringify(result.listing)).not.toContain(result.secret)
  expect(result.authority).toMatchObject(conflict)
  expect(result.released).toMatchObject(conflict)
  expect(result.retained).toEqual(result.active.checkpoint)
  expect(result.resume.record).toEqual(result.saved)
  expect(result.resume.checkpoint).toEqual(result.active.checkpoint)
})

test(storageCases.reviewed, async ({ page }) => {
  const result = await page.evaluate(async () => {
    const { db, gem, ok, snapshot, sampleWorkspace, interrupt } = window.storageTest
    const selected = async () => ok(await db.listWorkspaces()).items[0]!
    const stale = async (review: Awaited<ReturnType<typeof selected>>) => [
      await db.resumeWork(review),
      await db.replaceWork(review, snapshot),
      await db.discardWork(review),
    ]
    const initial = ok(await db.createWithWorkspace('Winter', gem, snapshot))
    const summary = await selected()
    const renamed = ok(await db.rename(initial.record.id, initial.record.revision, 'Updated'))
    const oldName = await stale(summary)
    const current = await selected()
    const wrongIdentity = await stale({ ...current, workspaceId: 'other' })
    const resumed = ok(await db.resumeWork(current))
    const updated = ok(await db.writeCheckpoint(resumed.session, sampleWorkspace(gem, 'flight')))
    const oldRevision = await stale(current)
    const refreshed = await selected()
    const replace = ok(await db.replaceWork(refreshed, sampleWorkspace(gem, 'train')))
    const previous = await stale(refreshed)
    const retired = await db.writeCheckpoint(updated.session, snapshot)
    db.releaseCheckpoint(replace.session)
    const latest = await selected()
    const abort = await interrupt('delete', () => db.discardWork(latest))
    const preserved = ok(await db.readCheckpoint(renamed.id))
    ok(await db.discardWork(latest))
    const noWork = await db.readCheckpoint(renamed.id)
    const saved = ok(await db.read(renamed.id))
    ok(await db.remove(renamed.id, renamed.revision, null))
    const deleted = await stale(latest)
    const free = ok(await db.acquireCheckpoint(null, snapshot))
    db.releaseCheckpoint(free.session)
    const unnamed = await selected()
    const work = ok(await db.resumeWork(unnamed))
    ok(await db.discardWork(unnamed))
    return {
      oldName,
      wrongIdentity,
      oldRevision,
      previous,
      retired,
      abort,
      preserved,
      replace,
      noWork,
      saved,
      renamed,
      deleted,
      work,
      remaining: ok(await db.listWorkspaces()),
      late: await db.writeCheckpoint(work.session, snapshot),
    }
  })
  for (const attempts of [
    result.oldName,
    result.wrongIdentity,
    result.oldRevision,
    result.previous,
  ])
    expect(attempts).toMatchObject([conflict, conflict, conflict])
  expect(result.retired).toMatchObject(conflict)
  expect(result.deleted).toMatchObject([missing, missing, missing])
  expect(result.abort).toMatchObject(interrupted)
  expect(result.preserved).toEqual(result.replace.checkpoint)
  expect(result.noWork).toMatchObject(missing)
  expect(result.saved).toEqual(result.renamed)
  expect(result.work.record).toBeNull()
  expect(result.remaining).toEqual({ items: [], problems: [] })
  expect(result.late).toMatchObject(missing)
})

test(storageCases.existing, async ({ page }) => {
  const result = await page.evaluate(async () => {
    const { ok, open, raw, cleanup, request } = window.storageTest
    const original = await raw()
    const name = original.name
    original.close()
    const existing = ok(await open(undefined, true))
    existing.close()
    await cleanup()
    const absent = await open(undefined, true)
    if (absent.ok) {
      absent.value.close()
      throw Error('Discovery created a library')
    }
    // An ordinary open of a missing name must still trigger creation.
    const next = indexedDB.open(name)
    let created = false
    next.onupgradeneeded = () => (created = true)
    const probe = await request(next)
    probe.close()
    return { absent, created }
  })
  expect(result.absent).toMatchObject(missing)
  expect(result.created).toBe(true)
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
    const work = ok(await db.acquireCheckpoint(before.id, snapshot)).checkpoint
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
    openingRate: result.opening.rate,
    openingPlaying: result.opening.autoplay,
    placeName: 'Chicago',
    zone: 'America/Chicago',
    showerId: 'GEM',
    landscapeId: result.updated.scenario.sky.landscapeId,
  })
})

test(storageCases.copy, async ({ page }) => {
  const result = await page.evaluate(async () => {
    const { db, ok, gem, snapshot } = window.storageTest
    const first = ok(await db.create('First', gem))
    const work = ok(await db.acquireCheckpoint(first.id, snapshot)).checkpoint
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

test(storageCases.variation, async ({ page }) => {
  const result = await page.evaluate(async () => {
    const { db, ok, gem, per, sampleWorkspace, interrupt, raw, request } = window.storageTest
    const sky = ok(await db.create('Original', gem))
    const original = ok(await db.acquireCheckpoint(sky.id, sampleWorkspace(gem, 'flight')))
    const latest = sampleWorkspace(gem, 'recovery')
    const save = () => db.copyWithWorkspace('Variation', per, original.session, latest)
    const abort = await interrupt('add', save)
    const afterAbort = ok(await db.list()).items
    const connection = await raw()
    const privateRecords = await request(
      connection.transaction('workspaces').objectStore('workspaces').count(),
    )
    connection.close()
    const variation = ok(await save())
    const queued = await db.writeCheckpoint(original.session, latest)
    const resumed = ok(await db.resumeCheckpoint(sky.id, original.checkpoint.revision))
    const pending = db.writeCheckpoint(resumed.session, latest)
    db.releaseCheckpoint(resumed.session)
    const released = await pending
    const copied = ok(await db.readCheckpoint(variation.record.id))
    const wrongOwner = await db.writeCheckpoint(
      { ...variation.session, owner: sky.id, revision: original.session.revision },
      latest,
    )
    ok(await db.clearCheckpoint(variation.session))
    return {
      abort,
      afterAbort,
      privateRecords,
      original,
      latest,
      variation,
      copied,
      wrongOwner,
      queued,
      released,
      source: ok(await db.readCheckpoint(sky.id)),
      cleared: await db.readCheckpoint(variation.record.id),
    }
  })
  expect(result.abort).toMatchObject(interrupted)
  expect(result.afterAbort).toHaveLength(1)
  expect(result.privateRecords).toBe(1)
  expect(result.variation.record.scenario.sky.shower.id).toBe('PER')
  expect(result.copied).toEqual(result.variation.checkpoint)
  expect(result.copied.snapshot).toEqual(result.latest)
  expect(result.copied.workspaceId).not.toBe(result.original.checkpoint.workspaceId)
  expect(result.wrongOwner).toMatchObject(conflict)
  expect(result.queued).toMatchObject(conflict)
  expect(result.released).toMatchObject(conflict)
  expect(result.cleared).toMatchObject(missing)
  expect(result.source).toEqual(result.original.checkpoint)
})

test(storageCases.promote, async ({ page }) => {
  const result = await page.evaluate(async () => {
    const { db, ok, per, gem, snapshot, sampleWorkspace } = window.storageTest
    const { session } = ok(await db.acquireCheckpoint(null, snapshot))
    const stale = await db.promote('Old', gem, { ...session, revision: 'expired' })
    const latest = sampleWorkspace(gem, 'train')
    const { record: saved, session: named } = ok(await db.promote('Summer', per, session, latest))
    const { id } = saved
    const updated = ok(
      await db.update(id, saved.revision, { ...gem, sky: { ...gem.sky, seed: 77 } }),
    )
    const work = ok(await db.readCheckpoint(id))
    ok(await db.clearCheckpoint(named))
    const sessionAfterSave = await db.readCheckpoint(null)
    const next = ok(await db.acquireCheckpoint(null, snapshot))
    ok(await db.clearCheckpoint(next.session))
    return {
      stale,
      saved,
      updated,
      session,
      latest,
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
  expect(result.work).toMatchObject({
    owner: result.saved.id,
    workspaceId: result.session.workspaceId,
    snapshot: result.latest,
  })
  expect(result.work.revision).not.toBe(result.session.revision)
  expect(result.sessionAfterSave).toMatchObject(missing)
  expect(result.sessionAfterClear).toMatchObject(missing)
  expect(result.cleared).toMatchObject(missing)
})

test(storageCases.ownership, async ({ page, context }) => {
  const second = await context.newPage()
  try {
    await second.goto(page.url())
    await second.waitForFunction(() => !!window.storageTest)
    const first = await page.evaluate(async () => {
      const { db, ok, snapshot } = window.storageTest
      return ok(await db.acquireCheckpoint(null, snapshot)).checkpoint
    })
    const competing = await second.evaluate(async () => {
      const { db, ok, snapshot, gem } = window.storageTest
      const acquire = await db.acquireCheckpoint(null, snapshot)
      const other = ok(await db.createWithWorkspace('Second tab', gem, snapshot))
      // A matching definition and even a refreshed token are insufficient.
      const { workspaceId, revision } = ok(await db.readCheckpoint(null))
      const unowned = await db.writeCheckpoint({ owner: null, workspaceId, revision }, snapshot)
      const impostor = { ...other.session, owner: null, revision }
      return {
        acquire,
        unowned,
        write: await db.writeCheckpoint(impostor, snapshot),
        copy: await db.copyWithWorkspace('Not mine', gem, impostor),
        promote: await db.promote('Wrong study', gem, impostor),
        clear: await db.clearCheckpoint(impostor),
        count: ok(await db.list()).items.length,
      }
    })
    expect(competing).toMatchObject({
      acquire: conflict,
      unowned: conflict,
      write: conflict,
      copy: conflict,
      promote: conflict,
      clear: conflict,
      count: 1,
    })
    const retained = await page.evaluate(async () => {
      const { db, ok } = window.storageTest
      return ok(await db.readCheckpoint(null))
    })
    expect(retained).toEqual(first)
  } finally {
    await second.close()
  }
})

test(storageCases.stale, async ({ page, context }) => {
  const second = await context.newPage()
  try {
    await second.goto(page.url())
    await second.waitForFunction(() => !!window.storageTest)
    const original = await page.evaluate(async () => {
      const { db, ok, gem, snapshot } = window.storageTest
      const sky = ok(await db.create('Winter', gem))
      const work = ok(await db.acquireCheckpoint(sky.id, snapshot))
      return { ...sky, checkpointRevision: work.checkpoint.revision }
    })
    const tabs = [page, second]
    await Promise.all(
      tabs.map((tab) =>
        tab.evaluate(async ({ id, checkpointRevision }) => {
          const { db, ok } = window.storageTest
          window.storageTest.session = ok(await db.resumeCheckpoint(id, checkpointRevision)).session
        }, original),
      ),
    )
    const writes = await Promise.all(
      tabs.map((tab, i) =>
        tab.evaluate(
          async ({ id, revision, i }) => {
            const { db, snapshot } = window.storageTest
            const sky = await db.rename(id, revision, 'Tab ' + i)
            const updated = await db.writeCheckpoint(window.storageTest.session!, {
              ...snapshot,
              observation: { ...snapshot.observation, rate: i + 1 },
            })
            const work = updated.ok
              ? { ok: true as const, value: updated.value.checkpoint }
              : updated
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

test(storageCases.retired, async ({ page }) => {
  const result = await page.evaluate(async () => {
    const { db, ok, gem, snapshot } = window.storageTest
    const first = ok(await db.acquireCheckpoint(null, snapshot))
    const late = () => db.writeCheckpoint(first.session, snapshot)
    const next = ok(await db.replaceCheckpoint(null, first.checkpoint.revision, snapshot))
    const replaced = await late()
    const staleReplace = await db.replaceCheckpoint(null, first.checkpoint.revision, snapshot)
    ok(await db.clearCheckpoint(next.session))
    const discarded = await db.writeCheckpoint(next.session, snapshot)
    const fresh = ok(await db.acquireCheckpoint(null, snapshot))
    const previous = await late()
    const moved = ok(await db.promote('Moved', gem, fresh.session))
    const promoted = await db.writeCheckpoint(fresh.session, snapshot)
    db.close()
    const reopened = ok(await window.storageTest.open())
    const before = ok(await reopened.readCheckpoint(moved.record.id))
    const resumedWrite = ok(await reopened.writeCheckpoint(moved.session, snapshot))
    const session = await reopened.readCheckpoint(null)
    reopened.close()
    return {
      first,
      next,
      replaced,
      staleReplace,
      discarded,
      previous,
      promoted,
      moved,
      current: before,
      resumedWrite,
      session,
    }
  })
  expect(result.next.checkpoint.workspaceId).not.toBe(result.first.checkpoint.workspaceId)
  expect(result).toMatchObject({
    replaced: conflict,
    staleReplace: conflict,
    discarded: missing,
    previous: conflict,
    promoted: missing,
    session: missing,
  })
  expect(result.current).toEqual(result.moved.checkpoint)
  expect(result.resumedWrite.session.workspaceId).toBe(result.moved.session.workspaceId)
  expect(result.resumedWrite.session.revision).not.toBe(result.moved.session.revision)
})

test(storageCases.remove, async ({ page }) => {
  const result = await page.evaluate(async () => {
    const { db, ok, gem, snapshot, raw, request } = window.storageTest
    const { id, revision } = ok(await db.create('One', gem))
    const old = ok(await db.acquireCheckpoint(id, snapshot))
    const latest = ok(
      await db.writeCheckpoint(old.session, {
        ...snapshot,
        observation: { ...snapshot.observation, rate: 5 },
      }),
    )
    const stale = await db.remove(id, revision, old.checkpoint.revision)
    ok(await db.remove(id, revision, latest.checkpoint.revision))
    const late = await db.writeCheckpoint(latest.session, snapshot)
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
    const { session, checkpoint: initial } = ok(await db.acquireCheckpoint(null, snapshot))
    const promote = await interrupt('delete', () => db.promote('Failed', gem, session))
    const retained = ok(await db.readCheckpoint(null))
    const { record: saved } = ok(await db.promote('Kept', gem, session))
    const work = ok(await db.readCheckpoint(saved.id))
    const remove = await interrupt('delete', () =>
      db.remove(saved.id, saved.revision, work.revision),
    )
    return {
      promote,
      initial,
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
  expect(result.retained).toEqual(result.initial)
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
    const { checkpoint } = ok(await db.acquireCheckpoint(good.id, snapshot))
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

test(storageCases.study, async ({ page }) => {
  const result = await page.evaluate(async () => {
    const { db, ok, gem, sampleWorkspace, rawWorkspace } = window.storageTest
    const sky = ok(await db.create('Winter', gem))
    const train = sampleWorkspace(gem, 'train')
    const { checkpoint, session } = ok(await db.acquireCheckpoint(sky.id, train))
    const summary = ok(await db.listWorkspaces()).items[0]!
    const future = structuredClone(checkpoint)
    if (!future.snapshot.investigation?.train) throw Error('Missing train inputs')
    Object.assign(future.snapshot.investigation.train, { version: 999 })
    await rawWorkspace(sky.id, future)
    return {
      sky,
      future,
      study: await db.readCheckpoint(sky.id),
      discovery: ok(await db.listWorkspaces()),
      resumeWork: await db.resumeWork(summary),
      discardWork: await db.discardWork(summary),
      replaceWork: await db.replaceWork(summary, train),
      resume: await db.resumeCheckpoint(sky.id, checkpoint.revision),
      write: await db.writeCheckpoint(session, train),
      clear: await db.clearCheckpoint(session),
      remove: await db.remove(sky.id, sky.revision, checkpoint.revision),
      retained: await rawWorkspace(sky.id),
      stored: ok(await db.read(sky.id)),
    }
  })
  expect(result).toMatchObject({
    study: incompatible,
    discovery: { items: [], problems: [incompatible] },
    resumeWork: incompatible,
    discardWork: incompatible,
    replaceWork: incompatible,
    resume: incompatible,
    write: incompatible,
    clear: incompatible,
    remove: incompatible,
  })
  expect(result.retained).toEqual(result.future)
  expect(result.stored).toEqual(result.sky)
})

test(storageCases.recover, async ({ page }) => {
  const result = await page.evaluate(async () => {
    const { db, ok, gem, per, snapshot, sampleWorkspace, rawWorkspace, open } = window.storageTest
    const keep = ok(await db.createWithWorkspace('Winter', per, snapshot))
    const { record, checkpoint } = ok(
      await db.createWithWorkspace('Winter', gem, sampleWorkspace(gem, 'flight')),
    )
    const { id } = record
    const valid = await db.reviewUnavailable(id)
    const broken = structuredClone(checkpoint)
    if (!broken.snapshot.investigation) throw Error('Expected a flight')
    const { entry } = broken.snapshot.investigation.flight
    Object.assign(entry, { utcMs: entry.utcMs + 1 })
    await rawWorkspace(id, broken)
    const summary = ok(await db.listWorkspaces()).items.find((c) => c.owner === id)!
    const resume = await db.resumeWork(summary)
    const ordinary = await db.discardWork(summary)
    const review = ok(await db.reviewUnavailable(id))
    const other = ok(await open())
    const foreign = await other.discardUnavailable(review)
    other.close()
    const clone = await db.discardUnavailable({ ...review })
    const retained = await rawWorkspace(id)
    ok(await db.discardUnavailable(review))
    return {
      review,
      record,
      valid,
      broken,
      retained,
      resume,
      ordinary,
      foreign,
      clone,
      saved: ok(await db.read(id)),
      empty: await db.readCheckpoint(id),
      alreadyRemoved: await db.discardUnavailable(review),
      kept: keep.checkpoint,
      untouched: ok(await db.readCheckpoint(keep.record.id)),
    }
  })
  expect(result).toMatchObject({
    valid: conflict,
    resume: invalid,
    ordinary: invalid,
    foreign: conflict,
    clone: conflict,
    empty: missing,
    alreadyRemoved: conflict,
  })
  expect(result.review).toEqual({
    owner: result.record.id,
    name: 'Winter',
    reason: 'invalid',
    modifiedAt: result.broken.modifiedAt,
  })
  expect(result.retained).toEqual(result.broken)
  expect(result.saved).toEqual(result.record)
  expect(result.untouched).toEqual(result.kept)
})

test(storageCases.recoverUnnamed, async ({ page }) => {
  const result = await page.evaluate(async () => {
    const { db, ok, gem, snapshot, raw, interrupt } = window.storageTest
    const { record } = ok(await db.createWithWorkspace('Named', gem, snapshot))
    const { session } = ok(await db.acquireCheckpoint(null, snapshot))
    const corrupted = { owner: null, version: 1, snapshot: { draft: 'private' } }
    const connection = await raw()
    const tx = connection.transaction('session', 'readwrite')
    tx.objectStore('session').put(corrupted, 'current')
    await new Promise<void>((resolve, reject) => {
      tx.oncomplete = () => resolve()
      tx.onabort = () => reject(tx.error)
    })
    connection.close()
    const listed = ok(await db.listWorkspaces())
    const review = ok(await db.reviewUnavailable(null))
    const abort = await interrupt('delete', () => db.discardUnavailable(review))
    const retry = await db.discardUnavailable(review)
    const protectedSlot = await db.acquireCheckpoint(null, snapshot)
    const fresh = ok(await db.reviewUnavailable(null))
    ok(await db.discardUnavailable(fresh))
    const empty = await db.reviewUnavailable(null)
    const late = await db.writeCheckpoint(session, snapshot)
    const anew = ok(await db.acquireCheckpoint(null, snapshot))
    return {
      listed,
      review,
      abort,
      retry,
      protectedSlot,
      empty,
      late,
      record,
      anew: anew.checkpoint,
      remaining: ok(await db.listWorkspaces()),
      saved: ok(await db.read(record.id)),
    }
  })
  expect(result.listed.problems).toMatchObject([{ ...invalid, owner: null, reviewable: true }])
  expect(JSON.stringify(result.listed)).not.toContain('private')
  expect(result.review).toEqual({ owner: null, name: null, reason: 'invalid', modifiedAt: null })
  expect(result).toMatchObject({
    abort: interrupted,
    retry: conflict,
    protectedSlot: invalid,
    empty: missing,
    late: missing,
  })
  expect(result.anew.owner).toBeNull()
  expect(result.remaining.problems).toEqual([])
  expect(result.remaining.items).toHaveLength(2)
  expect(result.saved).toEqual(result.record)
})

test(storageCases.changedReview, async ({ page, context }) => {
  const other = await context.newPage()
  try {
    await other.goto(page.url())
    await other.waitForFunction(() => !!window.storageTest)
    const { record, checkpoint } = await page.evaluate(async () => {
      const { db, ok, gem, snapshot, rawWorkspace } = window.storageTest
      const { record, checkpoint } = ok(await db.createWithWorkspace('Winter', gem, snapshot))
      await rawWorkspace(record.id, { ...checkpoint, version: 999 })
      return { record, checkpoint }
    })
    const review = () =>
      page.evaluateHandle(async (id) => {
        const { db, ok } = window.storageTest
        return ok(await db.reviewUnavailable(id))
      }, record.id)
    const discard = async (handle: Awaited<ReturnType<typeof review>>) => {
      const refused = await page.evaluate(
        (ticket) => window.storageTest.db.discardUnavailable(ticket),
        handle,
      )
      await handle.dispose()
      expect(refused).toMatchObject(conflict)
    }
    const ticket = await review()
    const updated = await other.evaluate(
      async ({ record, checkpoint }) => {
        const { rawWorkspace } = window.storageTest
        const changed = {
          ...checkpoint,
          version: 999,
          snapshot: { ...checkpoint.snapshot, privateDraft: 'changed' },
        }
        await rawWorkspace(record.id, changed)
        return changed
      },
      { record, checkpoint },
    )
    await discard(ticket)
    expect(await page.evaluate((id) => window.storageTest.rawWorkspace(id), record.id)).toEqual(
      updated,
    )
    const renamed = await review()
    await other.evaluate(async ({ id, revision }) => {
      const { db, ok } = window.storageTest
      ok(await db.rename(id, revision, 'Renamed'))
    }, record)
    await discard(renamed)
    const repaired = await review()
    await other.evaluate(
      async ({ record, checkpoint }) => {
        await window.storageTest.rawWorkspace(record.id, checkpoint)
      },
      { record, checkpoint },
    )
    await discard(repaired)
    expect(await page.evaluate((id) => window.storageTest.rawWorkspace(id), record.id)).toEqual(
      checkpoint,
    )
  } finally {
    await other.close()
  }
})

test(storageCases.unsafeReview, async ({ page }) => {
  const result = await page.evaluate(async () => {
    const { db, ok, gem, snapshot, raw } = window.storageTest
    const records = await Promise.all(
      ['Missing', 'Damaged', 'Wrong owner', 'Future'].map(async (name) =>
        ok(await db.createWithWorkspace(name, gem, snapshot)),
      ),
    )
    const [removed, damaged, wrong, future] = records
    const connection = await raw()
    const tx = connection.transaction(['scenarios', 'workspaces'], 'readwrite')
    const skies = tx.objectStore('scenarios')
    skies.delete(removed!.record.id)
    const compatibility = { ...gem.compatibility, generator: 'private' }
    skies.put({ ...damaged!.record, scenario: { ...gem, compatibility } }, damaged!.record.id)
    tx.objectStore('workspaces').put({ ...wrong!.checkpoint, owner: 'private' }, wrong!.record.id)
    tx.objectStore('workspaces').put({ ...future!.checkpoint, version: 999 }, future!.record.id)
    await new Promise<void>((resolve, reject) => {
      tx.oncomplete = () => resolve()
      tx.onabort = () => reject(tx.error)
    })
    connection.close()
    const blocked = await Promise.all(
      records.slice(0, 3).map(({ record }) => db.reviewUnavailable(record.id)),
    )
    const listing = ok(await db.listWorkspaces())
    const skyProblem = ok(await db.list()).problems
    const ticket = ok(await db.reviewUnavailable(future!.record.id))
    ok(await db.discardUnavailable(ticket))
    return {
      listing,
      skyProblem,
      blocked,
      ticket,
      retained: ok(await db.listWorkspaces()).problems,
    }
  })
  expect(result.blocked).toMatchObject([invalid, invalid, invalid])
  expect(result.listing.problems.filter((p) => p.reviewable)).toMatchObject([
    { ...incompatible, owner: result.ticket.owner },
  ])
  expect(result.retained).toEqual(result.listing.problems.filter((p) => !p.reviewable))
  expect(result.retained).toHaveLength(3)
  expect(JSON.stringify(result)).not.toContain('private')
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
