import { expect, test, type Page } from '@playwright/test'

const survey = /\/milky-way[^/]*\.bin(?:\?.*)?$/
const button = (p: Page, name: string) => p.getByRole('button', { name, exact: true })
const layer = (p: Page) => p.getByRole('checkbox', { name: 'Milky Way', exact: true })
const status = (p: Page) =>
  p
    .getByRole('complementary', { name: 'Sky map details' })
    .getByRole('status')
    .filter({ hasText: /Milky Way/ })

test.use({ viewport: { width: 1280, height: 800 } })
test.afterEach(async ({ page }) => {
  expect(await page.pageErrors()).toEqual([])
  await expect(page.locator('vite-error-overlay')).toHaveCount(0)
})

async function heldSky(p: Page) {
  await expect(button(p, 'Play')).toBeVisible()
  await expect(p.getByLabel('Simulation UTC')).toHaveAttribute(
    'datetime',
    '2026-07-14T00:00:00.000Z',
  )
  await expect(layer(p)).toBeChecked()
}

async function visit(p: Page) {
  await p.goto('/')
  for (const name of ['Pause', 'Explore', 'View the Milky Way', 'Pause', 'Rewind 10 seconds'])
    await button(p, name).click()
  await p.getByRole('button', { name: /14 Jul 2026/ }).click()
  await button(p, 'Observing conditions').click()
  await heldSky(p)
}

// The Galactic center is clear of the controls and both landscapes.
async function core(p: Page) {
  await p.evaluate(
    () =>
      new Promise<void>((done) => requestAnimationFrame(() => requestAnimationFrame(() => done()))),
  )
  return p.screenshot({ clip: { x: 490, y: 250, width: 300, height: 300 } })
}

test('a landscape change and graphics recovery keep the paused survey without refetching', async ({
  page: p,
}) => {
  let downloads = 0
  p.on('request', (request) => {
    if (request.resourceType() === 'fetch' && survey.test(request.url())) downloads++
  })
  await visit(p)
  const appearance = p.getByRole('combobox', { name: 'Sky appearance' })
  await appearance.selectOption('detailed')
  await expect(status(p)).toHaveCount(0)
  expect(downloads).toBe(1)
  const original = await core(p)
  await p.getByRole('combobox', { name: 'Landscape', exact: true }).selectOption('mountain-valley')
  await expect(p.getByTestId('landscape-visible')).toContainText('91.9%')
  expect((await core(p)).equals(original)).toBe(true)

  await p.locator('canvas').evaluate((canvas: HTMLCanvasElement) => {
    const extension = canvas.getContext('webgl2')!.getExtension('WEBGL_lose_context')!
    window.addEventListener('restore-galaxy', () => extension.restoreContext(), { once: true })
    extension.loseContext()
  })
  await expect(p.getByText('Graphics interrupted')).toBeVisible()
  await p.evaluate(() => window.dispatchEvent(new Event('restore-galaxy')))
  await expect(p.locator('dialog[data-interruption]')).toBeHidden()
  await heldSky(p)
  await expect(appearance).toHaveValue('detailed')
  await expect(status(p)).toHaveCount(0)
  expect((await core(p)).equals(original)).toBe(true)
  expect(downloads).toBe(1)
})

test('a failed survey download leaves a labeled illustration and can retry in place', async ({
  page: p,
}) => {
  let failed = true
  let attempts = 0
  await p.route(survey, (route) => {
    if (route.request().resourceType() !== 'fetch') return route.continue()
    attempts++
    return failed ? route.abort() : route.continue()
  })
  await visit(p)
  await expect(status(p)).toBeVisible()
  await expect(layer(p)).toHaveAccessibleDescription(/Illustrative Milky Way/)
  const illustration = await core(p)
  await layer(p).uncheck()
  await expect(status(p)).toHaveCount(0)
  expect((await core(p)).equals(illustration)).toBe(false)
  await layer(p).check()
  await expect(status(p)).toBeVisible()
  expect(attempts).toBe(1)

  failed = false
  const retry = button(p, 'Retry Milky Way')
  await retry.click()
  await expect(retry).toBeHidden()
  await expect(status(p)).toHaveCount(0)
  await expect(layer(p)).toBeFocused()
  await heldSky(p)
  expect((await core(p)).equals(illustration)).toBe(false)
  expect(attempts).toBe(2)
})
