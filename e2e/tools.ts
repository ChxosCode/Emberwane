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
