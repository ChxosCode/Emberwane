import { observationTitle, openObservationSettings, setupTab } from '../e2e/setupRoutes'
import { openActivity, openConditions, seekUtc } from '../e2e/observationRoutes'
import { checkCredits, checkGuideDownload, type GuideName } from '../tools/release/downloads'
import { expect, test, type Page } from '../tools/release/browser'
import {
  showFlightGraph,
  showModels,
  expectFlightModel,
  verifyFragmentLimit,
  verifyThermalLayout,
  waitForSurvey,
} from '../e2e/tools'

const button = (page: Page, name: string) => page.getByRole('button', { name, exact: true })
const utc = (page: Page) => page.getByLabel('Simulation UTC')
const clock = (page: Page) => page.getByLabel('Flight time', { exact: true })
const entry = 'GEM.1.v1.837294.stream.2z03k8.1.11.0'
async function click(page: Page, ...names: string[]) {
  for (const name of names) await button(page, name).click()
}

async function open(page: Page, path = '/') {
  await page.goto(path)
  await expect(page).toHaveURL(path)
  await expect(page).toHaveTitle('Emberwane · Explore the Sky')
  await expect(page.getByLabel('Night sky', { exact: true })).toBeVisible()
  await expect(button(page, 'Pause')).toBeVisible()
  await expect(page.locator('vite-error-overlay, script[src*="/@vite/client"]')).toHaveCount(0)
}

async function freeze(page: Page) {
  const epoch = new Date('2026-01-01T00:00:00Z')
  await page.clock.install({ time: epoch })
  await page.clock.pauseAt(new Date(epoch.getTime() + 1000))
}

async function capture(page: Page, name: string) {
  const path = test.info().outputPath(name + '.png')
  await page.screenshot({ path })
  await test.info().attach(name, { path, contentType: 'image/png' })
}

async function readFromHelp(page: Page, context: string) {
  if (!(await button(page, 'Help').isVisible())) await click(page, 'Viewing utilities')
  await click(page, 'Help')
  await page
    .getByRole('navigation', { name: 'Utilities' })
    .getByRole('button', { name: 'Current view', exact: true })
    .click()
  const reading = page.getByRole('region', { name: 'Current view', exact: true })
  await expect(reading).toBeVisible()
  await expect(reading).toContainText(context)
  return reading
}

async function guide(page: Page, name: GuideName, context: string) {
  const reading = await readFromHelp(page, context)
  const initial = await reading.innerText()
  await button(page, 'Reading guide').click()
  const dialog = page.getByRole('dialog', { name: 'Help' })
  await expect(dialog).toBeVisible()
  await checkGuideDownload(page, name)
  if (name === 'flight') {
    await click(page, 'How the model works')
    await checkCredits(page)
  }
  await click(page, 'Close help')
  await expect(dialog).toBeHidden()
  await expect(reading).toHaveText(initial, { useInnerText: true })
  await button(page, 'Close current view').click()
  await expect(button(page, name === 'observation' ? 'Viewing utilities' : 'Help')).toBeFocused()
}

test.use({ viewport: { width: 1280, height: 800 }, reducedMotion: 'reduce' })

test('Open Sky starts at the full Geminid lead-in and selects the rendered head', async ({
  page,
}) => {
  const assets: string[] = []
  page.on('response', (response) => {
    if (response.ok()) assets.push(response.url())
  })
  await freeze(page)
  await open(page)
  await expect(utc(page)).toHaveAttribute('datetime', '2026-12-14T08:01:20.000Z')
  await expect(observationTitle(page)).toHaveAccessibleDescription('Chicago · Open Sky')
  await expect(page.getByTestId('azimuth')).toHaveText('349°')
  await expect(page.getByTestId('altitude')).toHaveText('45°')
  await expect(page.getByLabel('Playback speed')).toHaveValue('1')
  await expect(page.getByLabel('Field of view', { exact: true })).toHaveValue('72')
  await page.evaluate(() => document.fonts.ready.then(() => undefined))
  // The Carbon HUD uses the system font. Keep the fallback available
  // without requiring a font request during first presentation.
  await expect(observationTitle(page)).toHaveCSS(
    'font-family',
    /-apple-system.*Helvetica Neue.*sans-serif/,
  )
  await expect(button(page, 'Dismiss navigation hint')).toBeVisible()
  await capture(page, 'opening-guidance')
  expect(assets).toEqual(expect.arrayContaining([expect.stringMatching(/catalog-hyg41-.*\.csv$/)]))
  expect(assets.some((url) => /mountain-valley|open-prairie/.test(url))).toBe(false)
  expect(assets.some((url) => url.endsWith('.woff2'))).toBe(false)
  await page.clock.fastForward(7000)
  await page.clock.fastForward(462)
  await expect(button(page, 'Dismiss navigation hint')).toHaveCount(0)
  await expect(button(page, 'Watch again')).toHaveCount(0)
  await capture(page, 'opening-geminid')
  // The reference crossing projects near Polaris at 50%, 48% of this view.
  await page.mouse.click(640, 384)
  await page.clock.resume()
  await expect(clock(page)).toHaveAttribute('aria-valuetext', '08:01:27.462 UTC')
  await expectFlightModel(page, 'empirical')
  const faces = await page.evaluate(async () =>
    (await document.fonts.load('14px "Outfit Variable"', 'Geminids')).map((face) => face.status),
  )
  expect(faces).toContain('loaded')
  expect(assets).toContainEqual(expect.stringMatching(/outfit-latin-.*\.woff2$/))
})

test('the featured replay opens the original Empirical Geminid after a neighboring flight', async ({
  page,
}) => {
  await freeze(page)
  await open(page)
  // Present both peaks, including the faint arrival that supersedes Last meteor.
  for (const delta of [7462, 375, 1163]) await page.clock.fastForward(delta)
  await expect(button(page, 'Geminids activity')).toHaveAttribute('aria-expanded', 'false')
  await expect(button(page, 'Watch again')).toBeVisible()
  await capture(page, 'featured-meteor')
  await click(page, 'Watch again')
  await page.clock.fastForward(16)
  await expect(utc(page)).toHaveAttribute('datetime', '2026-12-14T08:01:24.000Z')
  await expect(button(page, 'Pause')).toBeVisible()
  // Sample the replay during the luminous phase, then allow the wake to pass.
  await page.clock.fastForward(3200)
  await page.clock.fastForward(1800)
  await click(page, 'Geminids activity', 'Inspect featured Geminid')
  await page.clock.resume()
  await expect(clock(page)).toHaveAttribute('aria-valuetext', '08:01:27.462 UTC')
  await expectFlightModel(page, 'empirical')
  await expect(page.getByTestId('received-mag')).toHaveText('+0.82')
  await readFromHelp(page, entry)
})

test('guided Geminid, observer comparison and both contextual downloads', async ({ page }) => {
  await open(page)
  await click(page, 'Pause')
  await seekUtc(page, '2026-12-14T08:01:20.000Z')
  await click(page, 'Explore')
  await expect(button(page, 'Custom observation')).toBeInViewport({ ratio: 1 })
  await capture(page, 'explore-desktop')
  await click(page, 'Watch Geminids')
  await expect(utc(page)).toHaveAttribute('datetime', /^2026-12-14T08:01:/)
  await expect(button(page, 'Leave visit')).toBeVisible()
  await expect(page.getByTestId('azimuth')).toHaveText('349°')
  await expect(button(page, 'Pause')).toBeVisible()
  await click(page, 'Explore', 'Inspect a Geminid')
  const peak = '08:01:27.711 UTC'
  await expect(clock(page)).toHaveAttribute('aria-valuetext', peak, { timeout: 15000 })
  await expectFlightModel(page, 'thermal')
  await guide(page, 'flight', entry)
  await click(page, 'Tools', 'After flight', 'Study recovery')
  await expect(button(page, 'Play recovery')).toBeVisible()
  await click(page, 'Observer B', '+5s')
  await expect(page.getByTestId('recovery-age')).toHaveText('+5.000 s')
  await expect(button(page, 'Observer B')).toHaveAttribute('aria-pressed', 'true')
  await guide(page, 'recovery', '5.000 s after flight end')
  await capture(page, 'recovery')
  await click(page, 'Other exits')
  await expect(button(page, 'Leave example')).toHaveAccessibleDescription(/Geminids.*08:01:20/)
  await expect(button(page, 'View example sky')).toBeVisible()
  await expect(button(page, 'Continue from here')).toBeVisible()
  await capture(page, 'recovery-example-exits')
  await click(page, 'Close other exits')
  await expect(button(page, 'Other exits')).toBeFocused()
  await expect(page.getByTestId('recovery-age')).toHaveText('+5.000 s')
  await click(page, 'Back to flight')
  await expect(clock(page)).toHaveAttribute('aria-valuetext', peak)
})

test('a guided train evolves and returns to Flight without losing the selected event', async ({
  page,
}) => {
  await open(page)
  await click(page, 'Pause', 'Explore', 'Follow a persistent train')
  const age = page.getByTestId('train-age')
  await expect(age).toHaveText('+1:00', { timeout: 15000 })
  await expect(button(page, 'Play train')).toBeVisible()
  await guide(page, 'train', '60.000 s after flight end')
  await capture(page, 'train')
  await click(page, '+2m')
  await expect(age).toHaveText('+2:00')
  await click(page, 'Back to flight')
  await showFlightGraph(page)
  await expect(clock(page)).toBeVisible()
  await readFromHelp(page, entry)
})

test('terrain changes visibility without changing the selected flight instant', async ({
  page,
}) => {
  await open(page)
  await click(page, 'Pause', 'Explore', 'Compare landscapes')
  const instant = '08:03:48.871 UTC'
  await expect(clock(page)).toHaveAttribute('aria-valuetext', instant, { timeout: 15000 })
  await expect(page.getByTestId('reference')).toHaveText('Seen')
  const panorama = page.waitForResponse((response) =>
    /mountain-valley-8192-.*\.webp$/.test(response.url()),
  )
  const mask = page.waitForResponse((response) =>
    /mountain-valley-mask-.*\.png$/.test(response.url()),
  )
  await click(page, 'Mountain Valley')
  expect((await panorama).ok()).toBe(true)
  expect((await mask).ok()).toBe(true)
  await expect(page.getByTestId('reference')).toHaveText('Obscured')
  await expect(page.getByTestId('phase')).toHaveText('Occluded')
  await expect(clock(page)).toHaveAttribute('aria-valuetext', instant)
  await capture(page, 'mountain-valley')
  await click(page, 'Open Prairie')
  await expect(page.getByTestId('reference')).toHaveText('Seen')
  await expect(clock(page)).toHaveAttribute('aria-valuetext', instant)
})

test('a custom 08:00 sky produces the pinned report and restores an edited mass', async ({
  page,
}) => {
  const workers: string[] = []
  page.on('worker', (worker) => workers.push(worker.url()))
  await open(page)
  await click(page, 'Pause')
  await openObservationSettings(page)
  await page.getByLabel('Start time (UTC)').fill('08:00:00')
  // This recorded regional sighting report includes the prairie obstruction.
  await setupTab(page, 'Sky & display')
  await page.getByLabel('Landscape', { exact: true }).selectOption('open-prairie')
  await click(page, 'Restart observation')
  await openActivity(page)
  await click(page, 'All sky')
  await expect(utc(page)).toHaveAttribute('datetime', '2026-12-14T08:00:00.000Z')
  await expect(page.getByTestId('sightings').locator('dd').first()).toHaveText('1.28')
  await expect(page.getByText('All sky · 63 candidates')).toBeVisible()
  await guide(page, 'observation', '2026-12-14 08:00:00.000')
  await click(page, 'Next reference sighting')
  await expect(clock(page)).toHaveAttribute('aria-valuetext', /^08:01:27\./)
  await click(page, 'Entry', 'Edit experiment')
  const mass = page.getByRole('spinbutton', { name: 'Mass', exact: true })
  await mass.fill('321')
  await mass.press('Enter')
  await expect(button(page, 'Loop experiment')).toBeEnabled()
  await expectFlightModel(page, 'experiment')
  expect(workers).toEqual(
    expect.arrayContaining([
      expect.stringMatching(/visibility\.worker-.*\.js$/),
      expect.stringMatching(/physics\.worker-.*\.js$/),
    ]),
  )
  await click(page, 'Back to observation', 'Restore last experiment', 'Edit experiment')
  await expect(mass).toHaveValue('321')
  await expect(button(page, 'Loop experiment')).toBeEnabled()
  await expect(clock(page)).toHaveAttribute('aria-valuetext', '08:01:26.533 UTC')
  await page.getByLabel('Graph quantity').selectOption('mass')
  await showModels(page)
  await expect(button(page, 'Experiment')).toContainText('321 mg')
  await expect(button(page, 'Thermal')).toContainText('110.73 mg')
})

test('a real solver limit is recoverable with fewer mass bins', async ({ page }) => {
  await verifyFragmentLimit(page)
})

test('find Castor, center Gemini and return to the original camera', async ({ page }) => {
  await open(page)
  await click(page, 'Pause')
  await seekUtc(page, '2026-12-14T08:01:20.000Z')
  await click(page, 'Find')
  await page.getByRole('searchbox', { name: 'Search sky' }).fill('HIP 36850')
  await click(page, 'Castor', 'Center Castor', 'Show Gemini')
  await expect(page.getByRole('region', { name: 'Selected object' })).toContainText('Constellation')
  await click(page, 'Return to previous view')
  await expect(page.getByTestId('azimuth')).toHaveText('349°')
  await expect(utc(page)).toHaveAttribute('datetime', '2026-12-14T08:01:20.000Z')
})

test('the survey, lunar surface and daylight render in the public sky', async ({ page }) => {
  await open(page)
  await click(page, 'Pause')
  await waitForSurvey(page)
  const lunar = page.waitForResponse((r) => /lunar-surface-.*\.jpg$/.test(r.url()))
  await click(page, 'Explore', 'Moonlit Geminids', 'Pause')
  await seekUtc(page, '2024-12-14T08:06:00.000Z')
  expect((await lunar).ok()).toBe(true)
  await openConditions(page)
  await click(page, 'Center Moon')
  await page.getByLabel('Field of view', { exact: true }).press('Home')
  await expect(page.getByText(/Loading lunar surface|Lunar surface unavailable/)).toHaveCount(0)
  await capture(page, 'moon')
  await openObservationSettings(page)
  await page.getByLabel('Start time (UTC)').fill('17:00:00')
  await click(page, 'Start custom observation')
  await openConditions(page)
  await click(page, 'Center Sun')
  await expect(utc(page)).toHaveAttribute('datetime', '2024-12-14T17:00:00.000Z')
  expect(
    parseFloat((await page.getByTestId('zenith-sky').innerText()).replace('−', '-')),
  ).toBeLessThan(6)
})

test.describe('Touch', () => {
  test.use({ viewport: { width: 390, height: 844 }, hasTouch: true })
  async function tap(page: Page, ...names: string[]) {
    for (const name of names) await button(page, name).tap()
  }
  test('Perseid rewind reproduces the head and tap selects the guided event', async ({ page }) => {
    await freeze(page)
    await open(page)
    await tap(page, 'Pause', 'Explore')
    await expect(button(page, 'Custom observation')).toBeInViewport({ ratio: 1 })
    await capture(page, 'explore-portrait')
    await tap(page, 'Watch Perseids')
    const x = Math.round(195 + 844 * 0.005),
      y = Math.round(844 * 0.327)
    async function peak() {
      await page.clock.fastForward(16)
      await expect(utc(page)).toHaveAttribute('datetime', '2026-08-13T08:18:15.000Z')
      await page.clock.fastForward(6984)
      await expect(utc(page)).toHaveAttribute('datetime', '2026-08-13T08:18:22.000Z')
      return page.screenshot({ clip: { x: x - 24, y: y - 24, width: 48, height: 48 } })
    }
    const first = await peak()
    await capture(page, 'watch-perseids')
    await tap(page, 'Rewind 10 seconds')
    // Travel now reaches three seconds before the opening. Advance those
    // seconds before replaying the same seven-second approach.
    await page.clock.fastForward(16)
    await expect(utc(page)).toHaveAttribute('datetime', '2026-08-13T08:18:12.000Z')
    await page.clock.fastForward(2984)
    expect((await peak()).equals(first)).toBe(true)
    await page.touchscreen.tap(x, y)
    await page.clock.resume()
    await expect(clock(page)).toHaveAttribute('aria-valuetext', '08:18:22.000 UTC')
    await expect(page.getByTestId('received-mag')).toHaveText('−1.24')
    await tap(page, 'View example sky', 'Explore', 'Inspect a Perseid')
    await expect(clock(page)).toHaveAttribute('aria-valuetext', '08:18:22.000 UTC')
    await expectFlightModel(page, 'empirical')
    await showModels(page)
    await expect(button(page, 'Jump to thermal emission peak')).toBeEnabled()
    await capture(page, 'inspect-perseid')
    await page.setViewportSize({ width: 568, height: 320 })
    await tap(page, 'More')
    await expect(button(page, 'Leave example')).toBeInViewport({ ratio: 1 })
    await expect(button(page, 'Continue from here')).toBeInViewport({ ratio: 1 })
    await capture(page, 'flight-example-exits-landscape')
    await tap(page, 'Leave example')
    await expect(utc(page)).toHaveAttribute('datetime', '2026-12-14T08:01:20.000Z')
    await expect(button(page, 'Play')).toBeVisible()
  })
  test('a direct demo can visit the Milky Way and return in short landscape', async ({ page }) => {
    await open(page, '/?demo')
    await tap(page, 'Pause', 'Rewind 10 seconds', 'Forward 10 seconds')
    const elapsed = page.getByLabel('Elapsed time')
    await expect(elapsed).toHaveText('00:00:10')
    await expect(page.getByLabel('Night sky', { exact: true })).toHaveAttribute(
      'data-milky-way',
      'off',
    )
    await tap(page, 'Explore', 'View the Milky Way')
    await waitForSurvey(page)
    await expect(utc(page)).toHaveAttribute('datetime', /^2026-07-14T00:00:/)
    await page.setViewportSize({ width: 844, height: 390 })
    await expect(button(page, 'More')).toBeInViewport()
    await capture(page, 'landscape-milky-way')
    await tap(page, 'Leave visit')
    await expect(button(page, 'Observation settings')).toContainText('Demo shower')
    await expect(elapsed).toHaveText('00:00:10')
    await expect(button(page, 'Play')).toBeVisible()
  })

  test('editing a real fragmentation limit preserves focus and the portrait sheet', async ({
    page,
  }) => {
    await verifyFragmentLimit(page)
  })
  for (const layout of ['portrait', 'landscape'] as const) {
    test(
      'Thermal failure and retry preserve focus and restore the ' + layout + ' layout',
      async ({ page }) => {
        await verifyThermalLayout(page, layout)
      },
    )
  }
})
