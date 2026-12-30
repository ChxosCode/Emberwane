import { openObservationSettings, setupTab } from './setupRoutes'
import { openActivity, openConditions, openSubject } from './observationRoutes'
import { expect, test, type Page } from '../tools/release/browser'
import { flightPreview, showModels, openTool, waitForSurvey } from './tools'

function button(page: Page, name: string) {
  return page.getByRole('button', { name, exact: true })
}

async function sky(page: Page, date = '2026-12-14', time = '08:00:00') {
  await page.goto('/')
  await button(page, 'Pause').click()
  await openObservationSettings(page)
  await page.getByLabel('Start date (UTC)').fill(date)
  await page.getByLabel('Start time (UTC)').fill(time)
  await setupTab(page, 'Meteors')
  await page.getByLabel('Show Geminid flights').check()
  await button(page, 'Restart observation').click()
  await openActivity(page)
}

async function centerPixels(page: Page) {
  await waitForSurvey(page)
  await page.evaluate(
    () =>
      new Promise<void>((done) => requestAnimationFrame(() => requestAnimationFrame(() => done()))),
  )
  const { x, y } = (await page.locator('.workspace').isVisible())
    ? await flightPreview(page)
    : { x: 640, y: 360 }
  return page.screenshot({ clip: { x: x - 145, y: y - 140, width: 290, height: 280 } })
}
test.afterEach(async ({ page }) => {
  expect(await page.pageErrors()).toEqual([])
  expect(
    (await page.consoleMessages()).filter((m) => m.type() === 'error').map((m) => m.text()),
  ).toEqual([])
})

test('the opening minute separates local crossings, possible detections and fixed-field reports', async ({
  page,
}) => {
  await page.goto('/')
  for (const name of ['Pause', 'Rewind 10 seconds', 'Geminids activity'])
    await button(page, name).click()
  await expect(page.getByLabel('Simulation UTC')).toHaveAttribute(
    'datetime',
    '2026-12-14T08:01:20.000Z',
  )
  await expect(page.getByText('24 entries · 150 km radius')).toBeVisible()
  await expect(
    page.getByRole('button', { name: 'Inspect nearest timeline entry' }),
  ).toHaveAccessibleDescription(/atmospheric entries at 120 km altitude/)
  await button(page, 'All sky').click()
  const report = page.getByRole('group', { name: 'All sky timeline' })
  await expect(report.getByText('All sky · 73 candidates')).toBeVisible()
  await expect(report.getByText('North · 0° AZ · 50° ALT · 52.5° radius')).toBeVisible()
  const counts = report.getByTestId('sightings')
  await expect(counts.locator('dt')).toHaveText(['Expected detections', 'Simulated detections'])
  await expect(counts.locator('dd')).toHaveText(['1.42', '1'])
  await expect(button(page, 'Inspect nearest candidate')).toHaveAccessibleDescription(
    /emission peaks.*best contrast/,
  )
  await report.getByText('How to read this minute').click()
  await expect(report.getByText(/observer seed determines/)).toBeVisible()
  await expect(report.getByText(/Sighting uses best contrast/)).toBeVisible()
})

test('all-sky candidates include distant flights and reference sightings across minute boundaries', async ({
  page,
}) => {
  await sky(page)
  const click = (name: string) => button(page, name).click()
  const status = page.getByTestId('sightings')
  await click('All sky')
  await expect(status.locator('dd')).toHaveText(['1.28', '0'])
  await expect(page.getByText('All sky · 63 candidates')).toBeVisible()
  await expect(page.getByText(/reference observer reported no meteors/)).toBeVisible()
  await click('Previous candidate')
  await expect(page.getByText('Reached the start of the observation.')).toBeVisible()
  await click('Brightest received')
  await expect(page.getByTestId('received-mag')).toHaveText('+1.73')
  await expect(page.getByTestId('reference')).toHaveText('Outside field')
  await openTool(page, 'Overview')
  await click('Flight data')
  await expect(page.getByText('276.8 km')).toBeVisible()
  await click('Observation')
  await click('Watch')
  await click('Next reference sighting')
  await expect(page.getByTestId('reference')).toHaveText('Seen')
  const flight = page.getByLabel('Flight time')
  await expect(flight).toHaveAttribute('aria-valuetext', /^08:01:27\./)
  const firstSeen = await flight.getAttribute('aria-valuetext')
  await click('Previous candidate')
  await expect(flight).not.toHaveAttribute('aria-valuetext', firstSeen!)
  await click('Next candidate')
  await expect(page.getByTestId('reference')).toHaveText('Seen')
  await click('Continue from here')
  await click('Previous minute')
  await expect(status.locator('dd')).toHaveText(['1.28', '0'])
  await page.keyboard.press('ArrowRight')
  await openSubject(page, 'Meteors')
  await click('Enhanced')
  await expect(button(page, 'Enhanced')).toHaveAccessibleDescription(/40× display gain/)
  await expect(button(page, 'Enhanced')).toHaveAttribute('aria-pressed', 'true')
  await page.getByLabel('Field of view').press('ArrowLeft')
  await expect(status.locator('dd')).toHaveText(['1.28', '0'])
  await click('Most detectable')
  await expect(page.getByTestId('detect')).toHaveText(/%/)
})

test('changing sky brightness and transmission preserves the selected flight and exact replay', async ({
  page,
}) => {
  await sky(page)
  const click = (name: string) => button(page, name).click()
  await click('Brightest geometric peak')
  const received = page.getByTestId('received-mag')
  const detect = page.getByTestId('detect')
  await expect(received).toHaveText('+3.54')
  await showModels(page)
  await expect(button(page, 'Classical')).toBeEnabled()
  await click('Watch')
  // Compare WebGL light without subpixel antialiasing of the SVG path.
  await click('Flight paths')
  const atPeak = await centerPixels(page)
  const before = parseFloat(await detect.innerText())
  await click('Observing conditions')
  await expect(page.getByTestId('zenith-sky')).toHaveText('21.70')
  await expect(page.getByTestId('zenith-limit')).toHaveText('6.52')
  await page.getByLabel('Sky brightness preset', { exact: true }).selectOption({ label: 'Urban' })
  await expect(page.getByTestId('zenith-sky')).toHaveText('17.00')
  expect(parseFloat(await detect.innerText())).toBeLessThan(before)
  await expect(received).toHaveText('+3.54')
  expect((await centerPixels(page)).equals(atPeak)).toBe(false)
  await page.getByLabel('Atmospheric clarity').selectOption({ label: 'Hazy' })
  await expect(received).toHaveText('+3.94')
  await expect(page.getByTestId('apparent-mag')).toHaveText('+3.22')
  await click('Reset conditions')
  await page.getByLabel('Manual stellar limit').check()
  await page.getByRole('slider', { name: 'Stellar limit' }).press('Home')
  await expect(detect).toHaveText('0.00%')
  await page.getByLabel('Observer seed').fill('436')
  await page.getByLabel('Observer seed').press('Enter')
  await page.getByLabel('Field azimuth').press('End')
  expect((await centerPixels(page)).equals(atPeak)).toBe(true)
  await click('Reset conditions')
  await click('Entry')
  await click('Emission peak')
  await expect(page.getByLabel('Flight time')).toHaveAttribute('aria-valuetext', '08:00:17.848 UTC')
  expect((await centerPixels(page)).equals(atPeak)).toBe(true)
})

test('moonlight and daylight overrides restore the same astronomical sky', async ({ page }) => {
  await sky(page, '2024-12-14')
  await openConditions(page)
  await button(page, 'Center Moon').click()
  const skyMag = page.getByTestId('zenith-sky')
  await expect(skyMag).toHaveText('18.52')
  const moon = await centerPixels(page)
  await page.getByLabel('Moonlight', { exact: true }).uncheck()
  await expect(skyMag).toHaveText('21.70')
  expect((await centerPixels(page)).equals(moon)).toBe(false)
  await page.getByLabel('Moonlight', { exact: true }).check()
  expect((await centerPixels(page)).equals(moon)).toBe(true)
  await page.keyboard.press('m')
  await page.getByLabel('Start time (UTC)').fill('17:00:00')
  await button(page, 'Restart observation').click()
  await button(page, 'Discard and continue').click()
  await expect(page.getByLabel('Simulation UTC')).toHaveAttribute(
    'datetime',
    '2024-12-14T17:00:00.000Z',
  )
  await openConditions(page)
  await button(page, 'Center Sun').click()
  expect(parseFloat((await skyMag.innerText()).replace('−', '-'))).toBeLessThan(6)
  const day = await centerPixels(page)
  await page.getByLabel('Sunlight', { exact: true }).uncheck()
  await expect(
    page.getByRole('group', { name: 'Sky conditions' }).getByText('Forced night'),
  ).toBeVisible()
  expect((await centerPixels(page)).equals(day)).toBe(false)
  await page.getByLabel('Sunlight', { exact: true }).check()
  expect((await centerPixels(page)).equals(day)).toBe(true)
})

test('a changed seed, mass filter or manual limit refreshes the worker while paused', async ({
  page,
}) => {
  await sky(page)
  await button(page, 'All sky').click()
  const summary = page.getByTestId('sightings')
  await expect(summary.locator('dd').first()).toHaveText('1.28')
  await page.getByLabel('Simulation seed').fill('0')
  await page.getByLabel('Simulation seed').press('Enter')
  await expect(summary.locator('dd').first()).not.toHaveText('1.28')
  await page.getByLabel('Simulation seed').fill('837294')
  await page.getByLabel('Simulation seed').press('Enter')
  await expect(summary.locator('dd').first()).toHaveText('1.28')
  await page.getByLabel('Min. mass').selectOption('1000')
  await expect(summary.locator('dd').first()).toHaveText('0.03')
  await page.getByLabel('Min. mass').selectOption('0.2')
  await openConditions(page)
  await page.getByLabel('Manual stellar limit').check()
  await page.getByRole('slider', { name: 'Stellar limit' }).press('Home')
  await expect(
    page.getByText(/Light reached this site, but no flight cleared the detection threshold/),
  ).toBeVisible()
  await expect(button(page, 'Brightest received')).toBeEnabled()
  await expect(button(page, 'Most detectable')).toBeDisabled()
  await button(page, 'Reset conditions').click()
  await expect(summary.locator('dd').first()).toHaveText('1.28')
  await page.getByLabel('Playback speed').selectOption('3600')
  await button(page, 'Play').click()
  await expect(page.getByText(/Pause or slow/)).toBeVisible()
  await button(page, 'Pause').click()
  await expect(summary).toBeVisible()
})

test.describe('touch visibility controls', () => {
  test.use({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true })
  test('switches from timeline to conditions and back while inspecting the same flight', async ({
    page,
  }) => {
    await sky(page)
    await button(page, 'All sky').tap()
    await button(page, 'Brightest received').tap()
    await expect(page.getByTestId('received-mag')).toHaveText('+1.73')
    // The graph follows its own control when switching between Watch and conditions.
    const expand = button(page, 'Graph')
    await expect(expand).toHaveAttribute('aria-pressed', 'false')
    await expand.tap()
    await expect(expand).toHaveAttribute('aria-pressed', 'true')
    await button(page, 'Observing conditions').tap()
    await page.getByLabel('Atmospheric clarity').selectOption({ label: 'Hazy' })
    await button(page, 'Done').tap()
    await expect(expand).toHaveAttribute('aria-pressed', 'true')
    await expand.tap()
    await expect(expand).toHaveAttribute('aria-pressed', 'false')
    await expect(page.getByTestId('received-mag')).toHaveText('+2.64')
    await expect(page.getByLabel('Flight time')).toHaveAttribute('aria-valuetext', /^08:00:51\./)
  })
})
