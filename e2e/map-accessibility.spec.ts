import { expect, test, type Page } from '../tools/release/browser'

const button = (p: Page, name: string) => p.getByRole('button', { name, exact: true })
const field = (p: Page, name: string) =>
  p.getByLabel(name, { exact: true }).filter({ visible: true })

test.beforeEach(async ({ page }) => {
  await page.goto('/')
  await button(page, 'Pause').click()
  await button(page, 'Observation settings').click()
  await page.getByLabel('Start time (UTC)').fill('08:00:00')
})

test.afterEach(async ({ page }) => {
  expect(await page.pageErrors()).toEqual([])
  await expect(page.locator('vite-error-overlay')).toHaveCount(0)
})

test('individual local crossings are keyboard accessible and survive switching map panels', async ({
  page: p,
}) => {
  await field(p, 'Show Geminid flights').uncheck()
  await field(p, 'Show Geminid entries').check()
  await button(p, 'Open sky map').click()
  const picker = field(p, 'Local entry by UTC')
  const inspect = button(p, 'Inspect chosen entry')
  await expect(inspect).toBeDisabled()
  await picker.focus()
  await picker.selectOption({ index: 5 })
  const id = await picker.inputValue()
  await expect(field(p, 'Simulation UTC')).toContainText('08:00:00')
  await p.setViewportSize({ width: 390, height: 844 })
  const date = p.getByRole('button', { name: /14 Dec 2026/ })
  const gem = button(p, 'Geminids activity')
  await expect(gem).toHaveAttribute('aria-expanded', 'true')
  await expect(date).toHaveAttribute('aria-expanded', 'false')
  await date.click()
  await expect(gem).toHaveAttribute('aria-expanded', 'false')
  await gem.click()
  await expect(picker).toHaveValue(id)
  await picker.press('Tab')
  await expect(inspect).toBeFocused()
  await p.keyboard.press('Enter')
  await expect(p.locator('.map-details code')).toHaveText(id)
  await expect(button(p, 'Activity overview')).toBeFocused()
  const point = p.locator('.entry-point.picked')
  await expect(point).toHaveJSProperty('inert', true)
  await gem.click()
  await expect(point).toHaveJSProperty('inert', false)
  await gem.click()
  await button(p, 'Activity overview').click()
  await button(p, 'Next minute').click()
  await expect(inspect).toBeDisabled()
  await expect(picker).toHaveValue('')
})

test.describe('touch observation', () => {
  test.use({ viewport: { width: 568, height: 320 }, hasTouch: true })
  test('setup actions remain visible and invalid fields can be reached across rotation', async ({
    page: p,
  }) => {
    const settings = p.getByRole('dialog', { name: 'Observation settings' })
    const advanced = settings.getByText('Advanced shower settings', { exact: true })
    const submit = button(p, 'Open sky map')
    const seed = field(p, 'Simulation seed')
    await advanced.tap()
    await seed.fill('-1')
    await expect(settings.getByRole('alert')).toBeInViewport({ ratio: 1 })
    await advanced.tap()
    await expect(submit).toBeInViewport({ ratio: 1 })
    await submit.tap()
    await expect(seed).toBeFocused()
    await expect(seed).toHaveAttribute('aria-invalid', 'true')
    await p.setViewportSize({ width: 320, height: 568 })
    await expect(button(p, 'Close observation settings')).toBeInViewport({ ratio: 1 })
    await expect(submit).toBeInViewport({ ratio: 1 })
    await expect(seed).toHaveValue('-1')
    await seed.press('Escape')
    await submit.tap()
    await button(p, 'Geminids activity').tap()
    await seed.fill('-2')
    await p.setViewportSize({ width: 844, height: 390 })
    await expect(seed).toHaveValue('-2')
    const date = p.getByRole('button', { name: /14 Dec 2026/ })
    await date.tap()
    await expect(field(p, 'Simulation seed')).toHaveCount(0)
    await button(p, 'Geminids activity').tap()
    await expect(seed).toHaveValue('-2')
    await expect(seed).toHaveAttribute('aria-invalid', 'true')
    await seed.press('Escape')
    await expect(seed).toHaveValue('837294')
  })
  test('reopened setup keeps the edited field and confirmation above the keyboard', async ({
    page: p,
  }) => {
    await button(p, 'Open sky map').tap()
    await button(p, 'Observation settings').tap()
    const confirm = button(p, 'Open sky map')
    await expect(confirm).toHaveAccessibleDescription(/Opening the map restarts at/)
    await expect(confirm).not.toHaveAccessibleDescription(/clears saved experimental work/)
    const field = p.getByLabel('Elevation (m)')
    await field.focus()
    // Emulate a keyboard that only shrinks the visual viewport.
    await p.evaluate(() => {
      const viewport = window.visualViewport!
      Object.defineProperty(viewport, 'height', { value: 174 })
      viewport.dispatchEvent(new Event('resize'))
    })
    await expect
      .poll(() => confirm.evaluate((el) => el.getBoundingClientRect().bottom))
      .toBeLessThanOrEqual(174)
    await expect(field).toBeFocused()
    await expect(field).toBeInViewport({ ratio: 1 })
  })
  test('all-sky picker opens a specific candidate at the displayed best contrast time', async ({
    page: p,
  }) => {
    await button(p, 'Open sky map').tap()
    await button(p, 'Geminids activity').tap()
    await button(p, 'All sky').tap()
    const picker = field(p, 'Candidate by best contrast UTC')
    await picker.selectOption({ index: 5 })
    const chosenId = await picker.inputValue()
    const utc = (await picker.locator('option:checked').innerText()).split(' · ')[0]
    await p.setViewportSize({ width: 390, height: 844 })
    await expect(field(p, 'Simulation UTC')).toContainText('08:00:00')
    await button(p, 'Inspect chosen candidate').tap()
    await expect(field(p, 'Flight time')).toHaveAttribute('aria-valuetext', utc + ' UTC')
    await button(p, 'Back to observation').tap()
    await expect(picker).toHaveValue(chosenId)
  })
})
