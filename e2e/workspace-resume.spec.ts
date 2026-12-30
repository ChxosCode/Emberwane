import { openObservationSettings } from './setupRoutes'
import { showFlightGraph } from './tools'
import { expect, test, type Page } from '../tools/release/browser'
import { nameSky, openSky, rows } from './fixtures/workspaceRows'
import { libraryDatabaseName } from '../src/persistence/databaseName'

const button = (p: Page, name: string) => p.getByRole('button', { name, exact: true })
const dialog = (p: Page, name: string) => p.getByRole('dialog', { name, exact: true })
const until = { timeout: 15000 }
async function click(p: Page, ...labels: string[]) {
  for (const label of labels) await button(p, label).click()
}
async function start(p: Page) {
  await p.goto('/')
  await click(p, 'Pause', 'Rewind 10 seconds')
}
async function reload(p: Page) {
  await p.reload()
  await click(p, 'Pause', 'Rewind 10 seconds')
}
async function saved(p: Page, name = 'Winter') {
  await click(p, 'Explore', 'Save current sky')
  await nameSky(p, name)
}
async function setupFlight(p: Page) {
  await start(p)
  await click(p, 'Explore', 'Inspect a Geminid')
  await expect(p.getByRole('dialog')).toHaveCount(0, until)
  await click(p, 'Edit experiment')
  await changeMass(p, '316')
  await click(p, 'Save underlying sky')
  await nameSky(p, 'Fireball')
}
async function changeMass(p: Page, value: string) {
  const mass = p.getByRole('spinbutton', { name: 'Mass', exact: true })
  await mass.fill(value)
  await mass.press('Enter')
  await expect(button(p, 'Loop experiment')).toBeEnabled(until)
}
test.use({ viewport: { width: 1280, height: 800 }, reducedMotion: 'reduce' })

test('resume an unnamed draft from Explore with no named skies and keep it private until settings opens', async ({
  page: p,
}) => {
  await start(p)
  await openObservationSettings(p)
  const latitude = p.getByLabel('Latitude (°)', { exact: true })
  await latitude.fill('-91')
  await latitude.press('Enter')
  await expect
    .poll(
      async () =>
        (await rows(p)).unnamed[0]?.snapshot.observation.drafts.find(
          (d) => d.field === 'latitudeDeg',
        )?.text,
      until,
    )
    .toBe('-91')
  await reload(p)
  const previous = (await rows(p)).unnamed[0]!
  await click(p, 'Explore')
  const resume = button(p, 'Resume work · Observation · Unnamed sky')
  await expect(resume).toBeVisible()
  await expect(dialog(p, 'Explore the sky')).not.toContainText('-91')
  await click(p, 'My scenarios')
  await expect(button(p, 'Resume Observation · Unnamed sky')).toBeEnabled()
  await expect(p.getByText('No saved scenarios yet')).toHaveCount(0)
  await click(p, 'Back to Explore')
  await resume.click()
  await expect(p.getByRole('dialog')).toHaveCount(0, until)
  await expect(button(p, 'Play')).toBeVisible()
  await expect(p.getByRole('region', { name: 'Observation' })).toBeVisible()
  expect((await rows(p)).unnamed).toEqual([previous])
  await openObservationSettings(p)
  await expect(latitude).toHaveValue('-91')
  await expect(latitude).toHaveAttribute('aria-invalid', 'true')
  await latitude.press('Escape')
  await click(p, 'Close observation settings')
  await expect
    .poll(async () => (await rows(p)).unnamed[0]?.snapshot.observation.drafts, until)
    .toEqual([])
  expect((await rows(p)).unnamed[0]?.workspaceId).toBe(previous.workspaceId)
})

test('Open uses the latest sky, Resume restores its separate Flight, and editing continues the reviewed revision', async ({
  page: p,
}) => {
  test.slow()
  await setupFlight(p)
  await reload(p)
  const base = await rows(p)
  const saved = base.named[0]!
  await openSky(p, 'Fireball')
  await expect(button(p, 'Play')).toBeVisible()
  await expect(p.getByLabel('Flight time', { exact: true })).toHaveCount(0)
  expect((await rows(p)).named).toEqual([saved])
  await click(p, 'Explore', 'My scenarios', 'Resume Flight · Fireball')
  await expect(p.getByRole('dialog')).toHaveCount(0, until)
  await expect(p.getByLabel('Flight time', { exact: true })).toHaveAttribute(
    'aria-valuetext',
    '08:01:27.711 UTC',
  )
  await expect(button(p, 'Play')).toBeVisible()
  await expect(p.getByRole('spinbutton', { name: 'Mass', exact: true })).toHaveValue('316')
  expect((await rows(p)).named).toEqual([saved])
  await changeMass(p, '710')
  await expect
    .poll(async () => (await rows(p)).named[0]?.snapshot.investigation?.flight.trial?.massMg, until)
    .toBe(710)
  const changed = await rows(p)
  expect(changed.named[0]?.workspaceId).toBe(saved.workspaceId)
  expect(changed.named[0]?.revision).not.toBe(saved.revision)
  expect(changed.unnamed).toEqual([])
  expect(changed.skies).toEqual(base.skies)
})

for (const study of ['Train', 'Recovery'] as const) {
  test(
    'the ' + study + ' study reopens on a phone with independent return positions',
    async ({ page: p }) => {
      test.slow()
      await start(p)
      await click(p, 'Explore', 'Inspect a Geminid')
      await expect(p.getByRole('dialog')).toHaveCount(0, until)
      await showFlightGraph(p)
      await p.getByLabel('Graph quantity', { exact: true }).selectOption('mass')
      await click(p, 'Tools', 'After flight')
      if (study === 'Train') await click(p, 'Simulate persistent train', 'Still', '+10s')
      else await click(p, 'Study recovery', 'Observer B', 'Adaptation', '+1s')
      const cursor = p.getByRole('slider', {
        name: study === 'Train' ? 'Time after flight' : 'Recovery time',
        exact: true,
      })
      const before = await cursor.getAttribute('aria-valuetext')
      // Opening a study can persist the default position before the later
      // seek. Reload only once the requested position has reached IndexedDB.
      await expect
        .poll(async () => {
          const saved = (await rows(p)).unnamed[0]?.snapshot
          if (!saved || (saved.kind !== 'train' && saved.kind !== 'recovery')) return null
          return [saved.kind, saved.investigation[saved.kind]?.endOffsetMs]
        }, until)
        .toEqual([study.toLowerCase(), study === 'Train' ? 10000 : 1000])
      await p.setViewportSize(
        study === 'Train' ? { width: 390, height: 844 } : { width: 568, height: 320 },
      )
      await reload(p)
      await click(p, 'Explore', 'My scenarios')
      const resume = button(p, 'Resume ' + study + ' · Unnamed sky')
      await expect(resume).toBeEnabled()
      await resume.click()
      await expect(p.getByRole('dialog')).toHaveCount(0, until)
      await expect(cursor).toHaveAttribute('aria-valuetext', before!)
      await expect(button(p, 'Play ' + study.toLowerCase())).toBeVisible()
      await click(p, 'Back to flight')
      await expect(p.getByLabel('Flight time', { exact: true })).toHaveAttribute(
        'aria-valuetext',
        // One second into Recovery is still inside this crossing’s Flight
        // interval. The ten-second Train returns to its parked cursor.
        study === 'Train' ? '08:01:27.711 UTC' : '08:01:28.969 UTC',
      )
      await click(p, 'Back to observation')
      await expect(button(p, 'Play')).toBeVisible()
    },
  )
}

test('discard cancels safely, keeps the saved and live skies, and waits for a new edit before saving again', async ({
  page: p,
}) => {
  await start(p)
  await saved(p)
  await p.keyboard.press('t')
  const current = () => rows(p).then((data) => data.named[0])
  await expect.poll(current, until).toBeTruthy()
  const prior = (await current())!
  await click(p, 'Explore', 'My scenarios')
  await expect(button(p, 'Resume Observation · Winter')).toHaveCount(0)
  await click(p, 'More actions for Winter', 'Discard work')
  await expect(button(p, 'Cancel')).toBeFocused()
  await p.keyboard.press('Escape')
  await expect(button(p, 'More actions for Winter')).toBeFocused()
  expect((await current())?.revision).toBe(prior.revision)
  await click(p, 'More actions for Winter', 'Discard work', 'Discard work')
  await expect(button(p, 'Reopen')).toBeEnabled()
  await expect(p.getByText('Unfinished work discarded.')).toBeVisible()
  await click(p, 'Close library')
  await p.keyboard.press('ArrowRight')
  await p.evaluate(() => window.dispatchEvent(new PageTransitionEvent('pagehide')))
  await p.evaluate(() => window.dispatchEvent(new PageTransitionEvent('pageshow')))
  const after = await rows(p)
  expect(after.named).toEqual([])
  expect(after.skies[0]?.name).toBe('Winter')
  await click(p, 'Explore')
  await expect(button(p, 'Save changes')).toBeVisible()
  await click(p, 'Close Explore')
  await p.keyboard.press('g')
  await expect.poll(current, until).toBeTruthy()
  expect((await current())?.workspaceId).not.toBe(prior.workspaceId)
})

test('a diverged working sky retains its original opening and needs a separate update decision', async ({
  page: p,
}) => {
  await start(p)
  await saved(p)
  await p.keyboard.press('t')
  await expect.poll(async () => (await rows(p)).named.length, until).toBe(1)
  await reload(p)
  const before = await rows(p)
  await click(p, 'Explore', 'My scenarios')
  await expect(p.getByText(/Different sky configuration · Geminids/)).toBeVisible()
  await click(p, 'Resume Observation · Winter')
  await expect(p.getByRole('dialog')).toHaveCount(0, until)
  await click(p, 'Explore')
  await expect(dialog(p, 'Explore the sky')).toContainText('Unsaved changes')
  await expect(dialog(p, 'Explore the sky')).toContainText('Autosaved')
  await click(p, 'Save changes')
  await expect(p.getByText(/uses a different sky configuration/i)).toBeVisible()
  expect((await rows(p)).skies).toEqual(before.skies)
  await click(p, 'Save a copy')
  await nameSky(p, 'Another winter')
  const after = await rows(p)
  expect(after.skies.find((row) => row.name === 'Winter')).toEqual(before.skies[0])
  expect(
    after.skies.find((row) => row.name === 'Another winter')?.scenario.presentation.paths,
  ).toBe(true)
  expect(after.named).toHaveLength(2)
})

test('cancel a delayed inspector import without claiming or moving the study', async ({
  page: p,
}) => {
  test.slow()
  await setupFlight(p)
  let release!: () => void
  const held = new Promise<void>((resolve) => {
    release = resolve
  })
  await p.route('**/FlightInspector.vue*', async (route) => {
    await held
    await route.continue()
  })
  await reload(p)
  const previous = await rows(p)
  const request = p.waitForRequest('**/FlightInspector.vue*')
  try {
    await click(p, 'Explore', 'My scenarios', 'Resume Flight · Fireball')
    await request
    await button(p, 'Cancel').click({ timeout: 5000 })
    await expect(button(p, 'Resume Flight · Fireball')).toBeFocused()
  } finally {
    release()
  }
  await click(p, 'Close library')
  await expect(button(p, 'Play')).toBeVisible()
  expect(await rows(p)).toEqual(previous)
})

test('an unsupported checkpoint stays protected beside an independently usable named sky', async ({
  page: p,
}) => {
  await start(p)
  await saved(p)
  await p.keyboard.press('t')
  await expect.poll(async () => (await rows(p)).named.length, until).toBe(1)
  await reload(p)
  await p.evaluate(async (name) => {
    const db = await new Promise<IDBDatabase>((resolve) => {
      const r = indexedDB.open(name)
      r.onsuccess = () => resolve(r.result)
    })
    const tx = db.transaction('workspaces', 'readwrite')
    const cursor = tx.objectStore('workspaces').openCursor()
    cursor.onsuccess = () => cursor.result!.update({ ...cursor.result!.value, version: 999 })
    await new Promise<void>((resolve) => {
      tx.oncomplete = () => resolve()
    })
    db.close()
  }, libraryDatabaseName)
  await click(p, 'Explore', 'My scenarios')
  const winter = p.getByRole('group', { name: 'Winter', exact: true })
  await expect(winter).toContainText('Autosave unavailable')
  await expect(winter.getByRole('button', { name: 'Review work' })).toBeEnabled()
  await expect(button(p, 'Resume Observation · Winter')).toHaveCount(0)
  await click(p, 'Open')
  await expect(p.getByRole('dialog')).toHaveCount(0, until)
  expect((await rows(p)).named[0]?.version).toBe(999)
})

test('a quota failure can be retried without moving or reloading the sky', async ({ page: p }) => {
  await start(p)
  await p.evaluate(() => {
    const put = IDBObjectStore.prototype.put
    IDBObjectStore.prototype.put = function () {
      IDBObjectStore.prototype.put = put
      throw new DOMException('Full', 'QuotaExceededError')
    }
  })
  await p.keyboard.press('t')
  await expect(button(p, 'Retry autosave')).toBeVisible(until)
  const time = await p.getByLabel('Simulation UTC').getAttribute('datetime')
  await click(p, 'Retry autosave')
  await expect.poll(async () => (await rows(p)).unnamed.length, until).toBe(1)
  await expect(p.getByLabel('Simulation UTC')).toHaveAttribute('datetime', time!)
  await expect(button(p, 'Retry autosave')).toHaveCount(0)
  await click(p, 'Explore')
  await expect(dialog(p, 'Explore the sky')).toContainText('Autosaved')
})

test('a late change while Flight loads rejects the stale selection and keeps the visitor in the prior sky', async ({
  page: p,
  context,
}) => {
  test.slow()
  await setupFlight(p)
  await reload(p)
  const second = await context.newPage()
  let release!: () => void
  const blocked = new Promise<void>((resolve) => {
    release = resolve
  })
  await p.route('**/FlightInspector.vue*', async (route) => {
    await blocked
    await route.continue()
  })
  const state = await rows(p)
  try {
    await second.goto('/')
    await click(second, 'Pause', 'Explore', 'My scenarios', 'Resume Flight · Fireball')
    await expect(second.getByRole('dialog')).toHaveCount(0, until)
    const requested = p.waitForRequest('**/FlightInspector.vue*', until)
    // The competing tab entered through Explore. The standalone rail must
    // refresh the same list on a stale claim, without opening a conflict.
    await click(p, 'Explore', 'Go to Library', 'Resume Flight · Fireball')
    await requested
    await changeMass(second, '710')
    await expect
      .poll(
        async () => (await rows(second)).named[0]?.snapshot.investigation?.flight.trial?.massMg,
        until,
      )
      .toBe(710)
    release()
    await expect(p.getByRole('alert')).toContainText('This work changed', until)
    await click(p, 'Retry')
    await expect(button(p, 'Resume Flight · Fireball')).toBeEnabled()
    await click(p, 'Close library')
    await expect(button(p, 'Play')).toBeVisible()
    expect((await rows(p)).skies).toEqual(state.skies)
    expect((await rows(p)).named[0]?.snapshot.investigation?.flight.trial?.massMg).toBe(710)
  } finally {
    release()
    await second.close()
  }
})

test('a resumed Flight can save its current trial separately after another tab deletes its sky', async ({
  page: p,
  context,
}) => {
  test.slow()
  await setupFlight(p)
  await reload(p)
  await click(p, 'Explore', 'Resume work · Flight · Fireball')
  await expect(p.getByRole('dialog')).toHaveCount(0, until)
  const other = await context.newPage()
  try {
    await start(other)
    await click(other, 'Explore', 'My scenarios', 'More actions for Fireball', 'Delete', 'Delete')
    await expect.poll(async () => (await rows(other)).skies.length, until).toBe(0)
    await changeMass(p, '710')
    await expect(button(p, 'Save a copy')).toBeEnabled(until)
    await click(p, 'Save a copy')
    await nameSky(p, 'Recovered flight')
    const work = await rows(p)
    expect(work.skies.map((row) => row.name)).toEqual(['Recovered flight'])
    expect(work.unnamed).toHaveLength(0)
    expect(work.named[0]?.snapshot.investigation?.flight.trial?.massMg).toBe(710)
  } finally {
    await other.close()
  }
})

test('even an unnamed example must protect conflicting edits before resuming', async ({
  page: p,
}) => {
  await start(p)
  await p.keyboard.press('t')
  await expect.poll(async () => (await rows(p)).unnamed.length, until).toBe(1)
  await reload(p)
  await click(p, 'Explore', 'Watch Perseids', 'Pause')
  await p.keyboard.press('g')
  await expect(button(p, 'Review work')).toBeVisible(until)
  await click(p, 'Explore', 'Resolve conflict', 'Resume previous work')
  const warning = dialog(p, 'Resume this workspace?')
  await expect(warning).toBeVisible()
  await warning.getByRole('button', { name: 'Cancel' }).click()
  await expect(dialog(p, 'Explore the sky')).toBeVisible()
  await click(p, 'Close Explore')
  await expect(button(p, 'Explore')).toContainText('Perseids')
  expect((await rows(p)).unnamed[0]?.snapshot.scenario.sky.shower.id).toBe('GEM')
})
