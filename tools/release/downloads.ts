import { readFile, readdir } from 'node:fs/promises'
import { join } from 'node:path'
import { guideSource, guideTitles, type GuideName } from './artifact.ts'
import { expect, test, type Page } from './browser'

export type { GuideName } from './artifact.ts'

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

export async function checkGuideDownload(page: Page, name: GuideName) {
  const label = name[0]!.toUpperCase() + name.slice(1)
  const action = page.getByRole('button', {
    name: 'Download ' + label + ' guide (.md)',
    exact: true,
  })
  const assets = join(process.env.EMBER_DIST ?? 'dist', 'assets')
  const pattern = new RegExp('^' + name + '-[\\w-]{8}\\.md$')
  const files = (await readdir(assets)).filter((file) => pattern.test(file))
  expect(files).toHaveLength(1)
  const asset = files[0]!
  const url = new URL('assets/' + asset, page.url()).href
  // The fetch and the browser save are separate. Verify both against the
  // reviewed source, including the correct mount and user-facing filename.
  const [response, download] = await Promise.all([
    page.waitForResponse(url),
    page.waitForEvent('download'),
    action.click(),
  ])
  expect(response.request().method()).toBe('GET')
  expect(response.request().resourceType()).toBe('fetch')
  expect(response.request().redirectedFrom()).toBeNull()
  expect(response.status()).toBe(200)
  expect(response.headers()['content-type']).toMatch(/^text\/markdown(?:;|$)/i)
  const original = await readFile(guideSource(name))
  expect((await readFile(join(assets, asset))).equals(original)).toBe(true)
  expect((await response.body()).equals(original)).toBe(true)
  const file = 'Emberwane-' + label + '.md'
  expect(download.suggestedFilename()).toBe(file)
  expect(download.url()).toMatch(/^blob:/)
  const path = test.info().outputPath(file)
  await download.saveAs(path)
  await test.info().attach(file, { path, contentType: 'text/markdown' })
  const bytes = await readFile(path)
  expect(bytes.toString('utf8').split(/\r?\n/)[0]).toBe('# ' + guideTitles[name])
  expect(bytes.equals(original)).toBe(true)
}
