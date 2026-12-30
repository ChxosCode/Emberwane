import { openObservationSettings, setupTab, chooseShower, selectedShower } from './setupRoutes'
import { expect, test, type Page } from '../tools/release/browser'

function field(page: Page, name: string) {
  return page.getByRole('spinbutton', { name, exact: true })
}
async function click(page: Page, ...names: string[]) {
  for (const name of names) await page.getByRole('button', { name, exact: true }).click()
}
async function capture(page: Page) {
  const result = await page.evaluate(() => window.scenarios.captureWorkspace())
  if (!result.ok) throw Error(result.message)
  return result.snapshot
}

async function reload(page: Page) {
  const snapshot = await capture(page)
  await page.reload()
  await click(page, 'Pause', 'Rewind 10 seconds')
  const result = await page.evaluate((input) => window.scenarios.restoreWorkspace(input), snapshot)
  expect(result).toMatchObject({ ok: true })
  await expect(page.getByRole('dialog')).toHaveCount(0)
  return snapshot
}

test.use({ viewport: { width: 1280, height: 800 }, reducedMotion: 'reduce' })
test.beforeEach(async ({ page }) => {
  await page.goto('/e2e/fixtures/scenario.html')
  await click(page, 'Pause', 'Rewind 10 seconds')
})
test.afterEach(async ({ page }) => {
  expect(await page.pageErrors()).toEqual([])
  await expect(page.locator('vite-error-overlay')).toHaveCount(0)
})

test('settings wait for the next visit and restore both shower choices and raw overrides', async ({
  page,
}) => {
  await page.getByRole('button', { name: /14 Dec 2026/ }).click()
  await openObservationSettings(page)
  const dialog = page.getByRole('dialog', { name: 'Observation settings' })
  const model = dialog.getByLabel('Sky model')
  const shower = selectedShower(page)
  const mass = dialog.getByLabel('Min. mass', { exact: true })
  const latitude = dialog.getByLabel('Latitude (°)', { exact: true })
  const seed = dialog.getByLabel('Simulation seed', { exact: true })
  const observer = dialog.getByLabel('Observer seed', { exact: true })
  const advanced = dialog.getByText('Advanced shower settings', { exact: true })
  const conditions = dialog.getByText('Sky conditions', { exact: true })
  await setupTab(page, 'Meteors')
  await model.selectOption('thermal')
  await chooseShower(page, 'PER')
  await latitude.fill('43')
  await latitude.press('Enter')
  await latitude.fill('-91')
  await setupTab(page, 'Meteors')
  await advanced.click()
  await mass.selectOption('0.05')
  await seed.fill('47')
  await seed.press('Enter')
  await seed.fill('-1')
  await setupTab(page, 'Sky & display')
  await conditions.click()
  await observer.fill('')
  const original = await reload(page)
  const parked = await capture(page)
  expect(parked.observation.drafts).toEqual(original.observation.drafts)
  expect(parked.scenario).toEqual(original.scenario)
  // A temporary visit may neither claim the form nor discard its pending rows.
  await click(page, 'Explore', 'Watch Perseids')
  await expect(page.getByRole('button', { name: 'Leave example', exact: true })).toBeVisible()
  // The exit is available during loading. Wait for the first presented sky
  // in each direction before asking for its private workspace.
  const presented = () =>
    page.evaluate(() => {
      const sky = window.scenarios.captureScenario()
      return sky.ok ? sky.scenario.sky.shower.id : sky.reason
    })
  await expect.poll(presented).toBe('PER')
  expect((await capture(page)).observation.drafts).toEqual([])
  await click(page, 'Leave example')
  await expect.poll(presented).toBe('GEM')
  const returned = await capture(page)
  expect(returned.observation.drafts).toEqual(original.observation.drafts)
  expect(returned.scenario).toEqual(original.scenario)

  // The staged form is still private. A malformed replacement cannot
  // consume it, even when the replacement carries an otherwise valid sky.
  const blocked = await page.evaluate((input) => window.scenarios.restoreWorkspace(input), {
    ...original,
    observation: {
      ...original.observation,
      drafts: [
        ...original.observation.drafts,
        { editor: 'setup', field: 'options.seed', text: '7' },
      ],
    },
  })
  expect(blocked).toMatchObject({ ok: false, reason: 'invalid' })
  expect((await capture(page)).observation.drafts).toEqual(original.observation.drafts)

  await openObservationSettings(page)
  await expect(shower).toHaveValue('PER')
  await expect(latitude).toHaveValue('-91')
  await expect(latitude).toHaveAttribute('aria-invalid', 'true')
  await expect(latitude).toHaveAccessibleDescription(/Last committed 43/)
  await latitude.press('Escape')
  await expect(latitude).toHaveValue('43')
  await setupTab(page, 'Meteors')
  await advanced.click()
  await expect(mass).toHaveValue('0.05')
  await expect(seed).toHaveValue('-1')
  await expect(seed).toHaveAttribute('aria-invalid', 'true')
  await seed.press('Escape')
  await expect(seed).toHaveValue('47')
  await setupTab(page, 'Sky & display')
  await conditions.click()
  await expect(observer).toHaveValue('')
  await expect(observer).toHaveAttribute('aria-invalid', 'true')
  await chooseShower(page, 'GEM')
  await expect(model).toHaveValue('thermal')
  expect((await capture(page)).scenario).toEqual(original.scenario)
  await click(page, 'Cancel observation settings')
  expect((await capture(page)).observation.drafts).toEqual([])
  await openObservationSettings(page)
  await expect(shower).toHaveValue('GEM')
  await expect(latitude).not.toHaveValue('43')
})

test('a compact camera draft is parked until opened and cleared by Escape', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 })
  await click(page, 'More', 'Camera')
  const altitude = field(page, 'Altitude')
  await altitude.fill('99')
  const original = await reload(page)
  expect((await capture(page)).observation.drafts).toEqual(original.observation.drafts)
  await click(page, 'More', 'Camera')
  await expect(altitude).toHaveValue('99')
  await expect(altitude).toHaveAttribute('aria-invalid', 'true')
  await altitude.press('Escape')
  await expect(altitude).toHaveValue('45')
  expect((await capture(page)).observation.drafts).toEqual([])
})

test('invalid Flight text reopens with correction controls and never supplies a trial', async ({
  page,
}) => {
  await click(page, 'Explore', 'Inspect a Geminid', 'Edit experiment')
  const efficiency = field(page, 'Efficiency')
  await efficiency.fill('6')
  await efficiency.press('Enter')
  await reload(page)
  await expect(efficiency).toHaveValue('6')
  await expect(efficiency).toHaveAttribute('aria-invalid', 'true')
  await expect(efficiency).toHaveAccessibleDescription(/Last applied 0\.7/)
  expect((await capture(page)).investigation?.flight.trial).toBeNull()
  await click(page, 'Restore value')
  await expect(efficiency).toHaveValue('0.7')
  expect((await capture(page)).investigation?.drafts).toEqual([])
})

test('Recovery keeps an unsubmitted catalog search separate from the parked Train wind', async ({
  page,
}) => {
  test.slow()
  await click(
    page,
    'Explore',
    'Inspect a Geminid',
    'Tools',
    'After flight',
    'Simulate persistent train',
  )
  const wind = field(page, 'East wind at 95 km')
  await wind.fill('122')
  await wind.press('Enter')
  await click(page, 'Back to flight', 'Tools', 'After flight', 'Study recovery', 'Target')
  const star = field(page, 'Catalog ID')
  await star.fill('1234567')
  const original = await reload(page)
  await expect(star).toHaveValue('1234567')
  const result = await capture(page)
  expect(result.investigation?.recovery?.target).toEqual(original.investigation?.recovery?.target)
  expect(result.investigation?.drafts).toEqual(
    expect.arrayContaining([
      { editor: 'recovery', field: 'hip', text: '1234567' },
      { editor: 'train', field: 'wind.95.eastMS', text: '122' },
    ]),
  )
  await click(page, 'Back to flight', 'Tools', 'After flight', 'Resume train')
  await expect(wind).toHaveValue('122')
  await expect(wind).toHaveAttribute('aria-invalid', 'true')
  await wind.press('Escape')
  expect((await capture(page)).investigation?.drafts).not.toContainEqual({
    editor: 'train',
    field: 'wind.95.eastMS',
    text: '122',
  })
})
