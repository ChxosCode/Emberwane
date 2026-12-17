import { allowFault, expect, test, type Page } from '../tools/release/browser'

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
    if (failed) allowFault(p, route.request().url())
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

test('a held survey allows interaction and settles on a paused sky with both meteor layers off', async ({
  page: p,
}) => {
  let release!: () => void
  const delayed = new Promise<void>((resolve) => {
    release = resolve
  })
  let requests = 0
  await p.route(survey, async (route) => {
    if (route.request().resourceType() === 'fetch') {
      requests++
      await delayed
    }
    await route.continue()
  })
  const canvas = p.getByLabel('Night sky', { exact: true })
  try {
    await visit(p)
    await expect(layer(p)).toHaveAccessibleDescription(/Loading Milky Way/)
    await expect(canvas).toHaveAttribute('data-milky-way', 'loading')
    const before = await core(p)
    release()
    await expect(canvas).toHaveAttribute('data-milky-way', 'ready')
    await heldSky(p)
    expect((await core(p)).equals(before)).toBe(false)
    expect(requests).toBe(1)
  } finally {
    release()
  }
})

test('direct demo opens without a survey request until astronomy is selected', async ({
  page: p,
}) => {
  let requests = 0
  p.on('request', (request) => {
    if (request.resourceType() === 'fetch' && survey.test(request.url())) requests++
  })
  await p.goto('/?demo')
  await button(p, 'Pause').click()
  expect(requests).toBe(0)
  await button(p, 'Explore').click()
  await button(p, 'Watch Perseids').click()
  await button(p, 'Pause').click()
  await expect(p.getByLabel('Night sky', { exact: true })).toHaveAttribute(
    'data-milky-way',
    'ready',
  )
  expect(requests).toBe(1)
})

test('a survey arriving during the featured Geminid waits through the wake even with reduced motion', async ({
  page: p,
}) => {
  const epoch = new Date('2026-01-01T00:00:00Z')
  await p.clock.install({ time: epoch })
  await p.clock.pauseAt(new Date(epoch.getTime() + 1000))
  await p.emulateMedia({ reducedMotion: 'reduce' })
  let release!: () => void
  const delayed = new Promise<void>((resolve) => {
    release = resolve
  })
  await p.route(survey, async (route) => {
    if (route.request().resourceType() === 'fetch') await delayed
    await route.continue()
  })
  const canvas = p.getByLabel('Night sky', { exact: true })
  const utc = p.getByLabel('Simulation UTC')
  try {
    await p.goto('/')
    await expect(utc).toHaveAttribute('datetime', '2026-12-14T08:01:20.000Z')
    await p.clock.fastForward(6200)
    const received = p.waitForEvent(
      'requestfinished',
      (request) => request.resourceType() === 'fetch' && survey.test(request.url()),
    )
    release()
    await received
    // Crossing at +6.533 s, empirical peak at +7.462 s. Reduced motion
    // applies immediately on the first safe draw after extinction.
    for (const dt of [400, 400, 462]) {
      await p.clock.fastForward(dt)
      await expect(canvas).toHaveAttribute('data-milky-way', 'loading')
    }
    await expect(utc).toHaveText(/08:01:27/)
    await expect
      .poll(async () => {
        await p.clock.fastForward(500)
        return canvas.getAttribute('data-milky-way')
      })
      .toBe('ready')
  } finally {
    release()
  }
})
