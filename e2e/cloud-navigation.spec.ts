import { expect, test, type Page } from '../tools/release/browser'
import { cloudBrowser } from './fixtures/cloudWeather'
import { openSubject } from './observationRoutes'
import { waitForSurvey } from './tools'

cloudBrowser()
const button = (page: Page, name: string) => page.getByRole('button', { name, exact: true })
const capture = (page: Page) => page.evaluate(() => window.scenarios.captureScenario())

test.beforeEach(async ({ page }) => {
  await page.goto('/e2e/fixtures/scenario.html')
  await button(page, 'Pause').click()
  await waitForSurvey(page)
  await openSubject(page, 'Atmosphere')
  await page.getByRole('checkbox', { name: 'Clouds', exact: true }).click()
  await expect(page.getByLabel('Cloud preset', { exact: true })).toHaveValue('scattered', {
    timeout: 30_000,
  })
})

test('Find opens the cloud controls without placing or changing weather and returns to the same result', async ({
  page,
}) => {
  test.slow()
  const before = await capture(page)
  expect(before).toMatchObject({ ok: true, scenario: { clouds: { enabled: true, regions: [] } } })
  await button(page, 'Edit clouds').click()
  await expect(button(page, 'Weather')).toHaveAttribute('aria-pressed', 'true')
  await button(page, 'Find objects and controls').click()
  const search = page.getByRole('searchbox', { name: 'Search sky' })
  await search.fill('clear a gap')
  await search.press('Enter')
  await expect(button(page, 'Placements')).toHaveAttribute('aria-pressed', 'true')
  await expect(button(page, 'Clear a gap')).toBeVisible()
  await button(page, 'Back to results').click()
  await expect(button(page, 'Cloud placements')).toBeFocused()
  await expect(search).toHaveValue('clear a gap')
  await search.fill('wind speed')
  await button(page, 'Cloud wind').click()
  await expect(page.getByLabel('Wind speed', { exact: true })).toBeFocused()
  await button(page, 'Back to results').click()
  await search.fill('cloud quality')
  await button(page, 'Cloud quality').click()
  await expect(page.getByRole('combobox', { name: 'Cloud quality' })).toBeFocused()
  await button(page, 'Back to results').click()
  await expect(button(page, 'Cloud quality')).toBeFocused()
  await button(page, 'Back to sky map').click()
  await expect(button(page, 'Weather')).toHaveAttribute('aria-pressed', 'true')
  expect(await capture(page)).toEqual(before)
})

test('Highlights and View all share the cloud editor through folding, rotation and the quality shortcut', async ({
  page,
}) => {
  test.slow()
  const before = await capture(page)
  await button(page, 'Back to sky map').click()
  const highlights = page.getByRole('region', { name: 'Highlights' })
  await highlights.getByRole('button', { name: 'Clouds', exact: true }).click()
  await button(page, 'Placements').click()
  await expect(button(page, 'Add cloud')).toBeVisible()
  const instance = await button(page, 'Placements').elementHandle()
  await button(page, 'Back to sky map').click()
  await button(page, 'View all').click()
  const rail = page.getByRole('navigation', { name: 'Working sky' })
  const clouds = rail.getByRole('button', { name: 'Clouds', exact: true })
  await clouds.click()
  await expect(clouds).toHaveAttribute('aria-current', 'true')
  await expect(button(page, 'Placements')).toHaveAttribute('aria-pressed', 'true')
  await page.setViewportSize({ width: 390, height: 844 })
  await expect(rail).toBeHidden()
  await button(page, 'Fold composition').click()
  await page.setViewportSize({ width: 844, height: 390 })
  await button(page, 'Clouds').click()
  await expect(button(page, 'Placements')).toHaveAttribute('aria-pressed', 'true')
  await button(page, 'Weather').click()
  await button(page, 'Cloud quality').click()
  await expect(page.getByRole('combobox', { name: 'Cloud quality' })).toBeFocused()
  await button(page, 'Back to Clouds').click()
  await expect(button(page, 'Cloud quality')).toBeFocused()
  await expect(button(page, 'Weather')).toHaveAttribute('aria-pressed', 'true')
  await page.setViewportSize({ width: 1280, height: 800 })
  await expect(clouds).toHaveAttribute('aria-current', 'true')
  expect(await instance?.evaluate((node) => node.isConnected)).toBe(true)
  expect(await capture(page)).toEqual(before)
})
