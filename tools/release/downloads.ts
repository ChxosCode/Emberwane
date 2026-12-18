import { readFile } from 'node:fs/promises'
import { join } from 'node:path'
import { expect, test, type Page } from './browser'

const credits = [
  ['Third-party notices', 'THIRD_PARTY_NOTICES.txt'],
  ['Software licenses', 'licenses/npm-dependencies.txt'],
  ['Outfit font license', 'licenses/OFL-1.1.txt'],
  ['Colour license', 'colour-LICENSE.txt'],
  ['CC BY 4.0', 'licenses/CC-BY-4.0.txt'],
  ['CC BY-SA 4.0 license text', 'licenses/CC-BY-SA-4.0.txt'],
] as const

export async function checkCredits(page: Page) {
  const panel = page.getByRole('region', { name: 'Credits and licenses' })
  const mount = new URL('./', page.url())
  for (const [label, path] of credits) {
    const link = panel.getByRole('link', { name: label, exact: true })
    const url = new URL(path, mount)
    await expect(link).toHaveAttribute('href', url.pathname)
    await expect(link).toHaveAttribute('rel', /noopener/)
    await expect(link).toHaveAccessibleDescription(/new tab/i)
    const response = await page.request.get(url.href, { maxRedirects: 0 })
    expect(response.status()).toBe(200)
    expect(response.headers()['content-type']).toMatch(/^text\/plain/)
    expect((await response.body()).equals(await readFile(join('public', path)))).toBe(true)
  }
  const notice = panel.getByRole('link', { name: 'Third-party notices' })
  await notice.scrollIntoViewIfNeeded()
  await expect(notice).toBeInViewport()
  const capture = test.info().outputPath('credits.png')
  await page.screenshot({ path: capture })
  await test.info().attach('credits', { path: capture, contentType: 'image/png' })
  const [tab] = await Promise.all([page.waitForEvent('popup'), notice.click()])
  try {
    await expect(tab).toHaveURL(new URL('THIRD_PARTY_NOTICES.txt', mount).href)
    await expect(tab.locator('body')).toContainText('Emberwane')
  } finally {
    await tab.close()
  }
  await expect(panel).toBeVisible()
}

export async function checkGuideDownload(page: Page, name: string, title?: string) {
  const link = page.getByRole('link', { name: 'Download this view’s guide (.md)' })
  const [download] = await Promise.all([page.waitForEvent('download'), link.click()])
  const file = download.suggestedFilename()
  expect(file).toMatch(new RegExp('^' + name + '-[\\w-]+\\.md$'))
  expect(download.url()).toBe(new URL('assets/' + file, page.url()).href)
  const path = test.info().outputPath(file)
  await download.saveAs(path)
  await test.info().attach(file, { path, contentType: 'text/markdown' })
  const bytes = await readFile(path)
  if (title) expect(bytes.toString('utf8').split('\n')[0]).toBe('# ' + title)
  const original = await readFile(join(process.env.EMBER_DIST ?? 'dist', 'assets', file))
  expect(bytes.equals(original)).toBe(true)
}
