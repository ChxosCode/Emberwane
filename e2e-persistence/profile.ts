import { shareButton } from '../e2e/fixtures/workspaceRows'
import { click, expect, type Page } from '../e2e-durability/profile'

export * from '../e2e-durability/profile'

// Both helpers start from an unobstructed observation and use the same file
// chooser and download actions as the people exchanging scenarios.
export async function importSky(p: Page, path: string) {
  await click(p, 'Explore', 'My scenarios')
  const picker = p.waitForEvent('filechooser')
  await click(p, 'Open scenario file')
  await (await picker).setFiles(path)
  await click(p, 'Open sky')
  await expect(p.getByRole('dialog')).toHaveCount(0)
  await expect(p.getByLabel('Night sky', { exact: true })).toHaveAttribute('aria-busy', 'false')
}

export async function downloadSky(p: Page, name: string, title: string, path: string) {
  await click(p, 'Explore', 'My scenarios')
  await shareButton(p, name).click()
  await downloadReviewedFile(p, title, path)
}

export async function downloadReviewedFile(p: Page, title: string, path: string) {
  await p.getByRole('textbox', { name: 'Scenario title', exact: true }).fill(title)
  const download = p.waitForEvent('download')
  await click(p, 'Download file')
  await (await download).saveAs(path)
  await expect(p.getByRole('button', { name: 'Close library', exact: true })).toBeEnabled()
}
