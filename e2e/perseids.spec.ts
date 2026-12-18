import { expect, test, type Page } from '../tools/release/browser'
import { openTool } from './tools'

test.use({ actionTimeout: 15000 })

const button = (page: Page, name: string) => page.getByRole('button', { name, exact: true })
const model = (page: Page) => page.getByLabel('Sky model', { exact: true })
const mass = (page: Page) => page.getByLabel('Mass', { exact: true })
async function open(page: Page) {
  await page.goto('/e2e/fixtures/shower.html#perseids')
  await expect(page).toHaveTitle(/Emberwane/)
  await expect(button(page, 'Explore')).toContainText('Perseids')
  await button(page, 'Perseids activity').click()
  await expect(model(page)).toHaveValue('empirical')
  await expect(page.getByLabel('Minimum entry mass')).toHaveValue('0.022')
  await expect(page.getByLabel('Local entry by UTC').locator('option:enabled')).toHaveCount(21)
}
test.afterEach(async ({ page }) => {
  expect(await page.pageErrors()).toEqual([])
  expect(
    (await page.consoleMessages()).filter((m) => m.type() === 'error').map((m) => m.text()),
  ).toEqual([])
  await expect(page.locator('vite-error-overlay')).toHaveCount(0)
})

test('the same faint Perseid has three distinct peaks and neutral material comparisons', async ({
  page,
}) => {
  test.setTimeout(65000)
  await open(page)
  const click = (name: string) => button(page, name).click()
  const time = page.getByRole('slider', { name: 'Flight time' })
  await click('Inspect flight')
  await expect(time).toHaveAttribute('aria-valuetext', /^08:00:02\.511/)
  await click('Jump to classical emission peak')
  await expect(time).toHaveAttribute('aria-valuetext', /^08:00:02\.752/)
  await click('Jump to thermal emission peak')
  await expect(time).toHaveAttribute('aria-valuetext', /^08:00:02\.607/)
  const at = await time.inputValue()
  await openTool(page, 'Emission')
  await click('Composition')
  await expect(page.getByText(/Line contribution is 0%/)).toBeVisible()
  await click('Na 4×')
  await click('Spectrum')
  await expect(page.getByLabel('Emission source')).toHaveValue('material')
  const lines = page.getByLabel('Line contribution', { exact: true })
  await expect(lines).toHaveValue('0')
  const color = page.getByTestId('color-intrinsic')
  const neutral = await color.innerText()
  await lines.press('End')
  await expect(color).not.toHaveText(neutral)
  await expect(time).toHaveValue(at)
  await click('Close panel')
  await openTool(page, 'Models')
  await page.getByLabel('CAMO photometry').check()
  await expect(page.getByText(/CAMO efficiency is extrapolated/)).toBeVisible()
  await page.getByLabel('Two-zone thermal model').check()
  await page.getByLabel('Graph quantity').selectOption('core')
  await expect(button(page, 'Thermal')).toContainText('K')
  await expect(time).toHaveValue(at)
})

test('Perseid sky workers cancel a report and recover the same paused sky after seeking', async ({
  page,
}) => {
  test.setTimeout(90000)
  await open(page)
  const ready = () =>
    expect(page.locator('canvas')).toHaveAttribute('aria-busy', 'false', { timeout: 30000 })
  const click = (name: string) => button(page, name).click()
  await model(page).selectOption('thermal')
  await ready()
  await click('All sky')
  await click('Forward 10 seconds')
  await click('Rewind 10 seconds')
  await model(page).selectOption('classical')
  await ready()
  await expect(page.getByTestId('sightings')).toContainText('Expected detections', {
    timeout: 45000,
  })
  const report = await page.getByTestId('sightings').textContent()
  await expect(page.getByLabel('Simulation UTC')).toHaveAttribute(
    'datetime',
    '2026-08-13T08:00:00.000Z',
  )
  await page.getByLabel('Minimum entry mass').selectOption('0.2')
  await ready()
  await page.getByLabel('Minimum entry mass').selectOption('0.022')
  await expect(page.getByTestId('sightings')).toHaveText(report!, { timeout: 30000 })
  await expect(model(page)).toHaveValue('classical')
})

test('portrait inspection supports sub-0.2 mg trials and restores the exact mass', async ({
  page,
}) => {
  test.setTimeout(60000)
  await page.setViewportSize({ width: 390, height: 844 })
  await open(page)
  const click = (name: string) => button(page, name).click()
  await click('Inspect flight')
  await openTool(page, 'Edit experiment')
  const field = mass(page)
  await expect(field).toBeVisible()
  expect(Number(await field.inputValue())).toBeLessThan(0.2)
  await field.fill('0.010123')
  await field.press('Enter')
  await expect(button(page, 'Loop experiment')).toBeEnabled()
  await page.setViewportSize({ width: 844, height: 390 })
  await expect(field).toHaveValue('0.010123')
  const density = page.getByLabel('Bulk density', { exact: true })
  await density.fill('100')
  await density.press('Enter')
  await expect(button(page, 'Loop experiment')).toBeEnabled()
  await page.setViewportSize({ width: 390, height: 844 })
  await click('Close panel')
  await click('Back to observation')
  await click('Restore last experiment')
  await openTool(page, 'Edit experiment')
  await expect(field).toHaveValue('0.010123')
  await expect(density).toHaveValue('100')
  await expect(button(page, 'Loop experiment')).toBeEnabled()
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true)
})

test('Perseid illumination, surface, train and recovery keep the selected trial', async ({
  page,
}) => {
  test.setTimeout(60000)
  await open(page)
  const click = (name: string) => button(page, name).click()
  await click('Inspect flight')
  await click('Jump to thermal emission peak')
  await openTool(page, 'Illumination')
  await click('Landscape')
  await click('Try 1 kg fireball')
  await expect(button(page, 'Sky + landscape')).toHaveAttribute('aria-pressed', 'true')
  await click('Surface')
  await click('Face source')
  const direct = page.getByTestId('surfaceDirect')
  await expect(direct).toHaveText(/[1-9]/)
  await click('Face away')
  await expect(direct).toHaveText('0 µlx')
  await click('Close panel')
  const peak = await page.getByLabel('Flight time').inputValue()
  await openTool(page, 'After flight')
  await click('Study recovery')
  await click('+5s')
  await expect(page.getByTestId('recovery-age')).toHaveText('+5.000 s')
  await click('Back to flight')
  await openTool(page, 'After flight')
  await click('Simulate persistent train')
  await expect(page.getByTestId('train-age')).toHaveText('+1:00')
  await click('Back to flight')
  await expect(page.getByLabel('Flight time')).toHaveValue(peak)
  await expect(button(page, 'Experiment')).toHaveAttribute('aria-pressed', 'true')
})
