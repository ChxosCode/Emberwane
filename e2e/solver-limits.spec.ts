import { test, expect } from '@playwright/test'
import { openTool } from './tools'

test('a genuine fragmentation limit offers a corrective edit and preserves the inspection time', async ({
  page,
}) => {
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
  await expect(page.getByText(/try fewer mass bins/i)).toBeVisible({ timeout: 15000 })
  await expect(button('Retry')).toHaveCount(0)
  await expect(button('Restore previous settings')).toBeEnabled()
  await expect(button('Loop trial')).toBeDisabled()
  await edit('Mass bins', '8')
  await expect(button('Loop trial')).toBeEnabled({ timeout: 15000 })
  await expect(page.getByText('Trial ready · fixed efficiency')).toBeVisible()
  await expect(time).toHaveAttribute('aria-valuetext', '08:01:27.711 UTC')
  expect(await page.pageErrors()).toEqual([])
})
