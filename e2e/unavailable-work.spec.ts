import { readFile } from 'node:fs/promises'
import { libraryDatabaseName } from '../src/persistence/databaseName'
import { reviewSavedSky } from '../src/scenarios/file'
import { expect, test, type Page } from '../tools/release/browser'
import { guideScenario } from './fixtures/guideScenario'
import { makeUnavailable } from './fixtures/unavailableWork'
import { nameSky, rows, shareButton } from './fixtures/workspaceRows'

const button = (p: Page, name: string) => p.getByRole('button', { name, exact: true })
const dialog = (p: Page, name: string) => p.getByRole('dialog', { name, exact: true })
const row = (p: Page, name = 'Unnamed sky') => p.getByRole('group', { name, exact: true })
const review = (p: Page, name?: string) =>
  row(p, name).getByRole('button', { name: 'Review work', exact: true })
const pending = { timeout: 15_000 }

async function click(p: Page, ...labels: string[]) {
  for (const label of labels) await button(p, label).click()
}
async function start(p: Page) {
  await p.goto('/')
  await click(p, 'Pause', 'Rewind 10 seconds')
}
async function damaged(p: Page) {
  await p.keyboard.press('t')
  await expect.poll(async () => (await rows(p)).unnamed.length, pending).toBe(1)
  await makeUnavailable(p, null, 'damaged')
  await start(p)
  return rows(p)
}
async function confirmation(p: Page) {
  await click(p, 'Explore', 'My scenarios')
  await review(p).click()
  await expect(dialog(p, 'Unavailable autosave')).toBeVisible()
  await click(p, 'Discard unavailable autosave')
  await expect(dialog(p, 'Discard unavailable autosave?')).toBeVisible()
  await expect(button(p, 'Keep work')).toBeFocused()
}
async function importSummer(p: Page) {
  const file = reviewSavedSky('Summer', guideScenario('watchPerseids'))
  await click(p, 'Explore', 'My scenarios')
  await expect(button(p, 'Open scenario file')).toBeEnabled()
  await p.locator('input[type=file]').setInputFiles({
    name: 'Summer.emberwane.json',
    mimeType: 'application/json',
    buffer: Buffer.from(JSON.stringify(file)),
  })
  await click(p, 'Open sky')
  await expect(p.getByRole('dialog')).toHaveCount(0, pending)
  await expect(button(p, 'Explore')).toContainText('Perseids')
  return file.scenario
}

test.use({ viewport: { width: 1280, height: 800 }, reducedMotion: 'reduce' })
test.beforeEach(async ({ page }) => start(page))

test('a 1 ms crossing mismatch becomes reviewable only on the full Resume check', async ({
  page: p,
}) => {
  await click(p, 'Explore', 'Inspect a Geminid', 'Edit experiment')
  const mass = p.getByRole('spinbutton', { name: 'Mass', exact: true })
  await mass.fill('316')
  await mass.press('Enter')
  await expect(button(p, 'Loop experiment')).toBeEnabled(pending)
  await click(p, 'Save underlying sky')
  await nameSky(p, 'Winter')
  const saved = (await rows(p)).skies[0]!
  await makeUnavailable(p, saved.id, 'crossing')
  await start(p)
  const changed = await rows(p)
  const utc = await p.getByLabel('Simulation UTC').getAttribute('datetime')
  await click(p, 'Explore', 'My scenarios', 'Resume Flight · Winter')
  const issue = dialog(p, 'Unavailable autosave')
  await expect(issue).toContainText('Winter')
  await expect(issue).not.toContainText('workspace.investigation')
  await expect(button(p, 'Keep work')).toBeFocused()
  await click(p, 'Keep work')
  await expect(review(p, 'Winter')).toBeEnabled()
  await expect(button(p, 'Resume Flight · Winter')).toHaveCount(0)
  expect(await rows(p)).toEqual(changed)
  await click(p, 'Close library')
  await expect(p.getByLabel('Simulation UTC')).toHaveAttribute('datetime', utc!)
  await expect(button(p, 'Play')).toBeVisible()
  await click(p, 'Explore', 'My scenarios')
  await review(p, 'Winter').click()
  await click(p, 'Discard unavailable autosave', 'Discard autosave')
  await expect(p.getByText('Unavailable autosave discarded.')).toBeVisible()
  expect(await rows(p)).toEqual({ skies: [saved], named: [], unnamed: [] })
})

test('an otherwise identical damaged slot changed by another tab needs a fresh review', async ({
  page: p,
  context,
}) => {
  const before = await damaged(p)
  await confirmation(p)
  const other = await context.newPage()
  try {
    await start(other)
    await makeUnavailable(other, null, 'damaged')
    const updated = await rows(other)
    expect(updated.unnamed[0]?.revision).toBe(before.unnamed[0]?.revision)
    expect(updated.unnamed).not.toEqual(before.unnamed)
    await click(p, 'Discard autosave')
    await expect(p.getByRole('alert')).toContainText('This work changed')
    await expect(p.getByRole('dialog')).not.toContainText(/unpublished|privateMarker/)
    expect(await rows(p)).toEqual(updated)
    await click(p, 'Review again')
    await expect(dialog(p, 'Unavailable autosave')).toBeVisible()
    await expect(button(p, 'Keep work')).toBeFocused()
    await click(p, 'Keep work')
    expect(await rows(p)).toEqual(updated)
  } finally {
    await other.close()
  }
})

test('stale discard cannot remove a new, healthy autosave created in another tab', async ({
  page: p,
  context,
}) => {
  const before = await damaged(p)
  await confirmation(p)
  const other = await context.newPage()
  try {
    await start(other)
    await confirmation(other)
    await click(other, 'Discard autosave')
    await expect(other.getByText('Unavailable autosave discarded.')).toBeVisible()
    await click(other, 'Close library')
    await other.keyboard.press('g')
    await expect.poll(async () => (await rows(other)).unnamed.length, pending).toBe(1)
    const fresh = await rows(other)
    expect(fresh.unnamed[0]?.workspaceId).not.toBe(before.unnamed[0]?.workspaceId)
    await click(p, 'Discard autosave')
    await expect(p.getByRole('alert')).toContainText('This work changed')
    expect(await rows(p)).toEqual(fresh)
    await start(p)
    await click(p, 'Explore', 'My scenarios')
    await expect(button(p, 'Resume Observation · Unnamed sky')).toBeEnabled()
    await expect(review(p)).toHaveCount(0)
    expect(await rows(p)).toEqual(fresh)
  } finally {
    await other.close()
  }
})

test('keep an unavailable unnamed record and save an imported variation separately', async ({
  page: p,
}) => {
  const original = await damaged(p)
  const scenario = await importSummer(p)
  expect(await rows(p)).toEqual(original)
  await p.keyboard.press('t')
  await expect(button(p, 'Review work')).toBeEnabled(pending)
  await click(p, 'Review work')
  const issue = dialog(p, 'Unavailable autosave')
  await expect(issue).not.toContainText(/unpublished|privateMarker/)
  await issue.getByRole('button', { name: 'Save a copy', exact: true }).click()
  await nameSky(p, 'Summer variation')
  const after = await rows(p)
  expect(after.unnamed).toEqual(original.unnamed)
  expect(after.skies).toHaveLength(1)
  expect(after.skies[0]?.scenario).toEqual({
    ...scenario,
    presentation: { ...scenario.presentation, paths: !scenario.presentation.paths },
  })
  expect(after.named).toHaveLength(1)
  expect(after.named[0]?.owner).toBe(after.skies[0]?.id)
})

test('a newer database offers file viewing and no destructive action', async ({ page: p }) => {
  await p.evaluate(async (name) => {
    const request = indexedDB.open(name, 999)
    request.onupgradeneeded = () =>
      request.result.createObjectStore('newer').put('protected', 'work')
    await new Promise<void>((resolve, reject) => {
      request.onerror = () => reject(request.error)
      request.onsuccess = () => {
        request.result.close()
        resolve()
      }
    })
  }, libraryDatabaseName)
  await click(p, 'Explore', 'My scenarios')
  const library = dialog(p, 'My scenarios')
  await expect(library).toContainText('This library requires a newer version of Emberwane.')
  await expect(
    library.getByRole('button', { name: /Retry|Save a copy|Review work|Discard/ }),
  ).toHaveCount(0)
  await click(p, 'Close library')
  await importSummer(p)
  await p.keyboard.press('t')
  await expect(p.getByRole('alert')).toContainText(/newer version/, pending)
  await expect(
    p.getByRole('button', { name: /Retry|Save a copy|Review work|Discard/ }),
  ).toHaveCount(0)
  const stored = await p.evaluate(async (name) => {
    const request = indexedDB.open(name)
    return new Promise((resolve, reject) => {
      request.onerror = () => reject(request.error)
      request.onsuccess = () => {
        const db = request.result
        const read = db.transaction('newer').objectStore('newer').get('work')
        read.onsuccess = () => resolve(read.result)
        read.onerror = () => reject(read.error)
        db.close()
      }
    })
  }, libraryDatabaseName)
  expect(stored).toBe('protected')
})

test.describe('compact library', () => {
  test.use({ hasTouch: true, viewport: { width: 390, height: 844 } })
  test('a named sky with unavailable work can still be exported and reviewed across rotation', async ({
    page: p,
  }) => {
    await click(p, 'Explore', 'Save current sky')
    await nameSky(p, 'Winter')
    await p.keyboard.press('t')
    await expect.poll(async () => (await rows(p)).named.length, pending).toBe(1)
    const saved = (await rows(p)).skies[0]!
    await makeUnavailable(p, saved.id)
    await start(p)
    const initial = await rows(p)
    await click(p, 'Explore', 'My scenarios')
    await expect(review(p, 'Winter')).toBeEnabled()
    const more = button(p, 'More actions for Winter')
    await more.tap()
    await expect(
      row(p, 'Winter').getByRole('button', { name: 'Delete', exact: true, disabled: false }),
    ).toHaveCount(0)
    await shareButton(p, 'Winter').tap()
    const download = p.waitForEvent('download')
    await button(p, 'Download file').tap()
    const path = await (await download).path()
    expect(JSON.parse(await readFile(path, 'utf8'))).toEqual(
      reviewSavedSky('Winter', saved.scenario),
    )
    await review(p, 'Winter').tap()
    await button(p, 'Discard unavailable autosave').tap()
    await p.setViewportSize({ width: 568, height: 320 })
    await p.keyboard.press('Escape')
    await expect(dialog(p, 'Unavailable autosave')).toBeVisible()
    await expect(button(p, 'Keep work')).toBeFocused()
    await p.keyboard.press('Escape')
    await expect(review(p, 'Winter')).toBeFocused()
    await expect(review(p, 'Winter')).toBeInViewport()
    expect(await rows(p)).toEqual(initial)
  })
})
