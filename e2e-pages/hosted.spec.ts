import { openObservationSettings, chooseShower } from '../e2e/setupRoutes'
import { expect, test, type Page } from '../tools/release/browser'
import { scanAccessibility } from '../tools/release/accessibility'
import { checkGuideRecovery } from '../tools/release/guideRecovery'
import { checkCredits, checkGuideDownload } from '../tools/release/downloads'
import { nameSky, openSky as openSavedSky } from '../e2e/fixtures/workspaceRows'
import { seekUtc } from '../e2e/observationRoutes'
import { waitForSurvey } from '../e2e/tools'

const button = (page: Page, name: string) => page.getByRole('button', { name, exact: true })
const cursor = (page: Page) => page.getByRole('slider', { name: 'Meteor replay cursor' })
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
test('the mounted sky loads both workers, credits, all guides and the original Geminid replay', async ({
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
  await click(page, 'All guides')
  for (const guide of ['flight', 'recovery', 'train'] as const)
    await checkGuideDownload(page, guide)
  await click(page, 'How the model works')
  await checkCredits(page)
  await click(page, 'Close help', 'Meteor activity')
  // The all-sky report exercises the visibility worker without the former
  // reference-observer UI. The fireball visit requires the physics worker.
  await expect(page.getByRole('button', { name: /Brightest this minute/ })).toContainText(
    '0.82 mag',
    { timeout: 20000 },
  )
  await click(page, 'Close meteor activity', 'Sky', 'Replay')
  await expect(cursor(page)).toHaveAttribute('max', '300')
  await expect(cursor(page)).toHaveAttribute('aria-valuetext', /received magnitude .*0.82/)
  await scanAccessibility(page, 'Pages meteor replay')
  await click(page, 'Back to observation', 'Explore', 'Explore a fireball')
  await expect(page.getByRole('region', { name: 'Meteor replay' })).toContainText(
    'hypothetical fireball',
    { timeout: 20000 },
  )
  await click(page, 'Replay options', 'Leave example')
  await expect(page.getByLabel('Simulation UTC')).toHaveAttribute(
    'datetime',
    '2026-12-14T08:01:20.000Z',
  )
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
  // Library uses the Essentials rail. Settings restores the full workspace
  // navigation without discarding the parked opening draft.
  await openObservationSettings(page)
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
  const firstCloudDraw = 120_000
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
  await click(page, 'Sky', 'Environment')
  expect(assets).not.toContain('productionLayer.js')
  expect(assets).not.toContain('flashes.js')
  await page.getByRole('checkbox', { name: 'Clouds', exact: true }).check()
  await expect(preset).toHaveValue('scattered', { timeout: firstCloudDraw })
  await click(page, 'Edit clouds', 'Placements', 'Clear a gap', 'Place')
  await expect(clearing).toContainText('Pinned', { timeout: firstCloudDraw })
  for (const asset of ['productionLayer.js', 'flashes.js', 'CloudEditor.js', 'CloudEditor.css'])
    expect(assets).toContain(asset)

  await click(page, 'Close sky controls', 'Explore', 'Save current sky')
  await nameSky(page, name)
  await page.reload()
  await click(page, 'Pause')
  await openSavedSky(page, name, firstCloudDraw)
  await click(page, 'Sky', 'Environment')
  await expect(preset).toHaveValue('scattered')
  await click(page, 'Edit clouds', 'Placements')
  await expect(clearing).toContainText('Pinned', { timeout: firstCloudDraw })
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
    await expect(settings).toContainText('No generated Perseids at this start.')
    await button(page, 'Use peak date').tap()
    await expect(settings.getByLabel('Start date (UTC)')).toHaveValue('2026-08-13')
    await expect(settings.getByLabel('Start time (UTC)')).toHaveValue('08:01:20')
    await button(page, 'Restart observation').tap()
    await expect(settings).toBeHidden()
    await button(page, 'Sky').tap()
    await expect(page.getByRole('region', { name: 'Highlights' })).toContainText('Perseids')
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
    for (const name of ['Explore', 'Watch Perseids', 'Pause', 'Sky', 'Replay'])
      await button(page, name).tap()
    await expect(cursor(page)).toHaveAttribute('max', '452')
    await expect(cursor(page)).toHaveValue('344')
    await expect(cursor(page)).toHaveAttribute('aria-valuetext', /negative 1.24/)
    await click(page, 'Viewing utilities', 'Help', 'How the model works')
    await checkCredits(page)
    await click(page, 'Close help', 'Replay options', 'Leave example')
    await expect(time).toHaveText('00:00:10')
    await expect(button(page, 'Play')).toBeVisible()
  })
})
