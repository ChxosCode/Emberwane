import { expect, test, type Page } from '../tools/release/browser'
import type { Checkpoint, LocalScenario } from '../src/persistence'

const button = (page: Page, name: string) => page.getByRole('button', { name, exact: true })
const polling = { timeout: 10_000 }
const database = 'emberwane-library'

async function click(page: Page, ...names: string[]) {
  for (const name of names) await button(page, name).click()
}
async function nameSky(page: Page, name: string) {
  const field = page.getByRole('textbox', { name: 'Name', exact: true })
  await field.fill(name)
  await field.press('Enter')
  await expect(page.getByRole('dialog')).toHaveCount(0)
}
async function openSky(page: Page, name: string) {
  await click(page, 'Explore', 'My scenarios')
  await page
    .getByRole('group', { name, exact: true })
    .getByRole('button', { name: 'Open', exact: true })
    .click()
  await expect(page.getByRole('dialog')).toHaveCount(0, { timeout: 15_000 })
}

// Observe the persisted rows directly without creating a database in an idle
// visit. Read all three stores together to detect partial promotions and copies.
async function rows(page: Page) {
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
  }, database)
}

// The runner performs only readonly queries. Observe the application's writes
// through transaction completion, including the conflict in a competing tab.
async function measure(page: Page) {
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
  }, database)
}

test.use({ viewport: { width: 1280, height: 800 }, reducedMotion: 'reduce' })

test('watching skies stays idle, rapid edits coalesce, pause and pagehide save the owned sky', async ({
  page,
}) => {
  await measure(page)
  const epoch = new Date('2026-01-01T00:00:00Z')
  await page.clock.install({ time: epoch })
  await page.clock.pauseAt(new Date(+epoch + 1000))
  await page.goto('/')
  await expect(button(page, 'Pause')).toBeVisible()
  await page.clock.fastForward(10_000)
  await page.keyboard.press('ArrowLeft')
  await click(page, 'Explore', 'Watch Perseids')
  await page.clock.fastForward(10_000)
  await click(page, 'Leave example')
  await page.clock.fastForward(10_000)
  expect(await page.evaluate(() => indexedDB.databases())).toEqual([])

  for (let i = 0; i < 3; i++) {
    await page.keyboard.press('t')
    await page.clock.fastForward(100)
  }
  await page.clock.fastForward(1000)
  await expect
    .poll(async () => (await rows(page)).unnamed[0]?.snapshot.scenario.presentation.paths, polling)
    .toBe(true)
  const first = (await rows(page)).unnamed[0]!
  expect(first.snapshot.kind).toBe('observation')
  const root = page.locator('html')
  await expect(root).toHaveAttribute('data-checkpoint-commits', '1')
  await page.clock.fastForward(60_000)
  await page.clock.fastForward(2000)
  expect((await rows(page)).unnamed).toEqual([first])
  await expect(root).toHaveAttribute('data-checkpoint-commits', '1')
  test.info().annotations.push({
    type: 'checkpoint-idle',
    description:
      '30 s passive viewing including a guide opened no database. Three edits in 300 ms produced one commit, followed by zero writes during 62 s of playback (controlled clock).',
  })

  await click(page, 'Pause')
  await page.clock.fastForward(1200)
  await expect
    .poll(async () => (await rows(page)).unnamed[0]?.snapshot.observation.utcMs, polling)
    .toBeGreaterThan(first.snapshot.observation.utcMs + 59_000)
  await page.keyboard.press('g')
  // No clock advance after this input. A pending debounce alone cannot pass.
  await page.evaluate(() => window.dispatchEvent(new PageTransitionEvent('pagehide')))
  await expect
    .poll(
      async () => (await rows(page)).unnamed[0]?.snapshot.scenario.presentation.entries,
      polling,
    )
    .toBe(true)
  expect((await rows(page)).unnamed[0]?.workspaceId).toBe(first.workspaceId)
  await page.evaluate(() => window.dispatchEvent(new PageTransitionEvent('pageshow')))
})

test('a guided Flight edit is promoted on naming, then forked on copy without changing the original', async ({
  page,
}) => {
  test.slow()
  await measure(page)
  await page.goto('/')
  await click(page, 'Pause', 'Explore', 'Inspect a Geminid')
  await expect(page.getByRole('dialog')).toHaveCount(0, { timeout: 15_000 })
  await click(page, 'Edit experiment')
  const mass = page.getByRole('spinbutton', { name: 'Mass', exact: true })
  await expect(mass).toBeVisible()
  expect((await rows(page)).unnamed).toHaveLength(0)
  async function edit(value: string) {
    await mass.fill(value)
    await mass.press('Enter')
    await expect(button(page, 'Loop experiment')).toBeEnabled()
  }
  await edit('316')
  await expect
    .poll(
      async () => (await rows(page)).unnamed[0]?.snapshot.investigation?.flight.trial?.massMg,
      polling,
    )
    .toBe(316)
  const first = (await rows(page)).unnamed[0]!
  expect(first.snapshot.kind).toBe('flight')
  const bytes = Buffer.byteLength(JSON.stringify(first))
  const duration = await page.locator('html').getAttribute('data-checkpoint-duration')
  test.info().annotations.push({
    type: 'checkpoint-flight',
    description: `316 mg trial · ${bytes} UTF-8 JSON bytes · ${duration} ms from transaction start through complete (real clock, excludes debounce and capture).`,
  })

  await click(page, 'Save underlying sky')
  await nameSky(page, 'Original')
  const promoted = await rows(page)
  expect(promoted.unnamed).toHaveLength(0)
  expect(promoted.skies).toHaveLength(1)
  const original = promoted.skies[0]!
  expect(promoted.named).toMatchObject([
    {
      owner: original.id,
      workspaceId: first.workspaceId,
      snapshot: { kind: 'flight', investigation: { flight: { trial: { massMg: 316 } } } },
    },
  ])
  expect(original.scenario).not.toHaveProperty('investigation')

  await click(page, 'Save underlying sky', 'Save a copy')
  await nameSky(page, 'Variation')
  const copied = await rows(page)
  const variation = copied.skies.find((s) => s.name === 'Variation')!
  const fork = copied.named.find((c) => c.owner === variation.id)!
  expect(fork.workspaceId).not.toBe(first.workspaceId)
  expect(fork.snapshot.investigation?.flight.trial?.massMg).toBe(316)
  const inherited = copied.named.find((c) => c.owner === original.id)!
  expect(inherited.workspaceId).toBe(first.workspaceId)
  await edit('710')
  await expect
    .poll(
      async () =>
        (await rows(page)).named.find((c) => c.owner === variation.id)?.snapshot.investigation
          ?.flight.trial?.massMg,
      polling,
    )
    .toBe(710)
  const edited = await rows(page)
  expect(edited.named.find((c) => c.owner === original.id)).toEqual(inherited)
  expect(edited.skies).toEqual(copied.skies)
  await page.reload()
  await click(page, 'Pause')
  await openSky(page, 'Original')
  await expect(page.getByRole('slider', { name: 'Flight time' })).toHaveCount(0)
  await click(page, 'Forward 10 seconds')
  await page.evaluate(() => window.dispatchEvent(new PageTransitionEvent('pagehide')))
  expect((await rows(page)).named.find((c) => c.owner === original.id)).toEqual(inherited)
})

test('a second tab viewing the same named sky cannot replace the first private edit', async ({
  page,
  context,
}) => {
  await page.goto('/')
  await click(page, 'Pause', 'Explore', 'Save current sky')
  await nameSky(page, 'Shared sky')
  const other = await context.newPage()
  try {
    await measure(other)
    await other.goto('/')
    await click(other, 'Pause')
    await openSky(other, 'Shared sky')
    await page.keyboard.press('t')
    await expect
      .poll(async () => (await rows(page)).named[0]?.snapshot.scenario.presentation.paths, polling)
      .toBe(true)
    const saved = await rows(page)
    await other.keyboard.press('g')
    await expect(other.locator('html')).toHaveAttribute('data-checkpoint-aborted', 'true', polling)
    expect(await rows(page)).toEqual(saved)
    await click(other, 'Explore')
    await expect(button(other, 'Save changes')).toBeVisible()
    await expect(button(other, 'Save a copy')).toBeEnabled()
    expect(await other.pageErrors()).toEqual([])
  } finally {
    await other.close()
  }
})

test('an unfinished form and its applied custom observation share one private slot across a guided restart', async ({
  page,
}) => {
  await measure(page)
  await page.goto('/')
  await click(page, 'Pause', 'Explore', 'Watch Perseids', 'Pause', 'Observation settings')
  const dialog = page.getByRole('dialog', { name: 'Observation settings' })
  const latitude = dialog.getByLabel('Latitude (°)', { exact: true })
  await latitude.fill('-91')
  await latitude.press('Enter')
  await expect(latitude).toHaveAttribute('aria-invalid', 'true')
  await expect
    .poll(
      async () =>
        (await rows(page)).unnamed[0]?.snapshot.observation.drafts.find(
          (row) => row.field === 'latitudeDeg',
        )?.text,
      polling,
    )
    .toBe('-91')
  const former = (await rows(page)).unnamed[0]!
  expect(former.snapshot.scenario.sky.site.latitudeDeg).not.toBe(-91)
  await latitude.fill('40')
  await latitude.press('Enter')
  await dialog
    .getByRole('button', { name: /Start observation|Restart observation|Start custom observation/ })
    .click()
  await expect(page.getByRole('dialog')).toHaveCount(0)
  await expect
    .poll(
      async () => (await rows(page)).unnamed[0]?.snapshot.scenario.sky.site.latitudeDeg,
      polling,
    )
    .toBe(40)
  const committed = (await rows(page)).unnamed[0]!
  expect(committed.workspaceId).toBe(former.workspaceId)
  expect(committed.snapshot.observation.drafts).toEqual([])
  expect(committed.snapshot.scenario.sky.shower.id).toBe('PER')
  expect((await rows(page)).skies).toHaveLength(0)
  await expect(page.locator('html')).not.toHaveAttribute('data-checkpoint-aborted', 'true')
})

test('hiding flushes the open camera draft and closing the editor clears it on the paused sky', async ({
  page,
}) => {
  await page.goto('/')
  await click(page, 'Pause', 'Camera')
  const altitude = page
    .getByRole('dialog', { name: 'Camera' })
    .getByRole('spinbutton', { name: 'Altitude' })
  await altitude.fill('99')
  await altitude.press('Enter')
  await page.evaluate(() => {
    Object.defineProperty(document, 'hidden', { configurable: true, value: true })
    document.dispatchEvent(new Event('visibilitychange'))
  })
  const draft = async () => (await rows(page)).unnamed[0]?.snapshot.observation.drafts
  await expect.poll(draft, polling).toEqual([{ editor: 'camera', field: 'altitude', text: '99' }])
  await page.evaluate(() => {
    Reflect.deleteProperty(document, 'hidden')
    document.dispatchEvent(new Event('visibilitychange'))
  })
  await click(page, 'Close camera')
  await expect.poll(draft, polling).toEqual([])
  expect((await rows(page)).unnamed[0]?.snapshot.observation.view.altitude).toBe(45)
})

test('a valid Train edit and Recovery comparison carry their own positions through navigation', async ({
  page,
}) => {
  await page.goto('/')
  await click(page, 'Pause', 'Explore', 'Inspect a Geminid')
  await expect(page.getByRole('dialog')).toHaveCount(0, { timeout: 15000 })
  await page.getByLabel('Graph quantity', { exact: true }).selectOption('mass')
  await click(page, 'After flight', 'Simulate persistent train', 'Still', '+10s')
  const snapshot = async () => (await rows(page)).unnamed[0]?.snapshot
  await expect
    .poll(async () => (await snapshot())?.investigation?.train?.endOffsetMs, polling)
    .toBe(10000)
  const before = (await snapshot())!
  expect(before.kind).toBe('train')
  expect(before.investigation?.flight.metric).toBe('mass')
  await click(
    page,
    'Back to flight',
    'After flight',
    'Study recovery',
    'Observer B',
    'Adaptation',
    '+1s',
    'Stars',
  )
  const field = page.getByLabel('Catalog ID', { exact: true })
  await field.fill('1234567')
  await expect
    .poll(async () => (await snapshot())?.investigation?.drafts, polling)
    .toContainEqual({ editor: 'recovery', field: 'hip', text: '1234567' })
  const study = (await snapshot())!
  expect(study.kind).toBe('recovery')
  expect(study.observation).toEqual(before.observation)
  expect(study.investigation?.train).toEqual(before.investigation?.train)
  expect(study.investigation?.recovery).toMatchObject({ slot: 'B', endOffsetMs: 1000 })
  await click(page, 'Back to flight')
  await expect.poll(async () => (await snapshot())?.kind, polling).toBe('flight')
  expect((await snapshot())?.investigation?.recovery).toEqual(study.investigation?.recovery)
})

test('a denied checkpoint leaves the live sky editable and retries only on a later signal', async ({
  page,
}) => {
  await page.goto('/')
  await click(page, 'Pause')
  await page.evaluate(() => {
    let attempts = 0
    IDBFactory.prototype.open = new Proxy(IDBFactory.prototype.open, {
      apply(start, db, args) {
        document.documentElement.dataset.attempts = String(++attempts)
        if (attempts === 1) throw new DOMException('Storage denied', 'SecurityError')
        return Reflect.apply(start, db, args)
      },
    })
  })
  await page.keyboard.press('t')
  await expect(page.locator('html')).toHaveAttribute('data-attempts', '1')
  await expect(button(page, 'Play')).toBeEnabled()
  await page.keyboard.press('g')
  await expect
    .poll(async () => (await rows(page)).unnamed[0]?.snapshot.scenario.presentation, polling)
    .toMatchObject({ paths: true, entries: true })
  await expect(button(page, 'Play')).toBeEnabled()
  expect(await page.pageErrors()).toEqual([])
})

test('record warm capture cost independently of storage and the edit delay', async ({ page }) => {
  await page.goto('/e2e/fixtures/scenario.html')
  await click(page, 'Pause', 'Explore', 'Inspect a Geminid')
  await expect(page.getByRole('dialog')).toHaveCount(0, { timeout: 15000 })
  await click(page, 'After flight', 'Study recovery', 'Observer B', 'Adaptation', '+1s')
  await expect(page.getByRole('region', { name: 'Recovery timeline' })).toHaveAttribute(
    'aria-busy',
    'false',
  )
  const measured = await page.evaluate(async () => {
    const warm = await window.scenarios.captureWorkspace()
    if (!warm.ok || warm.snapshot.kind !== 'recovery')
      throw Error('Expected a ready Recovery study.')
    const times: number[] = []
    for (let i = 0; i < 30; i++) {
      const start = performance.now()
      const result = await window.scenarios.captureWorkspace()
      times.push(performance.now() - start)
      if (
        !result.ok ||
        result.snapshot.kind !== 'recovery' ||
        result.snapshot.investigation.flight.utcMs !== warm.snapshot.investigation.flight.utcMs
      )
        throw Error('Capture displaced the paused study.')
    }
    times.sort((a, b) => a - b)
    return { median: times[14]!.toFixed(2), p95: times[28]!.toFixed(2) }
  })
  test.info().annotations.push({
    type: 'checkpoint-capture',
    description:
      '30 warm Recovery captures on the local fixture, excluding storage and debounce. Median ' +
      measured.median +
      ' ms, p95 ' +
      measured.p95 +
      ' ms.',
  })
  expect(await page.evaluate(() => indexedDB.databases())).toEqual([])
})
