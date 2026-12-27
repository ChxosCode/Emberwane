import { setupTab } from './setupRoutes'
import { openActivity, openSubject, openConditions } from './observationRoutes'
import { test, expect, type Page } from '../tools/release/browser'

const button = (page: Page, name: string) => page.getByRole('button', { name, exact: true })
const field = (page: Page, name: string) =>
  page.getByLabel(name, { exact: true }).filter({ visible: true })

async function setup(page: Page) {
  await page.goto('/')
  await button(page, 'Pause').click()
  await button(page, 'Observation settings').click()
  await page.getByLabel('Start time (UTC)').fill('08:00:00')
  const dialog = page.getByRole('dialog', { name: 'Observation settings' })
  await setupTab(page, 'Meteors')
  await expect(dialog.getByLabel('Show Geminid flights')).toBeChecked()
  await expect(dialog.getByLabel('Show entry markers')).not.toBeChecked()
  await setupTab(page, 'Start')
  return dialog
}

test.afterEach(async ({ page }) => {
  expect(await page.pageErrors()).toEqual([])
})

test('Find a meteor selects a reference sighting and returns to the original local sky', async ({
  page,
}) => {
  await setup(page)
  await button(page, 'Restart observation').click()
  await openActivity(page)
  await expect(page.getByText(/Taller ticks mean greater mass/)).toBeVisible()
  const original = await field(page, 'Simulation UTC').getAttribute('datetime')
  await button(page, 'Find a meteor').click()
  await expect(page.getByLabel('Flight time', { exact: true })).toHaveAttribute(
    'aria-valuetext',
    '08:01:27.462 UTC',
  )
  await expect(button(page, 'Play')).toBeVisible()
  await button(page, 'Back to observation').click()
  await expect(field(page, 'Simulation UTC')).toHaveAttribute('datetime', original!)
  await expect(button(page, 'Local entries')).toHaveAttribute('aria-pressed', 'true')
  await button(page, 'All sky').click()
  await expect(page.getByText(/Diamonds mark simulated detections/)).toBeVisible()
  await expect(page.getByText(/independently of your camera/)).toBeVisible()
})

test('reopening setup previews the new observation and supports cancel or restart', async ({
  page,
}) => {
  const dialog = await setup(page)
  await button(page, 'Restart observation').click()
  await button(page, 'Forward 10 seconds').click()
  await button(page, 'Observation settings').click()
  await button(page, 'Preview details').click()
  await expect(dialog.getByText(/Now .*08:00:10 UTC/)).toBeVisible()
  await expect(button(page, 'Restart observation')).toHaveAccessibleDescription(/08:00:00 UTC/)
  const edit = async () => {
    await setupTab(page, 'Meteors')
    await dialog.getByText('Advanced shower settings', { exact: true }).click()
    const seed = dialog.getByLabel('Simulation seed')
    await seed.fill('37')
    await seed.press('Enter')
    await setupTab(page, 'Sky & display')
    await dialog.getByText('Sky conditions', { exact: true }).click()
    await dialog
      .getByLabel('Sky brightness preset', { exact: true })
      .selectOption({ label: 'Urban' })
    await expect(dialog.getByTestId('zenith-sky')).toHaveText('17.00')
    await dialog.getByText('Display', { exact: true }).click()
    await dialog.getByRole('button', { name: 'Enhanced' }).click()
    for (const [label, value] of [
      ['Advanced shower settings', 'Seed 37'],
      ['Sky conditions', 'Urban'],
      ['Display', 'Enhanced'],
    ] as const) {
      await setupTab(page, label === 'Advanced shower settings' ? 'Meteors' : 'Sky & display')
      const summary = dialog.locator('summary').filter({ hasText: label })
      await summary.click()
      await expect(summary).toContainText(value)
    }
  }
  await edit()
  await dialog.getByRole('button', { name: 'Cancel observation settings' }).click()
  await openActivity(page)
  await openSubject(page, 'Meteors')
  await expect(field(page, 'Simulation seed')).toHaveValue('837294')
  await expect(button(page, 'Natural')).toHaveAttribute('aria-pressed', 'true')
  await expect(field(page, 'Simulation UTC')).toContainText('08:00:10')
  await button(page, 'Observation settings').click()
  await edit()
  await button(page, 'Restart observation').click()
  await button(page, 'Discard and continue').click()
  await openActivity(page)
  await openSubject(page, 'Meteors')
  await expect(field(page, 'Simulation seed')).toHaveValue('37')
  await expect(button(page, 'Enhanced')).toHaveAttribute('aria-pressed', 'true')
  await expect(field(page, 'Simulation UTC')).toContainText('08:00:00')
  await openConditions(page)
  await expect(page.getByTestId('zenith-sky')).toHaveText('17.00')
})

test('manual discovery is cancellable and invalidated by a seek', async ({ page }) => {
  const dialog = await setup(page)
  await setupTab(page, 'Meteors')
  await dialog.getByLabel('Sky model').selectOption('thermal')
  await button(page, 'Restart observation').click()
  await openActivity(page)
  await button(page, 'Find a meteor').click()
  await button(page, 'Cancel search').click()
  await expect(page.getByRole('status').filter({ hasText: 'Search canceled.' })).toBeVisible()
  await expect(button(page, 'Find a meteor')).toBeVisible()
  await button(page, 'Find a meteor').click()
  await expect(page.getByText('Search canceled.')).toHaveCount(0)
  await button(page, 'Forward 10 seconds').click()
  await expect(button(page, 'Find a meteor')).toBeVisible()
  await expect(field(page, 'Simulation UTC')).toContainText('08:00:10')
})

test('a phone can find the next sighting or understand a quiet sky', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 })
  const dialog = await setup(page)
  await dialog.getByLabel('Start date (UTC)').fill('2024-02-29')
  await button(page, 'Restart observation').click()
  await button(page, 'Geminids activity').click()
  await expect(button(page, 'Find a meteor')).toBeInViewport({ ratio: 1 })
  await button(page, 'Find a meteor').click()
  await expect(page.getByRole('status').filter({ hasText: 'No reference sighting' })).toContainText(
    'December peak',
  )
  await expect(field(page, 'Simulation UTC')).toContainText('08:00:00')
  await button(page, 'Collapse Geminids panel').click()
})
