import { makeUnavailable } from './fixtures/unavailableWork'
import { test, expect, type Page } from '../tools/release/browser'
import { nameSky, rows } from './fixtures/workspaceRows'

const button = (p: Page, name: string) => p.getByRole('button', { name, exact: true })
const dialog = (p: Page, name: string) => p.getByRole('dialog', { name, exact: true })
const seed = (p: Page) => p.getByLabel('Simulation seed', { exact: true })
async function click(p: Page, ...labels: string[]) {
  for (const label of labels) await button(p, label).click()
}
async function draft(p: Page) {
  const activity = button(p, 'Geminids activity')
  if ((await activity.getAttribute('aria-expanded')) === 'false') await activity.click()
  await seed(p).fill('-1')
  await seed(p).press('Enter')
  await expect(seed(p)).toHaveAttribute('aria-invalid', 'true')
}
test.use({ reducedMotion: 'reduce', viewport: { width: 1280, height: 800 } })
test.beforeEach(async ({ page: p }) => {
  await p.goto('/')
  await click(p, 'Pause', 'Rewind 10 seconds')
})

test('Reopen protects invalid text, restores focus on cancellation and permits a deliberate discard', async ({
  page: p,
}) => {
  await click(p, 'Explore', 'Save current sky')
  await nameSky(p, 'Original')
  await draft(p)
  await click(p, 'Explore', 'My scenarios', 'Reopen')
  await expect(dialog(p, 'Unsaved sky')).toBeVisible()
  await p.keyboard.press('Escape')
  await expect(button(p, 'Reopen')).toBeFocused()
  await click(p, 'Close library')
  await expect(seed(p)).toHaveValue('-1')
  await click(p, 'Explore', 'My scenarios', 'Reopen', 'Discard and continue')
  await expect(p.getByRole('dialog')).toHaveCount(0)
  if ((await button(p, 'Geminids activity').getAttribute('aria-expanded')) === 'false')
    await click(p, 'Geminids activity')
  await expect(seed(p)).toHaveValue('837294')
})

test('parking a draft is safe, replacing its observation is guarded, and leaving the guide restores it', async ({
  page: p,
}) => {
  await click(p, 'Explore', 'Save current sky')
  await nameSky(p, 'Winter')
  await draft(p)
  await click(p, 'Explore', 'Watch Perseids')
  await expect(p.getByRole('dialog')).toHaveCount(0)
  await click(p, 'Pause', 'Explore', 'My scenarios', 'Open')
  await expect(dialog(p, 'Unsaved sky')).toContainText('previous observation')
  await click(p, 'Cancel', 'Close library', 'Leave example')
  await expect(button(p, 'Explore')).toContainText('Geminids')
  await expect(seed(p)).toHaveValue('-1')
  await seed(p).press('Escape')
  await expect(seed(p)).toHaveValue('837294')
})

test('a failed save stays discoverable while navigating at high speed, with a keyboard route back', async ({
  page: p,
}) => {
  await click(p, 'Geminids activity')
  await p.getByLabel('Sky model', { exact: true }).selectOption('thermal')
  await expect
    .poll(async () => (await rows(p)).unnamed[0]?.snapshot.scenario.sky.model, { timeout: 15000 })
    .toBe('thermal')
  await click(p, 'Collapse Geminids panel')
  await p.getByLabel('Playback speed', { exact: true }).selectOption('10')
  await p.evaluate(() => {
    const write = IDBObjectStore.prototype.put
    IDBObjectStore.prototype.put = function (...args: Parameters<typeof write>) {
      if (!document.body.dataset.allowWrite) throw new DOMException('Full', 'QuotaExceededError')
      return write.apply(this, args)
    }
  })
  await click(p, 'Play')
  await p.keyboard.press('t')
  const retry = button(p, 'Retry autosave')
  await expect(retry).toBeVisible({ timeout: 15000 })
  await expect(p.getByRole('alert')).toContainText('Storage full')
  await click(p, 'Explore')
  const explore = dialog(p, 'Explore the sky')
  await expect(explore).toContainText('Storage full')
  await expect(explore.getByRole('button', { name: 'Save a copy' })).toHaveCount(0)
  await click(p, 'Close Explore')
  await p.evaluate(() => (document.body.dataset.allowWrite = 'yes'))
  await retry.press('Enter')
  await expect(retry).toHaveCount(0)
  await expect(button(p, 'Explore')).toBeFocused()
  await click(p, 'Explore')
  await expect(explore).toContainText('Autosaved')
})

test('a denied storage connection offers a real retry and returns keyboard focus inside Explore', async ({
  page: p,
}) => {
  await p.evaluate(() => {
    const open = IDBFactory.prototype.open
    IDBFactory.prototype.open = function (...args: Parameters<typeof open>) {
      if (!document.body.dataset.allowStorage) throw new DOMException('Disabled', 'SecurityError')
      return open.apply(this, args)
    }
  })
  await p.keyboard.press('g')
  await expect(button(p, 'Retry storage')).toBeVisible({ timeout: 15000 })
  await click(p, 'Explore')
  const explore = dialog(p, 'Explore the sky')
  await expect(explore).toContainText('Browser storage is unavailable')
  await expect(explore.getByRole('button', { name: 'Save current sky' })).toHaveCount(0)
  await p.evaluate(() => (document.body.dataset.allowStorage = 'yes'))
  await explore.getByRole('button', { name: 'Retry storage' }).press('Enter')
  await expect(explore).toContainText('Autosaved')
  await expect(button(p, 'My scenarios')).toBeFocused()
  await expect(button(p, 'Save current sky')).toBeEnabled()
})

test('Save and continue waits for a complete copy of a private draft even when storage fails', async ({
  page: p,
}) => {
  await click(p, 'Explore', 'Save current sky')
  await nameSky(p, 'Original')
  const saved = (await rows(p)).skies[0]!
  await draft(p)
  await click(p, 'Explore', 'My scenarios', 'Reopen', 'Save and continue')
  const name = p.getByRole('textbox', { name: 'Name', exact: true })
  await name.fill('Protected draft')
  await p.evaluate((id) => {
    const put = IDBObjectStore.prototype.put
    IDBObjectStore.prototype.put = function (...args: Parameters<typeof put>) {
      if (this.name === 'workspaces' && args[1] !== id) {
        IDBObjectStore.prototype.put = put
        throw new DOMException('Quota', 'QuotaExceededError')
      }
      return put.apply(this, args)
    }
  }, saved.id)
  await name.press('Enter')
  await expect(dialog(p, 'Save a copy').getByRole('alert')).toContainText('storage is full')
  await expect(name).toHaveValue('Protected draft')
  expect((await rows(p)).skies).toEqual([saved])
  await expect(seed(p)).toHaveValue('-1')
  await click(p, 'Retry')
  await expect(p.getByRole('dialog')).toHaveCount(0)
  const data = await rows(p)
  const copy = data.skies.find((row) => row.name === 'Protected draft')
  expect(copy?.id).toBeTruthy()
  expect(
    data.named.find((row) => row.owner === copy?.id)?.snapshot.observation.drafts,
  ).toContainEqual({ editor: 'activity', field: 'seed', text: '-1' })
  expect(data.skies).toContainEqual(saved)
})

test('Keep work inside an inspector returns to its unsubmitted name and trial', async ({
  page: p,
}) => {
  await p.keyboard.press('g')
  await expect.poll(async () => (await rows(p)).unnamed.length, { timeout: 15000 }).toBe(1)
  await makeUnavailable(p)
  await p.reload()
  await click(p, 'Pause', 'Explore', 'Inspect a Geminid', 'Edit experiment')
  const mass = p.getByRole('spinbutton', { name: 'Mass', exact: true })
  await mass.fill('316')
  await mass.press('Enter')
  await expect(button(p, 'Review work')).toBeVisible({ timeout: 15000 })
  await click(p, 'Save underlying sky')
  const name = p.getByRole('textbox', { name: 'Name', exact: true })
  await name.fill('Working copy')
  await dialog(p, 'Save scenario').getByRole('button', { name: 'Review work', exact: true }).click()
  await expect(button(p, 'Keep work')).toBeFocused()
  await p.keyboard.press('Escape')
  await expect(name).toHaveValue('Working copy')
  await name.press('Enter')
  await expect(p.getByRole('dialog')).toHaveCount(0)
  await expect(mass).toHaveValue('316')
  const data = await rows(p)
  expect(data.named[0]?.snapshot.investigation?.flight.trial?.massMg).toBe(316)
  expect(data.unnamed[0]?.version).toBe(999)
})

test('leaving a guided Flight protects an invalid number only until correction', async ({
  page: p,
}) => {
  await click(p, 'Explore', 'Inspect a Geminid', 'Edit experiment')
  const mass = p.getByRole('spinbutton', { name: 'Mass', exact: true })
  const original = await mass.inputValue()
  await mass.fill('-1')
  await mass.press('Enter')
  await click(p, 'Other exits', 'Leave example')
  await expect(dialog(p, 'Unsaved sky')).toBeVisible()
  await click(p, 'Cancel')
  await expect(mass).toHaveValue('-1')
  await mass.press('Escape')
  await expect(mass).toHaveValue(original)
  await click(p, 'Other exits', 'Leave example')
  await expect(p.getByLabel('Simulation UTC')).toBeVisible()
  await expect(p.getByRole('dialog')).toHaveCount(0)
})
