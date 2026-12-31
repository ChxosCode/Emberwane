import { expect, test, type Page } from '../tools/release/browser'
import { scanAccessibility } from '../tools/release/accessibility'
import { checkGuideRecovery } from '../tools/release/guideRecovery'
import { checkCredits, checkGuideDownload } from '../tools/release/downloads'
import { seekUtc } from '../e2e/observationRoutes'
import { waitForSurvey } from '../e2e/tools'

const button = (page: Page, name: string) => page.getByRole('button', { name, exact: true })
const cursor = (page: Page) => page.getByRole('slider', { name: 'Meteor replay cursor' })
async function click(page: Page, ...names: string[]) {
  for (const name of names) await button(page, name).click()
}
const spring = '2026-04-07T03:14:10.731Z'
const winter = '2026-12-14T08:01:20.000Z'
const utc = (page: Page) => page.getByLabel('Simulation UTC', { exact: true })
const dialog = (page: Page, name: string) => page.getByRole('dialog', { name, exact: true })
async function start(page: Page, demo = false) {
  if (!demo) {
    await page.clock.install({ time: new Date(Date.parse(spring) - 1000) })
    await page.clock.pauseAt(new Date(spring))
  }
  await page.goto(demo ? './?demo' : './')
  expect(new URL(page.url()).pathname).toBe('/Emberwane/')
  await expect(page).toHaveTitle('Emberwane · Explore the Sky')
  await expect(button(page, 'Pause')).toBeVisible({ timeout: 20000 })
  await click(page, 'Pause')
  if (demo) return click(page, 'Rewind 10 seconds')
  await expect(utc(page)).toHaveAttribute('datetime', spring)
  await expect(button(page, 'Change location')).toContainText('Chicago')
  await expect(button(page, 'Change time')).toContainText('22:14:10')
  await page.clock.resume()
}

async function save(page: Page, name: string, autoplay = false) {
  await click(page, 'Save observation')
  const form = dialog(page, 'Save observation')
  await form.getByRole('textbox', { name: 'Observation name' }).fill(name)
  const play = form.getByRole('switch', { name: 'Play on open' })
  await expect(play).toHaveAttribute('aria-checked', 'false')
  if (autoplay) await play.click()
  await form.getByRole('button', { name: 'Save observation', exact: true }).click()
  await expect(form).toBeHidden({ timeout: 20000 })
}

test.use({ viewport: { width: 1280, height: 800 } })
test('the mounted sky loads both workers, credits, all guides and the original Geminid replay', async ({
  page,
}) => {
  test.setTimeout(90000)
  await start(page)
  await waitForSurvey(page)
  await scanAccessibility(page, 'Pages opening')
  await expect(page.getByTestId('azimuth')).toHaveText('000°')
  await click(page, 'Viewing utilities', 'Help')
  await scanAccessibility(page, 'Pages Help')
  await checkGuideDownload(page, 'observation')
  await click(page, 'All guides')
  for (const guide of ['flight', 'recovery', 'train'] as const)
    await checkGuideDownload(page, guide)
  await click(page, 'How the model works')
  await checkCredits(page)
  await click(page, 'Close help', 'Explore', 'Guided examples', 'Watch Geminids')
  await expect(button(page, 'Leave visit')).toBeVisible()
  await click(page, 'Pause')
  await seekUtc(page, winter)
  await click(page, 'Meteor activity')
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
  await click(page, 'Back to observation', 'Explore', 'Guided examples', 'Explore a fireball')
  await expect(page.getByRole('region', { name: 'Meteor replay' })).toContainText(
    'hypothetical fireball',
    { timeout: 20000 },
  )
  await click(page, 'Replay options', 'Leave example')
  await expect(utc(page)).toHaveAttribute('datetime', spring)
  await expect(button(page, 'Play')).toBeVisible()
})

test('Pages browses saved photos, returns to the held sky and opens the chosen observation', async ({
  page,
}) => {
  test.setTimeout(90000)
  await start(page)
  await click(page, 'Explore', 'Guided examples', 'Winter’s Last Light')
  await expect(button(page, 'Leave visit')).toBeVisible({ timeout: 20000 })
  await click(page, 'Pause')
  await seekUtc(page, winter)
  await save(page, 'Last light')
  await click(page, 'Leave visit')
  await expect(utc(page)).toHaveAttribute('datetime', spring)
  await save(page, 'April sky', true)

  await click(page, 'More', 'Library')
  const library = dialog(page, 'Library')
  await expect(library.locator('.photo-main img')).toHaveCount(2, { timeout: 20000 })
  await scanAccessibility(page, 'Pages saved observations')
  const card = library.getByRole('button', { name: /^Preview Last light/ })
  await card.click()
  const dock = dialog(page, 'Saved sky preview')
  await expect(button(page, 'Open paused')).toBeEnabled({ timeout: 20000 })
  await click(page, 'Browse', 'Next saved sky')
  await expect(dock).toContainText('April sky')
  await expect(button(page, 'Open & play')).toBeEnabled({ timeout: 20000 })
  await scanAccessibility(page, 'Pages saved sky preview')
  await click(page, 'Library', 'Close library')
  await expect(utc(page)).toHaveAttribute('datetime', spring)
  await expect(button(page, 'Play')).toBeVisible()

  await click(page, 'More', 'Library')
  await card.click()
  await click(page, 'Open paused')
  await expect(utc(page)).toHaveAttribute('datetime', winter, { timeout: 20000 })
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
  const name = 'A gap over Chicago'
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

  await click(page, 'Close sky controls')
  await save(page, name)
  await page.reload()
  await click(page, 'Pause', 'More', 'Library')
  await dialog(page, 'Library')
    .getByRole('button', { name: 'Preview ' + name })
    .click()
  await expect(button(page, 'Open paused')).toBeEnabled({ timeout: firstCloudDraw })
  await click(page, 'Open paused')
  await expect(utc(page)).toHaveAttribute('datetime', spring, { timeout: firstCloudDraw })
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
  test('the mobile clock reaches Perseid season under the project path', async ({ page }) => {
    await start(page)
    await button(page, 'Sky').tap()
    await expect(page.getByText('Between supported showers', { exact: true })).toBeVisible()
    await button(page, 'Close sky controls').tap()
    await seekUtc(page, '2026-08-13T08:01:20.000Z')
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
