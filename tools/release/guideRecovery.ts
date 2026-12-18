import { allowFault, expect, type Page } from './browser'

/** Exercise an older tab whose guide URL has been retired on the host. */
export async function checkGuideRecovery(page: Page) {
  const button = (name: string) => page.getByRole('button', { name, exact: true })
  const click = async (...names: string[]) => {
    for (const name of names) await button(name).click()
  }
  const requests: string[] = []
  const downloads: string[] = []
  page.on('download', (file) => downloads.push(file.suggestedFilename()))
  page.on('request', (req) => {
    if (new URL(req.url()).pathname.endsWith('.md')) requests.push(req.url())
  })
  await page.goto('./')
  const root = new URL('./', page.url())
  await click('Pause', 'Explore', 'Inspect a Geminid')
  await page.getByRole('dialog').waitFor({ state: 'hidden' })
  await click('Edit experiment')
  const mass = page.getByLabel('Mass', { exact: true })
  await mass.fill('316')
  await mass.press('Enter')
  await expect(button('Loop experiment')).toBeEnabled()
  const clock = page.getByLabel('Flight time', { exact: true })
  const before = await clock.getAttribute('aria-valuetext')
  await click('Help')
  const dialog = page.getByRole('dialog', { name: 'Help', exact: true })
  const retry = button('Retry download')
  const fallback = dialog.getByRole('link', { name: 'Open current site in a new tab' })
  expect(requests).toEqual([])
  let attempt = 0
  await page.route(/\/assets\/flight-[\w-]+\.md$/, async (r) => {
    const status = [503, 404, 200][attempt++]
    if (status === undefined) return r.continue()
    if (status !== 200) allowFault(page, r.request().url())
    await r.fulfill({
      status,
      contentType: 'text/html',
      body: '<!doctype html><title>Emberwane</title>',
    })
  })
  const name = 'Download Flight guide (.md)'
  await click(name)
  await expect(retry).toBeVisible()
  await expect(fallback).toHaveCount(0)
  await retry.click()
  await expect(fallback).toBeVisible()
  await expect(fallback).toHaveAttribute('target', '_blank')
  await expect(fallback).toHaveAttribute('rel', /noopener/)
  expect(await fallback.evaluate((link: HTMLAnchorElement) => link.href)).toBe(root.href)
  const [fresh] = await Promise.all([page.waitForEvent('popup'), fallback.click()])
  try {
    await expect(fresh).toHaveURL(root.href)
    expect(await fresh.evaluate(() => window.opener === null)).toBe(true)
    await fresh.getByRole('button', { name: 'Help', exact: true }).click()
    await fresh.getByRole('button', { name: 'All guides', exact: true }).click()
    await expect(fresh.getByRole('button', { name, exact: true })).toBeVisible()
  } finally {
    await fresh.close()
  }
  await expect(dialog).toBeVisible()
  await retry.click()
  await expect(dialog.getByRole('status')).toContainText('Could not download')
  await expect(fallback).toBeVisible()
  expect(downloads).toEqual([])
  const [file] = await Promise.all([page.waitForEvent('download'), retry.click()])
  expect(file.suggestedFilename()).toBe('Emberwane-Flight.md')
  expect(requests).toHaveLength(4)
  expect(new Set(requests).size).toBe(1)
  expect(downloads).toEqual(['Emberwane-Flight.md'])
  await expect(button(name)).toBeFocused()
  await click('Close help')
  await expect(clock).toHaveAttribute('aria-valuetext', before!)
  await expect(button('Play')).toBeVisible()
  await expect(mass).toHaveValue('316')
  await expect(button('Loop experiment')).toBeEnabled()
}
