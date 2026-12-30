import { openObservationSettings, chooseShower } from '../e2e/setupRoutes'
import { expect, test, type Page } from '../tools/release/browser'
import { scanAccessibility } from '../tools/release/accessibility'
import { checkGuideRecovery } from '../tools/release/guideRecovery'
import { checkCredits, checkGuideDownload } from '../tools/release/downloads'
import { nameSky, openSky as openSavedSky } from '../e2e/fixtures/workspaceRows'
import { openSubject, seekUtc } from '../e2e/observationRoutes'
import { showModels, waitForSurvey } from '../e2e/tools'

const button = (page: Page, name: string) => page.getByRole('button', { name, exact: true })
const clock = (page: Page) => page.getByLabel('Flight time', { exact: true })
async function click(page: Page, ...names: string[]) {
  for (const name of names) await button(page, name).click()
}
async function start(page: Page, demo = false) {
  await page.goto(demo ? './?demo' : './')
  expect(new URL(page.url()).pathname).toBe('/Emberwane/')
  await expect(page).toHaveTitle('Emberwane · Explore the Sky')
  await expect(button(page, 'Pause')).toBeVisible({ timeout: 20000 })
  await click(page, 'Pause')
  if (demo) await click(page, 'Rewind 10 seconds')
  else await seekUtc(page, '2026-12-14T08:01:20.000Z')
}

test.use({ viewport: { width: 1280, height: 800 } })
test('the mounted Geminids load both workers, credits, guides and all science workspaces', async ({
  page,
}) => {
  test.setTimeout(90000)
  await start(page)
  await waitForSurvey(page)
  await scanAccessibility(page, 'Pages opening')
  await expect(page.getByLabel('Simulation UTC')).toHaveAttribute(
    'datetime',
    '2026-12-14T08:01:20.000Z',
  )
  await click(page, 'Viewing utilities', 'Help')
  await scanAccessibility(page, 'Pages Help')
  await checkGuideDownload(page, 'observation')
  await click(page, 'How the model works')
  await checkCredits(page)
  await click(page, 'Close help', 'Geminids activity', 'All sky')
  await expect(page.getByTestId('sightings').locator('dd').first()).toHaveText('1.42', {
    timeout: 20000,
  })
  await click(page, 'Inspect featured Geminid')
  await expect(clock(page)).toHaveAttribute('aria-valuetext', '08:01:27.462 UTC')
  await showModels(page)
  await expect(button(page, 'Jump to thermal emission peak')).toBeEnabled({ timeout: 20000 })
  await click(page, 'Jump to thermal emission peak', 'Watch')
  await expect(clock(page)).toHaveAttribute('aria-valuetext', '08:01:27.711 UTC')
  await click(page, 'Help')
  await checkGuideDownload(page, 'flight')
  await click(page, 'Close help', 'Tools', 'After flight', 'Study recovery')
  await expect(button(page, 'Play recovery')).toBeVisible({ timeout: 20000 })
  await click(page, 'Help')
  await checkGuideDownload(page, 'recovery')
  await click(
    page,
    'Close help',
    'Back to flight',
    'Tools',
    'After flight',
    'Simulate persistent train',
  )
  await expect(button(page, 'Play train')).toBeVisible({ timeout: 20000 })
  await click(page, 'Help')
  await checkGuideDownload(page, 'train')
  await click(page, 'Close help', 'Back to flight', 'Back to observation')
  await expect(button(page, 'Play')).toBeVisible()
})

test('the mounted Linked Strip returns from Library to the rehearsal and then to the held sky', async ({
  page,
}) => {
  test.setTimeout(90000)
  await start(page)
  await click(page, 'Explore', 'Winter’s Last Light')
  await expect(page.getByRole('dialog')).toHaveCount(0, { timeout: 20000 })
  await click(page, 'Pause')
  await seekUtc(page, '2026-12-14T08:01:20.000Z')
  const live = page.getByLabel('Simulation UTC', { exact: true })
  await expect(live).toHaveAttribute('datetime', '2026-12-14T08:01:20.000Z')
  await click(page, 'Viewing utilities', 'Scenario')
  const preview = page.getByRole('slider', { name: 'Preview position' })
  const opening = page.getByRole('textbox', { name: 'Seconds from start' })
  const strip = page.getByRole('group', { name: 'Event sequence' })
  const last = strip.getByRole('button', { name: /^Go to Last light/ })
  await expect(strip.locator('img')).toHaveCount(3, { timeout: 20000 })
  await strip.getByRole('button', { name: /^Go to Through the veil/ }).click()
  await click(page, 'Edit opening')
  await expect(button(page, 'Play preview')).toBeEnabled({ timeout: 20000 })
  await opening.fill('2')
  await last.press('Enter')
  // Last light peaks at +19.564 s, 17.564 s into this rehearsal.
  await expect(preview).toHaveValue('17564')
  await click(page, 'Attach timeline', 'Fold panel')
  await expect(last).toHaveAttribute('aria-pressed', 'true')
  await expect(preview).toBeInViewport()
  await click(page, 'Go to Library')
  await expect(strip).toBeHidden()
  await click(page, 'Go to Opening')
  await expect(button(page, 'Play preview')).toBeEnabled({ timeout: 20000 })
  await expect(page.getByRole('heading', { name: 'Edit opening' })).toBeFocused()
  await expect(button(page, 'Detach timeline')).toBeVisible()
  await expect(opening).toHaveValue('2')
  await expect(preview).toHaveValue('17564')
  await expect(last).toHaveAttribute('aria-pressed', 'true')
  await click(page, 'Cancel', 'Live sky')
  await expect(page.getByRole('article', { name: 'Selected authored meteor' })).toContainText(
    'Last light',
  )
  await expect(live).toHaveAttribute('datetime', '2026-12-14T08:01:20.000Z')
  await expect(button(page, 'Play')).toBeVisible()
  expect(new URL(page.url()).pathname).toBe('/Emberwane/')
})

test('Pages loads the cloud editor and renderer and reopens a saved clearing', async ({ page }) => {
  // On a software renderer, each fresh WebGL context needs time to compile
  // the cloud shaders. Reloading creates a second cold context.
  const firstCloudDraw = 60_000
  test.setTimeout(2 * firstCloudDraw + 60_000)
  const assets = new Set<string>()
  page.on('response', (response) => {
    const path = new URL(response.url()).pathname
    const file = /^\/Emberwane\/assets\/(.+)-[\w-]{8}(\.(?:js|css))$/.exec(path)
    if (response.ok() && file) assets.add(file[1]! + file[2]!)
  })
  const name = 'A gap over the prairie'
  const preset = page.getByLabel('Cloud preset', { exact: true })
  const clearing = page
    .getByRole('group', { name: 'Saved placements' })
    .getByRole('button', { name: /Clearing 1/ })

  await start(page)
  await waitForSurvey(page)
  await openSubject(page, 'Atmosphere')
  expect(assets).not.toContain('productionLayer.js')
  expect(assets).not.toContain('flashes.js')
  await page.getByRole('checkbox', { name: 'Clouds', exact: true }).check()
  await expect(preset).toHaveValue('scattered', { timeout: firstCloudDraw })
  await click(page, 'Edit clouds', 'Placements', 'Clear a gap', 'Place')
  await expect(clearing).toContainText('Pinned')
  for (const asset of ['productionLayer.js', 'flashes.js', 'CloudEditor.js', 'CloudEditor.css'])
    expect(assets).toContain(asset)

  await click(page, 'Close sky controls', 'Explore', 'Save current sky')
  await nameSky(page, name)
  await page.reload()
  await click(page, 'Pause')
  await openSavedSky(page, name, firstCloudDraw)
  await openSubject(page, 'Atmosphere')
  await expect(preset).toHaveValue('scattered')
  await click(page, 'Edit clouds', 'Placements')
  await expect(clearing).toContainText('Pinned')
})

test('an unavailable Pages guide offers a fresh tab at the same mount and a safe retry', async ({
  page,
}) => {
  test.setTimeout(60000)
  await checkGuideRecovery(page)
})

test.describe('mobile Pages navigation', () => {
  test.use({ viewport: { width: 390, height: 844 }, hasTouch: true })
  test('a custom Perseid sky starts at the selected year’s peak under the project path', async ({
    page,
  }) => {
    await start(page)
    await openObservationSettings(page, 'tap')
    const settings = page.getByRole('dialog', { name: 'Observation settings' })
    await chooseShower(page, 'PER')
    await expect(settings).toContainText('Out of season')
    await button(page, 'Use peak date').tap()
    await expect(settings.getByLabel('Start date (UTC)')).toHaveValue('2026-08-13')
    await expect(settings.getByLabel('Start time (UTC)')).toHaveValue('08:01:20')
    await button(page, 'Restart observation').tap()
    await expect(settings).toBeHidden()
    await expect(button(page, 'Perseids activity')).toBeVisible()
    await expect(page.getByLabel('Simulation UTC')).toHaveAttribute(
      'datetime',
      '2026-08-13T08:01:20.000Z',
    )
    await expect(button(page, 'Play')).toBeVisible()
    expect(new URL(page.url()).pathname).toBe('/Emberwane/')
  })

  test('a direct demo can inspect a Perseid and restore the paused demo', async ({ page }) => {
    test.setTimeout(60000)
    await start(page, true)
    const time = page.getByLabel('Elapsed time')
    await button(page, 'Forward 10 seconds').tap()
    await expect(time).toHaveText('00:00:10')
    for (const name of [
      'Explore',
      'Watch Perseids',
      'Pause',
      'Perseids activity',
      'Inspect featured Perseid',
    ])
      await button(page, name).tap()
    await expect(clock(page)).toHaveAttribute('aria-valuetext', '08:18:22.000 UTC')
    await showModels(page)
    await expect(button(page, 'Jump to thermal emission peak')).toBeEnabled({ timeout: 20000 })
    await button(page, 'Jump to thermal emission peak').tap()
    await button(page, 'Watch').tap()
    await expect(clock(page)).toHaveAttribute('aria-valuetext', '08:18:22.207 UTC')
    await click(page, 'More', 'Help', 'How the model works')
    await checkCredits(page)
    await click(page, 'Close help', 'More', 'Leave example')
    await expect(time).toHaveText('00:00:10')
    await expect(button(page, 'Play')).toBeVisible()
  })
})
