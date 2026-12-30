import { cloudBrowser } from './fixtures/cloudWeather'
import { waitForSurvey } from './tools'
import { expect, test, type Page } from '../tools/release/browser'

cloudBrowser()
const button = (page: Page, name: string) => page.getByRole('button', { name, exact: true })
const slider = (page: Page, name: string) => page.getByRole('slider', { name, exact: true })
const check = (page: Page, name: string) => page.getByRole('checkbox', { name, exact: true })
async function press(page: Page, ...labels: string[]) {
  for (const label of labels) await button(page, label).click()
}
async function start(page: Page) {
  await page.goto('/')
  await press(page, 'Pause', 'Sky', 'Environment')
  return page.getByLabel('Simulation UTC').getAttribute('datetime')
}

test('adjusts local light and clarity without exposing detection instruments', async ({ page }) => {
  const utc = await start(page)
  await press(page, 'Sky conditions')
  await expect(button(page, 'Reference observer')).toHaveCount(0)
  await expect(page.getByRole('spinbutton', { name: 'Observer seed' })).toHaveCount(0)
  await expect(page.getByLabel('Manual stellar limit')).toHaveCount(0)
  await page.getByLabel('Sky brightness preset', { exact: true }).selectOption({ label: 'Urban' })
  await expect(slider(page, 'Light pollution')).toHaveValue('83')
  await slider(page, 'Light pollution').press('Home')
  await expect(page.getByLabel('Sky brightness preset', { exact: true })).toHaveValue('22')
  await slider(page, 'Haze').press('End')
  await expect(slider(page, 'Haze')).toHaveValue('100')
  await check(page, 'Sunlight').uncheck()
  await expect(check(page, 'Moonlight')).toBeChecked()
  await check(page, 'Moonlight').uncheck()
  await press(page, 'Reset conditions')
  await expect(check(page, 'Moonlight')).toBeChecked()
  await expect(check(page, 'Sunlight')).toBeChecked()
  await expect(page.getByLabel('Simulation UTC')).toHaveAttribute('datetime', utc!)
})

test('pins aurora controls, swaps the pair and changes the pattern independently', async ({
  page,
}) => {
  const utc = await start(page)
  await press(page, 'Aurora', 'Aurora')
  await expect(page.getByRole('spinbutton', { name: 'Aurora seed' })).toHaveCount(0)
  await expect(page.getByText('Simulated emission', { exact: true })).toHaveCount(0)
  await press(page, 'Creative', 'Pin aurora movement')
  await expect(slider(page, 'Movement')).toBeVisible()
  await press(page, 'Add slider', 'Add coverage')
  await slider(page, 'Coverage').press('ArrowLeft')
  await expect(slider(page, 'Coverage')).toHaveValue('0.65')
  await press(page, 'Coverage')
  await expect(button(page, 'Remove movement slider')).toBeVisible()
  await press(page, 'Unpin aurora', 'Regenerate aurora')
  await expect(slider(page, 'Coverage')).toHaveValue('0.65')
  await page.locator('summary').filter({ hasText: 'Structure' }).click()
  await expect(slider(page, 'Band count')).toBeVisible()
  await expect(slider(page, 'Base altitude')).toHaveCount(0)
  await expect(slider(page, 'Fold depth')).toBeVisible()
  await expect(slider(page, 'Structural variation')).toBeVisible()
  await page.locator('summary').filter({ hasText: 'Color and appearance' }).click()
  await press(page, 'Custom palette')
  await expect(page.getByLabel('Primary curtain', { exact: true })).toBeVisible()
  await expect(page.getByLabel('Simulation UTC')).toHaveAttribute('datetime', utc!)
})

test.describe('Clouds on a compact display', () => {
  test.use({ viewport: { width: 390, height: 844 }, hasTouch: true })
  test('changes pinned coverage, adds wind and returns to placements', async ({ page }) => {
    test.slow()
    const utc = await start(page)
    await waitForSurvey(page)
    await press(page, 'Edit clouds')
    await page.getByLabel('Weather preset', { exact: true }).selectOption('scattered')
    await expect(slider(page, 'Coverage')).toHaveValue('37', { timeout: 30000 })
    await expect(page.getByRole('textbox', { name: 'Weather seed' })).toHaveCount(0)
    await button(page, 'Pin cloud coverage').tap()
    await button(page, 'Add slider').tap()
    await button(page, 'Add wind').tap()
    await slider(page, 'Wind speed').press('ArrowRight')
    await expect(slider(page, 'Wind speed')).toHaveValue('13')
    await button(page, 'Wind').tap()
    await expect(button(page, 'Remove coverage slider')).toBeVisible()
    await button(page, 'Unpin clouds').tap()
    await expect(slider(page, 'Wind speed')).toHaveValue('13')
    await press(page, 'Regenerate')
    await expect(button(page, 'Undo weather edit')).toBeEnabled()
    await press(page, 'Placements')
    await expect(button(page, 'Clear a gap')).toBeVisible()
    await expect(page.getByLabel('Simulation UTC')).toHaveAttribute('datetime', utc!)
  })
})

test('Find separates ordinary adjustments from the local research seed editors', async ({
  page,
}) => {
  await page.goto('/')
  await press(page, 'Pause', 'Find')
  await page.getByRole('searchbox').fill('seed')
  for (const name of ['Simulation seed', 'Aurora seed', 'Cloud seed', 'Observer seed']) {
    await expect(button(page, name)).toHaveCount(0)
  }
  await page.goto('/?research')
  await press(page, 'Pause', 'Find')
  await page.getByRole('searchbox').fill('simulation seed')
  await press(page, 'Simulation seed')
  await expect(page.getByRole('spinbutton', { name: 'Simulation seed' })).toBeVisible()
})
