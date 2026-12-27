import { expect, test, type Page } from '../tools/release/browser'
import { cloudBrowser } from './fixtures/cloudWeather'
import { openSubject } from './observationRoutes'
import { waitForSurvey } from './tools'

cloudBrowser()

const button = (page: Page, name: string) => page.getByRole('button', { name, exact: true })

test('Current view and Cloud conditions sample the same ray, each on request', async ({ page }) => {
  test.slow()
  await page.goto('/')
  await button(page, 'Pause').click()
  await button(page, 'Rewind 10 seconds').click()
  await waitForSurvey(page)
  await openSubject(page, 'Atmosphere')
  await button(page, 'Edit clouds').click()
  await button(page, 'Placements').click()
  // A single placed cloud on a clear sky makes the second bearing unambiguous.
  await button(page, 'Add cloud').click()
  await expect(button(page, 'Place')).toBeEnabled({ timeout: 30000 })
  await button(page, 'Place').click()
  const conditions = page
    .getByRole('region', { name: 'Cloud controls' })
    .locator('details')
    .filter({ hasText: 'Conditions' })
  await conditions.locator('summary').click()
  const center = conditions.getByText('Center transmission', { exact: true }).locator('+ dd')
  await expect(conditions).toContainText('Snapshot · 08:01:20.000 UTC')
  const original = await center.innerText()
  expect(original).toMatch(/%$/)
  expect(original).not.toBe('100.00%')
  await button(page, 'Close sky controls').click()

  await page.keyboard.press('s')
  const reading = page.getByRole('region', { name: 'Current view', exact: true })
  await expect(reading).toContainText('08:01:20.000 UTC')
  await expect(reading).toContainText(original + ' of direct light')
  await button(page, 'Camera').click()
  const azimuth = page.getByRole('spinbutton', { name: 'Azimuth', exact: true })
  await azimuth.fill('180')
  await azimuth.press('Enter')
  await button(page, 'Close camera').click()
  await expect(page.getByTestId('azimuth')).toHaveText('180°')
  await expect(reading).toContainText(original + ' of direct light')
  await reading.getByRole('button', { name: 'Refresh' }).click()
  await expect(reading).toContainText('100.00% of direct light')
  await expect(reading).toContainText('08:01:20.000 UTC')
  await button(page, 'Close current view').click()

  await openSubject(page, 'Atmosphere')
  await button(page, 'Edit clouds').click()
  await expect(conditions).toContainText('Previous direction')
  await expect(center).toHaveText(original)
  await button(page, 'Refresh conditions').click()
  await expect(conditions).toContainText('180.0° azimuth')
  await expect(center).toHaveText('100.00%')
  await expect(page.getByLabel('Simulation UTC')).toHaveAttribute(
    'datetime',
    '2026-12-14T08:01:20.000Z',
  )
})
