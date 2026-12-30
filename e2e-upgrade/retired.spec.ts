import { seekUtc } from '../e2e/observationRoutes'
import { showModels } from '../e2e/tools'
import { expect, type Page } from '../tools/release/browser'
import { test } from './host'

const button = (page: Page, name: string) => page.getByRole('button', { name, exact: true })
async function click(page: Page, ...names: string[]) {
  for (const name of names) await button(page, name).click()
}
async function opening(page: Page) {
  await click(page, 'Pause')
  // The pinned pre-update shell has no date editor on its transport.
  if (await button(page, 'Change time').count()) await seekUtc(page, '2026-12-14T08:01:20.000Z')
  else await click(page, 'Rewind 10 seconds')
  await expect(page.getByLabel('Simulation UTC')).toHaveAttribute(
    'datetime',
    '2026-12-14T08:01:20.000Z',
  )
  await expect(page.locator('canvas')).toHaveAttribute('data-milky-way', 'ready')
}
async function inspect(page: Page) {
  await click(page, 'Explore', 'Inspect a Geminid')
  await expect(page.getByLabel('Flight time')).toHaveAttribute(
    'aria-valuetext',
    '08:01:27.711 UTC',
    { timeout: 15000 },
  )
}
async function interruption(page: Page, name: string) {
  const dialog = page.locator('dialog[data-interruption]')
  await expect(dialog).toContainText('Could not open ' + name)
  await dialog.getByRole('button', { name: 'Retry' }).click()
  await expect(dialog).toContainText('updated')
  await expect(
    dialog.getByRole('button', { name: 'Reload and discard work' }),
  ).toHaveAccessibleDescription(/discards all experiments/)
  return dialog
}

test('a prior observation survives missing Flight until the visitor explicitly reloads', async ({
  page,
  visit,
}) => {
  await opening(page)
  await page.keyboard.press('ArrowRight')
  visit.switchToCandidate('FlightInspector')
  await click(page, 'Explore', 'Inspect a Perseid')
  const dialog = await interruption(page, 'Flight')
  await dialog.getByRole('button', { name: 'Return to observation' }).click()
  await expect(page.getByTestId('azimuth')).toHaveText('354°')
  await expect(page.getByLabel('Simulation UTC')).toHaveAttribute(
    'datetime',
    '2026-12-14T08:01:20.000Z',
  )
  await expect(button(page, 'Play')).toBeVisible()
  await click(page, 'Explore', 'Inspect a Perseid')
  await interruption(page, 'Flight')
  visit.expectMissing()
  await dialog.getByRole('button', { name: 'Reload and discard work' }).click()
  await opening(page)
  await click(page, 'Explore', 'Inspect a Perseid')
  await expect(page.getByLabel('Flight time')).toHaveAttribute('aria-valuetext', '08:18:22.000 UTC')
  visit.expectReopened()
})

for (const [name, action, play] of [
  ['Train', 'Simulate persistent train', 'Play train'],
  ['Recovery', 'Study recovery', 'Play recovery'],
] as const) {
  test(
    'an unopened ' + name + ' can return to an edited Flight across an update',
    async ({ page, visit }) => {
      await opening(page)
      await inspect(page)
      await click(page, 'Edit experiment')
      const mass = page.getByLabel('Mass', { exact: true })
      await mass.fill('321')
      await mass.press('Enter')
      await expect(button(page, 'Loop experiment')).toBeEnabled()
      await click(page, 'After flight')
      await expect(button(page, action)).toBeEnabled()
      visit.switchToCandidate(`${name}Inspector`)
      await click(page, action)
      const dialog = await interruption(page, name)
      await dialog.getByRole('button', { name: 'Back to flight' }).click()
      await click(page, 'Edit experiment')
      await expect(mass).toHaveValue('321')
      await expect(button(page, 'Loop experiment')).toBeEnabled()
      visit.expectMissing()
      await page.reload()
      await opening(page)
      await inspect(page)
      await click(page, 'Tools', 'After flight', action)
      await expect(button(page, play)).toBeVisible()
      visit.expectReopened()
    },
  )
}

test('a retired visibility worker interrupts the old search and the new build can find a meteor', async ({
  page,
  visit,
}) => {
  await opening(page)
  visit.switchToCandidate('visibility.worker')
  await click(page, 'Geminids', 'Find a meteor')
  await expect(page.getByText('Search interrupted.')).toBeVisible()
  await click(page, 'Retry search')
  await expect(button(page, 'Retry search')).toBeVisible()
  await expect(page.getByLabel('Simulation UTC')).toHaveAttribute(
    'datetime',
    '2026-12-14T08:01:20.000Z',
  )
  await expect(page.getByLabel('Flight time')).toHaveCount(0)
  visit.expectMissing()
  await page.reload()
  await opening(page)
  await click(page, 'Geminids activity', 'Find a meteor')
  await expect(page.getByLabel('Flight time')).toHaveAttribute('aria-valuetext', '08:01:27.462 UTC')
  visit.expectReopened()
})

test('retaining Flight assets isolates a retired physics worker from its empirical view', async ({
  page,
  visit,
}) => {
  await opening(page)
  visit.switchToCandidate('physics.worker')
  await click(page, 'Explore', 'Inspect a Perseid')
  await expect(button(page, 'Retry Classical')).toBeVisible()
  await click(page, 'Retry Thermal')
  await expect(button(page, 'Retry Thermal')).toBeVisible()
  await expect(button(page, 'Empirical')).toHaveAttribute('aria-pressed', 'true')
  await expect(page.getByLabel('Flight time')).toHaveAttribute('aria-valuetext', '08:18:22.000 UTC')
  await click(page, 'Leave example')
  await expect(button(page, 'Play')).toBeVisible()
  visit.expectMissing()
  await page.reload()
  await opening(page)
  await click(page, 'Explore', 'Inspect a Perseid')
  await showModels(page)
  await expect(button(page, 'Jump to thermal emission peak')).toBeEnabled({ timeout: 15000 })
  visit.expectReopened()
})
