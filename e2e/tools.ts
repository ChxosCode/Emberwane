import type { Page } from '@playwright/test'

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
