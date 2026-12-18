import { expect, type Page } from '@playwright/test'

// Compare astronomical pixels only after the optional survey's final frame.
export async function waitForSurvey(page: Page) {
  await expect(page.getByLabel('Night sky', { exact: true })).toHaveAttribute(
    'data-milky-way',
    'ready',
  )
}

export type ToolName =
  | 'Overview'
  | 'Models'
  | 'Edit experiment'
  | 'Emission'
  | 'Appearance'
  | 'Illumination'
  | 'After flight'

export async function openTool(page: Page, name: ToolName) {
  const tools = page.getByRole('button', { name: 'Tools', exact: true })
  if (await tools.isVisible()) await tools.click()
  await page.getByRole('button', { name, exact: true }).click()
}

// Keep the public production and development checks on the same physical inputs.
export async function verifyFragmentLimit(page: Page) {
  const button = (name: string) => page.getByRole('button', { name, exact: true })
  const edit = async (name: string, value: string) => {
    const input = page.getByRole('spinbutton', { name, exact: true })
    await input.fill(value)
    await input.press('Enter')
  }
  await page.goto('/')
  await button('Pause').click()
  await button('Explore').click()
  await button('Inspect a Geminid').click()
  const time = page.getByLabel('Flight time')
  await expect(time).toHaveAttribute('aria-valuetext', '08:01:27.711 UTC', { timeout: 15000 })
  await openTool(page, 'Edit experiment')
  await edit('Air-relative speed at entry', '11')
  await expect(button('Loop experiment')).toBeEnabled()
  await button('Breakup').click()
  await page.getByLabel('Breakup mechanism').selectOption('erosion')
  await page.getByLabel('Breakup trigger').selectOption('time')
  await edit('Threshold (s)', '0')
  await edit('Erosion (kg/MJ)', '100')
  await edit('Release batches', '8')
  await edit('Mass bins', '16')
  const status = page.locator('.experiment-status')
  const announcement = page.getByTestId('flight-notice')
  const remedy = /try fewer mass bins or release batches/i
  await expect(status).toContainText(remedy, { timeout: 15000 })
  await expect(status).toBeVisible()
  await expect(announcement).toContainText(remedy)
  await expect(announcement).not.toContainText('Retry')
  await expect(button('Retry')).toHaveCount(0)
  await expect(button('Restore previous settings')).toBeEnabled()
  await expect(button('Loop trial')).toBeDisabled()
  await edit('Mass bins', '8')
  await expect(button('Loop trial')).toBeEnabled({ timeout: 15000 })
  await expect(status).toHaveText('Trial ready · fixed efficiency')
  await expect(status).toBeVisible()
  await expect(announcement).toHaveText('Experiment results available.')
  await expect(time).toHaveAttribute('aria-valuetext', '08:01:27.711 UTC')
  expect(await page.pageErrors()).toEqual([])
}
