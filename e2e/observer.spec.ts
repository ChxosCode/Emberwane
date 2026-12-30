import { openObservationSettings, setupTab } from './setupRoutes'
import { expect, test, type Page } from '../tools/release/browser'
import { openActivity, openSubject } from './observationRoutes'
import { waitForSurvey } from './tools'

async function skyFrame(page: Page) {
  // HUD updates precede the WebGL draw. Let the browser present the new frame,
  // then compare only the sky, within one session on the same graphics driver.
  await page.evaluate(
    () =>
      new Promise<void>((resolve) => {
        requestAnimationFrame(() => requestAnimationFrame(() => resolve()))
      }),
  )
  return page.screenshot({ clip: { x: 100, y: 120, width: 1080, height: 480 } })
}

test.beforeEach(async ({ page }) => {
  await page.goto('/?demo')
  await expect(page).toHaveTitle(/Emberwane/)
  await expect(page.getByLabel('Night sky', { exact: true })).toBeVisible()
  await expect(page.getByRole('button', { name: 'Pause', exact: true })).toBeVisible()
})

test.afterEach(async ({ page }) => {
  expect(await page.pageErrors()).toEqual([])
  const errors = (await page.consoleMessages()).filter((message) => message.type() === 'error')
  expect(errors.map((message) => message.text())).toEqual([])
})

test('rewinding restores the exact rendered sky while paused', async ({ page }) => {
  const clock = page.getByLabel('Elapsed time', { exact: true })
  await expect(clock).toHaveText(/^\d{2}:\d{2}:\d{2}$/)
  await expect(clock).not.toHaveText('00:00:00')
  await page.getByRole('button', { name: 'Pause', exact: true }).click()
  const play = page.getByRole('button', { name: 'Play', exact: true })
  await expect(play).toBeVisible()

  await page.keyboard.press('j')
  await expect(clock).toHaveText('00:00:00')
  const frame = await skyFrame(page)
  await page.getByRole('button', { name: 'Forward 10 seconds' }).click()
  await expect(clock).toHaveText('00:00:10')
  expect((await skyFrame(page)).equals(frame)).toBe(false)
  await page.getByRole('button', { name: 'Rewind 10 seconds' }).click()
  await expect(clock).toHaveText('00:00:00')
  expect((await skyFrame(page)).equals(frame)).toBe(true)
  await play.click()
  await expect(clock).not.toHaveText('00:00:00')
})

test('drag, toggle controls, open help and adjust the field of view', async ({ page }) => {
  const azimuth = page.getByTestId('azimuth')
  const altitude = page.getByTestId('altitude')
  await expect(azimuth).toHaveText('000°')
  await expect(altitude).toHaveText('24°')
  await page.mouse.move(640, 360)
  await page.mouse.down()
  await page.mouse.move(840, 440, { steps: 5 })
  await page.mouse.up()
  await expect(azimuth).not.toHaveText('000°')
  await expect(altitude).not.toHaveText('24°')

  const fov = page.getByRole('slider', { name: 'Field of view' })
  await page.keyboard.press('h')
  await expect(fov).toBeHidden()
  await page.keyboard.press('h')
  await expect(fov).toBeVisible()
  await page.keyboard.press('Shift+Slash')
  await expect(page.getByRole('dialog')).toBeVisible()
  await page.keyboard.press('Escape')
  await expect(page.getByRole('dialog')).toBeHidden()
  const initial = Number(await fov.inputValue())
  await fov.press('ArrowLeft')
  await expect(fov).toHaveValue(String(initial - 1))
  await page.getByRole('button', { name: 'Reset view' }).click()
  await expect(fov).toHaveValue(String(initial))
  await expect(azimuth).toHaveText('000°')
  await expect(altitude).toHaveText('24°')
})

test('a meteor behind the observer can be recovered after turning and rewinding', async ({
  page,
}) => {
  await page.keyboard.press('Space')
  await page.keyboard.press('j')
  const heading = page.getByTestId('azimuth')
  const lookSouth = async () => {
    for (let i = 0; i < 12; i++) await page.keyboard.press('Shift+ArrowRight')
    await expect(heading).toHaveText('180°')
  }
  await lookSouth()
  const opening = await skyFrame(page)

  await page.keyboard.press('r')
  await expect(heading).toHaveText('000°')
  await page.keyboard.press('l')
  await expect(page.getByLabel('Elapsed time', { exact: true })).toHaveText('00:00:10')
  await lookSouth()
  expect((await skyFrame(page)).equals(opening)).toBe(false)
  await page.keyboard.press('j')
  await expect(page.getByLabel('Elapsed time', { exact: true })).toHaveText('00:00:00')
  expect((await skyFrame(page)).equals(opening)).toBe(true)
})

test('fullscreen and playback speed work without losing the controls', async ({ page }) => {
  await page.getByRole('button', { name: 'Fullscreen', exact: true }).click()
  await expect.poll(() => page.evaluate(() => !!document.fullscreenElement)).toBe(true)
  await page.getByRole('button', { name: 'Exit fullscreen' }).click()
  await expect.poll(() => page.evaluate(() => !!document.fullscreenElement)).toBe(false)
  const speed = page.getByRole('combobox', { name: 'Playback speed' })
  await speed.selectOption('10')
  await expect(speed).toHaveValue('10')
  await page.getByRole('button', { name: 'Hide controls' }).click()
  await page.getByLabel('Night sky', { exact: true }).click()
  await expect(speed).toBeVisible()
})

test.describe('portrait phone', () => {
  test.use({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true })

  test('fills the screen and keeps playback and zoom accessible', async ({ page }) => {
    const canvas = page.getByLabel('Night sky', { exact: true })
    expect(await canvas.boundingBox()).toEqual({ x: 0, y: 0, width: 390, height: 844 })
    await expect(page.getByRole('slider', { name: 'Field of view' })).toBeInViewport({ ratio: 1 })
    await page.getByRole('button', { name: 'Pause', exact: true }).tap()
    await expect(page.getByRole('button', { name: 'Play', exact: true })).toBeInViewport({
      ratio: 1,
    })
  })
})

test('the UTC map locates the radiant, rewinds Earth rotation and restores the parked demo', async ({
  page,
}) => {
  await page.keyboard.press('Space')
  await page.keyboard.press('j')
  await page.keyboard.press('ArrowRight')
  const demo = await skyFrame(page)
  await page.keyboard.press('m')
  const dialog = page.getByRole('dialog', { name: 'Observation settings' })
  await expect(dialog).toBeVisible()
  await setupTab(page, 'Meteors')
  await dialog.getByLabel('Show Geminid flights').uncheck()
  await expect(dialog).toContainText('196.8° AZ · 80.7° ALT')
  await dialog.getByRole('button', { name: 'Start observation', exact: true }).click()
  const utc = page.getByLabel('Simulation UTC')
  await expect(utc).toHaveAttribute('datetime', '2026-12-14T08:00:00.000Z')
  const panel = page.getByRole('complementary', { name: 'Sky map details' })
  await openSubject(page, 'Observation')
  await panel.getByText('Astronomical details', { exact: true }).click()
  await expect(panel).toContainText('261.96°')
  await expect(panel).toContainText('07:41:31')
  await expect(panel).toContainText('121.4 km')
  const marker = page.getByTestId('radiant-marker')
  await expect(marker).toBeVisible()
  const position = await marker.boundingBox()
  expect(position!.x + position!.width / 2).toBeCloseTo(640, 0)
  expect(position!.y + position!.height / 2).toBeCloseTo(360, 0)
  // Compare WebGL pixels only. The map panel also contains a moving clock.
  await waitForSurvey(page)
  await page.keyboard.press('h')
  const map = await skyFrame(page)
  await page.keyboard.press('l')
  await expect(utc).toHaveAttribute('datetime', '2026-12-14T08:00:10.000Z')
  expect((await skyFrame(page)).equals(map)).toBe(false)
  await page.keyboard.press('j')
  await expect(utc).toHaveAttribute('datetime', '2026-12-14T08:00:00.000Z')
  expect((await skyFrame(page)).equals(map)).toBe(true)
  await page.keyboard.press('h')

  await page.keyboard.press('r')
  await expect(marker).toBeHidden()
  await openSubject(page, 'Meteors')
  await panel.getByRole('button', { name: 'Center Geminid radiant' }).click()
  await expect(marker).toBeVisible()
  await page.getByRole('combobox').selectOption('3600')
  await page.getByRole('button', { name: 'Play', exact: true }).click()
  await expect(utc).not.toHaveAttribute('datetime', '2026-12-14T08:00:00.000Z')
  await openSubject(page, 'Observation')
  await panel.getByRole('button', { name: 'Return to demo' }).click()
  await page.getByRole('button', { name: 'Discard and continue' }).click()
  await expect(page.getByLabel('Elapsed time')).toHaveText('00:00:00')
  await expect(page.getByRole('combobox')).toHaveValue('1')
  await expect(page.getByRole('button', { name: 'Play', exact: true })).toBeVisible()
  await expect(page.getByTestId('azimuth')).toHaveText('005°')
  expect((await skyFrame(page)).equals(demo)).toBe(true)
})

test('map inputs respect UTC midnight, location, seasonal coverage and validation', async ({
  page,
}) => {
  await page.keyboard.press('Space')
  await openObservationSettings(page)
  const dialog = page.getByRole('dialog')
  await setupTab(page, 'Meteors')
  await dialog.getByLabel('Show Geminid flights').uncheck()
  const apply = dialog.getByRole('button', { name: 'Start observation', exact: true })
  await setupTab(page, 'Start')
  const latitude = dialog.getByLabel('Latitude (°)')
  await latitude.fill('91')
  await apply.click()
  await expect(dialog).toBeVisible()
  await latitude.fill('-90')
  await expect(dialog).toContainText('Below horizon')
  await apply.click()
  await openSubject(page, 'Meteors')
  await expect(page.getByRole('complementary', { name: 'Sky map details' })).toContainText(
    'Below horizon',
  )
  await expect(page.getByTestId('radiant-marker')).toHaveCount(0)

  await page.keyboard.press('m')
  await dialog.getByLabel('Start date (UTC)').fill('2024-02-29')
  await dialog.getByLabel('Start time (UTC)').fill('23:59:55')
  await dialog.getByLabel('Longitude (°)').fill('179.9')
  await expect(dialog).toContainText('Out of season')
  await dialog.getByRole('button', { name: 'Restart observation', exact: true }).click()
  await page.getByRole('button', { name: 'Discard and continue' }).click()
  await page.keyboard.press('l')
  await expect(page.getByLabel('Simulation UTC')).toHaveAttribute(
    'datetime',
    '2024-03-01T00:00:05.000Z',
  )
  await expect(page.getByRole('button', { name: 'Change time' })).toContainText('1 Mar 2024')
  await page.keyboard.press('j')
  await expect(page.getByLabel('Simulation UTC')).toHaveAttribute(
    'datetime',
    '2024-02-29T23:59:55.000Z',
  )
  await openSubject(page, 'Meteors')
  await expect(page.getByRole('complementary', { name: 'Sky map details' })).toContainText(
    'Out of season',
  )
  await page.keyboard.press('m')
  await dialog.getByRole('button', { name: 'Use Chicago preset' }).click()
  await expect(dialog).toContainText('196.8° AZ')
  await page.keyboard.press('Escape')
  await page.getByRole('button', { name: 'Discard edit', exact: true }).click()
  await expect(page.getByRole('complementary', { name: 'Sky map details' })).toContainText(
    'Out of season',
  )
})

test('inspect and replay Geminid entries independently of camera, seed filters and playback speed', async ({
  page,
}) => {
  await page.keyboard.press('Space')
  await page.keyboard.press('m')
  await setupTab(page, 'Meteors')
  await page.getByLabel('Show Geminid flights').uncheck()
  await page.getByRole('checkbox', { name: 'Show entry markers' }).check()
  await page.getByRole('button', { name: 'Start observation', exact: true }).click()
  const inspector = page.getByRole('complementary', { name: 'Geminid entry inspector' })
  const sky = page.getByRole('complementary', { name: 'Sky map details' })
  const clock = page.getByLabel('Simulation UTC')
  const seed = inspector.getByLabel('Simulation seed')
  const mass = inspector.getByLabel('Min. mass')
  const inspect = inspector.getByRole('button', { name: 'Inspect entry', exact: true })
  const next = inspector.getByRole('button', { name: 'Next entry', exact: true })
  const id = inspector.locator('code')
  await openSubject(page, 'Meteors')
  await openActivity(page)
  await expect(inspector).toContainText('21 entries')
  await expect(inspector).toContainText('0.01986')
  await expect(sky).toContainText('Geminid radiant · GMN')
  await expect(seed).toHaveValue('837294')
  await expect(inspector.getByRole('button', { name: 'Previous minute' })).toBeDisabled()
  await inspect.click()
  await expect(id).toContainText('GEM.1.v1.837294.stream.')
  const first = await id.innerText()
  await expect(inspector).toContainText('Air-relative speed')
  await expect(inspector).toContainText('120.00 km')
  await next.click()
  await expect(id).not.toHaveText(first)
  await inspector.getByRole('button', { name: 'Previous entry' }).click()
  await expect(id).toHaveText(first)
  await page.keyboard.press('r')
  await page.keyboard.press('j')
  await expect(clock).toHaveAttribute('datetime', '2026-12-14T08:00:00.000Z')
  await mass.selectOption('1000')
  await expect(inspector).toContainText('No local entries this minute')
  await expect(inspector).toContainText('Try another minute or a lower minimum mass.')
  await expect(inspector).not.toContainText('adjust the reference field')
  await mass.selectOption('0.2')
  await seed.fill('37')
  await seed.press('Enter')
  await inspect.click()
  await expect(id).toContainText('GEM.1.v1.37.stream.')
  await page.keyboard.press('j')
  await seed.fill('837294')
  await seed.press('Enter')
  await inspect.click()
  await expect(id).toHaveText(first)
  await inspector.getByRole('button', { name: 'Next minute' }).click()
  await expect(clock).toHaveAttribute('datetime', /T08:01:/)
  await inspector.getByRole('button', { name: 'Previous minute' }).click()
  await inspector.getByRole('button', { name: 'Inspect nearest timeline entry' }).press('Enter')
  await expect(id).toHaveText(first)

  await page.getByRole('combobox', { name: 'Playback speed' }).selectOption('3600')
  await page.getByRole('button', { name: 'Play', exact: true }).click()
  await expect(id).toHaveCount(0)
  await page.getByRole('button', { name: 'Pause', exact: true }).click()
  await page.keyboard.press('g')
  await expect(inspector).toBeHidden()
  await expect(sky).not.toContainText('GMN')
  await openSubject(page, 'Observation')
  await sky.getByRole('button', { name: 'Return to demo' }).click()
  await page.getByRole('button', { name: 'Discard and continue' }).click()
  await expect(page.getByLabel('Elapsed time')).toBeVisible()
})

test('a fading marker from before the start seeks to its precise entry and recenters', async ({
  page,
}) => {
  await page.keyboard.press('Space')
  await page.keyboard.press('m')
  await setupTab(page, 'Meteors')
  await page.getByLabel('Show Geminid flights').uncheck()
  await page.getByRole('button', { name: 'Start observation', exact: true }).click()
  await openSubject(page, 'Meteors')
  await page.getByRole('button', { name: 'Entry markers', exact: true }).click()
  await page.getByRole('button', { name: 'Close sky controls', exact: true }).click()
  const point = page.getByRole('button', { name: /Inspect entry at 07:59:/ }).first()
  await expect(point).toBeVisible()
  const title = await point.getAttribute('aria-label')
  await point.click()
  const panel = page.getByRole('complementary', { name: 'Geminid entry inspector' })
  await expect(panel).toContainText(title!.replace('Inspect entry at ', ''))
  await expect(page.getByLabel('Simulation UTC')).toHaveAttribute('datetime', /T07:59:/)
  await expect(page.getByRole('button', { name: 'Play', exact: true })).toBeVisible()
  await expect(page.locator('.entry-point.picked')).toBeVisible()
  const clock = page.getByLabel('Simulation UTC')
  const earlier = await clock.getAttribute('datetime')
  const click = (name: string) => page.getByRole('button', { name, exact: true }).click()
  await openObservationSettings(page)
  await expect(page.getByLabel('Start time (UTC)')).toHaveValue('08:00:00')
  await click('Close observation settings')
  await click('Rewind 10 seconds')
  await expect(clock).toHaveAttribute(
    'datetime',
    new Date(Date.parse(earlier!) - 10000).toISOString(),
  )
  await expect(page.getByRole('button', { name: 'Previous minute' })).toBeEnabled()
  await page.keyboard.press('l')
  await page.keyboard.press('l')
  await page.keyboard.press('l')
  await expect(clock).toHaveAttribute('datetime', /T08:00:/)
  await page.keyboard.press('j')
  await page.keyboard.press('j')
  await expect(clock).toHaveAttribute('datetime', earlier!)
  await expect(page.getByRole('button', { name: 'Previous minute' })).toBeEnabled()
  await openObservationSettings(page)
  await expect(page.getByLabel('Start time (UTC)')).toHaveValue('08:00:00')
})

test.describe('entry inspector on touch screens', () => {
  test.use({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true })
  test('toggles the panels, inspects a crossing and returns to the demo', async ({ page }) => {
    await page.getByRole('button', { name: 'Pause', exact: true }).tap()
    await openObservationSettings(page, 'tap')
    await setupTab(page, 'Meteors')
    await page.getByLabel('Show Geminid flights').uncheck()
    await page.getByLabel('Show entry markers').check()
    await page.getByRole('button', { name: 'Start observation', exact: true }).tap()
    const expand = page.getByRole('button', { name: 'Geminids activity', exact: true })
    await expand.tap()
    const inspect = page.getByRole('button', { name: 'Inspect entry', exact: true })
    await expect(inspect).toBeInViewport({ ratio: 1 })
    await inspect.tap()
    await expect(page.locator('code')).toContainText('GEM.')
    await expand.tap()
    await expect(page.locator('.entry-point.picked')).toBeInViewport({ ratio: 1 })
    await page.getByRole('button', { name: /14 Dec 2026/ }).tap()
    await page.getByRole('button', { name: 'Observation', exact: true }).tap()
    await page.getByRole('button', { name: 'Return to demo' }).tap()
    await page.getByRole('button', { name: 'Discard and continue' }).tap()
    await expect(page.getByLabel('Elapsed time')).toBeVisible()
  })
})
