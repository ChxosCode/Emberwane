import { openObservationSettings, setupTab, chooseShower, selectedShower } from './setupRoutes'
import { showModels, expectFlightModel } from './tools'
import { openActivity, openSubject, openConditions } from './observationRoutes'
import { expect, test, type Page } from '../tools/release/browser'

const button = (p: Page, name: string) => p.getByRole('button', { name, exact: true })
const setup = (p: Page) => p.getByRole('dialog', { name: 'Observation settings', exact: true })
const field = (p: Page, name: string) => setup(p).getByLabel(name, { exact: true })
const shower = selectedShower
const clock = (p: Page) => p.getByLabel('Simulation UTC', { exact: true })
const preview = (p: Page) => setup(p).getByRole('region', { name: 'Observation preview' })
const valley = /mountain-valley-(?:8192|4096)[^/]*\.webp/

test.use({ actionTimeout: 12000 })
async function click(p: Page, ...names: string[]) {
  for (const name of names) await button(p, name).click()
}
async function start(p: Page) {
  await p.goto('/')
  await expect(p).toHaveTitle(/Emberwane/)
  await click(p, 'Pause')
  await expect(button(p, 'Explore')).toContainText('Geminids')
}

test.afterEach(async ({ page }) => {
  expect(await page.pageErrors()).toEqual([])
  expect(
    (await page.consoleMessages()).filter((m) => m.type() === 'error').map((m) => m.text()),
  ).toEqual([])
  await expect(page.locator('vite-error-overlay')).toHaveCount(0)
})

test('shower choices stay local until commit and each shower remembers its mass and model', async ({
  page: p,
}) => {
  await start(p)
  const at = await clock(p).getAttribute('datetime')
  await p.keyboard.press('m')
  await expect(shower(p)).toBeFocused()
  await expect(
    setup(p).getByRole('radiogroup', { name: 'Meteor shower' }).locator('label'),
  ).toHaveText(['Geminids', 'Perseids'])
  await setupTab(p, 'Meteors')
  await setup(p).getByText('Advanced shower settings', { exact: true }).click()
  await field(p, 'Min. mass').selectOption('10')
  await field(p, 'Sky model').selectOption('thermal')
  await field(p, 'Breakup').selectOption('erosion')
  await setupTab(p, 'Start')
  await field(p, 'Start date (UTC)').fill('2025-12-14')
  await field(p, 'Latitude (°)').fill('43')
  await chooseShower(p, 'PER')
  await expect(setup(p)).toContainText('Peak August 12–13')
  await expect(preview(p)).toContainText(/out of season/i)
  await expect(field(p, 'Start date (UTC)')).toHaveValue('2025-12-14')
  await expect(field(p, 'Sky model')).toHaveValue('empirical')
  await expect(field(p, 'Min. mass')).toHaveValue('0.022')
  await setupTab(p, 'Meteors')
  await field(p, 'Min. mass').selectOption('0.05')
  await setupTab(p, 'Start')
  await expect(button(p, 'Use peak date')).toHaveAccessibleDescription(
    /Out of season.*12 Aug 2025.*Keeps your UTC time and location/,
  )
  await click(p, 'Use peak date')
  await expect(field(p, 'Start date (UTC)')).toHaveValue('2025-08-12')
  await expect(field(p, 'Start time (UTC)')).toHaveValue('08:01:20')
  await expect(field(p, 'Latitude (°)')).toHaveValue('43')
  await chooseShower(p, 'GEM')
  await expect(field(p, 'Min. mass')).toHaveValue('10')
  await expect(field(p, 'Sky model')).toHaveValue('thermal')
  await expect(field(p, 'Breakup')).toHaveValue('erosion')
  await chooseShower(p, 'PER')
  await expect(field(p, 'Min. mass')).toHaveValue('0.05')
  await expect(button(p, 'Use Chicago preset')).toHaveAccessibleDescription(
    /13 Aug 2026.*08:00 UTC.*Replaces location, date and time/,
  )
  await click(p, 'Use Chicago preset')
  await expect(field(p, 'Start date (UTC)')).toHaveValue('2026-08-13')
  await expect(field(p, 'Start time (UTC)')).toHaveValue('08:00:00')
  await expect(field(p, 'Latitude (°)')).toHaveValue('41.8781')
  await expect(field(p, 'Min. mass')).toHaveValue('0.05')
  await expect(preview(p)).toContainText('52.2° ALT')
  await p.keyboard.press('Escape')
  await expect(button(p, 'Keep editing')).toBeFocused()
  await click(p, 'Discard edit')
  await expect(clock(p)).toHaveAttribute('datetime', at!)
  await expect(button(p, 'Explore')).toContainText('Geminids')
  await openObservationSettings(p)
  await expect(field(p, 'Sky model')).toHaveValue('empirical')
  await expect(field(p, 'Min. mass')).toHaveValue('0.2')
})

test('sky-only examples distinguish a near-peak stream from enabled meteor flights', async ({
  page: p,
}) => {
  await start(p)
  await click(p, 'Explore', 'Explore the night sky')
  await openObservationSettings(p)
  await chooseShower(p, 'PER')
  await click(p, 'Use peak date')
  const flights = field(p, 'Show Perseid flights')
  const entries = field(p, 'Show entry markers')
  await expect(flights).not.toBeChecked()
  await expect(entries).not.toBeChecked()
  await expect(preview(p)).toContainText('96.1% of peak')
  await expect(preview(p)).toContainText('Meteor flights off')
  await expect(preview(p)).not.toContainText('Near peak')
  await setupTab(p, 'Meteors')
  await entries.check()
  await expect(preview(p)).toContainText('Entry markers only')
  await click(p, 'Enable flights')
  await expect(flights).toBeChecked()
  await expect(entries).toBeChecked()
  await expect(preview(p)).toContainText('Near peak')
  await expect(field(p, 'Start time (UTC)')).toHaveValue('08:01:20')
  await expect(field(p, 'Start date (UTC)')).toHaveValue('2026-08-13')
  await expect(button(p, 'Enable flights')).toHaveCount(0)
})

test('the preview reacts to daylight, twilight, radiant geometry and illumination overrides', async ({
  page: p,
}) => {
  await start(p)
  await openObservationSettings(p)
  const time = field(p, 'Start time (UTC)')
  const moon = field(p, 'Moonlight')
  const sun = field(p, 'Sunlight')
  await field(p, 'Start date (UTC)').fill('2024-12-14')
  await time.fill('08:00:00')
  await expect(preview(p)).toContainText('Bright moonlight')
  await setupTab(p, 'Sky & display')
  await setup(p).getByText('Sky conditions', { exact: true }).click()
  await moon.uncheck()
  await expect(preview(p)).not.toContainText('Bright moonlight')
  await chooseShower(p, 'PER')
  await click(p, 'Use Chicago preset')
  await expect(moon).not.toBeChecked()
  await time.fill('00:00:00')
  await expect(preview(p)).toContainText('Daylight')
  await setupTab(p, 'Sky & display')
  await sun.uncheck()
  await expect(preview(p)).not.toContainText('Daylight')
  await sun.check()
  await setupTab(p, 'Start')
  await time.fill('02:00:00')
  await expect(preview(p)).toContainText('Twilight')
  await time.fill('03:00:00')
  await expect(preview(p)).toContainText('Low radiant')
  await time.fill('08:00:00')
  await field(p, 'Latitude (°)').fill('-45')
  await expect(preview(p)).toContainText('Radiant below horizon')
  await expect(preview(p)).toContainText('96.1% of peak')
  await expect(button(p, 'Restart observation')).toHaveAccessibleDescription(/Keeps your direction/)
  await click(p, 'Restart observation')
  await expect(clock(p)).toHaveAttribute('datetime', '2026-08-13T08:00:00.000Z')
})

test('a custom Perseid map preserves zoom, respects the calendar and permits inactive dates', async ({
  page: p,
}) => {
  await start(p)
  const fov = p.getByRole('slider', { name: 'Field of view' })
  await fov.press('ArrowLeft')
  const zoom = await fov.inputValue()
  const aim = await p.getByTestId('azimuth').textContent()
  await openObservationSettings(p)
  await chooseShower(p, 'PER')
  await click(p, 'Restart observation')
  await expect(button(p, 'Explore')).toContainText('Perseids')
  await expect(p.getByTestId('azimuth')).toHaveText(aim!)
  await expect(fov).toHaveValue(zoom)
  await openSubject(p, 'Meteors')
  await expect(p.getByRole('complementary', { name: 'Sky map details' })).toContainText(
    /out of season/i,
  )
  await openObservationSettings(p)
  await click(p, 'Use Chicago preset')
  await setupTab(p, 'Meteors')
  await field(p, 'Show Perseid flights').uncheck()
  await expect(preview(p)).toContainText('IMO radiant')
  await field(p, 'Show entry markers').check()
  await expect(preview(p)).toContainText('GMN radiant')
  await field(p, 'Show Perseid flights').check()
  await click(p, 'Restart observation', 'Discard and continue')
  await expect(fov).toHaveValue(zoom)
  await expect(p.getByTestId('azimuth')).toHaveText('045°')
  await expect(p.getByTestId('altitude')).toHaveText('52°')
  const initial = await clock(p).getAttribute('datetime')
  await expect(button(p, 'Reset view')).toHaveAccessibleDescription(
    /0° azimuth, 24° altitude and 72° field of view/,
  )
  await click(p, 'Reset view')
  await expect(p.getByTestId('azimuth')).toHaveText('000°')
  await expect(p.getByTestId('altitude')).toHaveText('24°')
  await expect(fov).toHaveValue('72')
  await expect(clock(p)).toHaveAttribute('datetime', initial!)
  await openActivity(p)
  await expect(p.getByLabel('Local entry by UTC').locator('option:enabled')).toHaveCount(21)
  await expect(button(p, 'Local entries')).toHaveAttribute('aria-pressed', 'true')
  await expect(button(p, 'Play')).toBeVisible()
  await click(p, 'All sky')
  await expect(p.getByTestId('sightings')).toContainText('Expected detections')
  await openObservationSettings(p)
  await chooseShower(p, 'GEM')
  await click(p, 'Use Chicago preset', 'Restart observation', 'Discard and continue')
  await openActivity(p)
  await expect(button(p, 'Local entries')).toHaveAttribute('aria-pressed', 'true')
  await expect(p.getByLabel('Min. mass')).toHaveValue('0.2')
  await expect(clock(p)).toHaveAttribute('datetime', '2026-12-14T08:00:00.000Z')
})

test('the Perseid finder and guide distinguish the radiant from its namesake constellation', async ({
  page: p,
}) => {
  await start(p)
  await click(p, 'Explore', 'Watch Perseids', 'Pause', 'Rewind 10 seconds')
  await p.keyboard.press('n')
  const finder = p.getByRole('search', { name: 'Find in sky' })
  await finder.getByRole('searchbox').fill('PER')
  await finder.getByRole('button', { name: 'Perseid radiant', exact: true }).click()
  const selected = p.getByRole('region', { name: 'Selected object' })
  await expect(selected).toContainText('Camelopardalis')
  await click(p, 'Close identification')
  await p.getByRole('button', { name: /13 Aug 2026/ }).click()
  await click(p, 'Stars & planets', 'Sky guides', 'Show shower guide')
  await expect(p.getByText(/Highlights Perseus, Mirfak, Miram/)).toBeVisible()
  await click(p, 'Frame shower guide')
  await expect(selected).toContainText('Perseus')
  await expect(p.getByTestId('celestial-overlay')).toContainText('GMN')
  await expect(clock(p)).toHaveAttribute('datetime', '2026-08-13T08:18:15.000Z')
})

test('guided Perseids use the same Pegasus meteor, park the original sky and keep active settings on cancel', async ({
  page: p,
}) => {
  await start(p)
  const saved = await clock(p).getAttribute('datetime')
  await click(p, 'Explore', 'Watch Perseids')
  await expect(p.getByTestId('azimuth')).toHaveText('180°')
  await expect(p.getByTestId('altitude')).toHaveText('60°')
  await expect(button(p, 'Pause')).toBeVisible()
  await click(p, 'Explore', 'Custom observation')
  await expect(shower(p)).toHaveValue('PER')
  await expect(field(p, 'Start time (UTC)')).toHaveValue('08:18:15')
  await expect(button(p, 'Start custom observation')).toHaveAccessibleDescription(
    /Ends example and replaces Geminids.*14 Dec 2026/,
  )
  const held = await clock(p).getAttribute('datetime')
  await chooseShower(p, 'GEM')
  await p.waitForTimeout(1150)
  await expect(clock(p)).toHaveAttribute('datetime', held!)
  await click(p, 'Cancel observation settings')
  await expect(button(p, 'Leave example')).toBeVisible()
  await expect(clock(p)).not.toHaveAttribute('datetime', held!)
  await click(p, 'Explore', 'Inspect a Perseid')
  const flight = p.getByLabel('Flight time')
  await expect(flight).toHaveAttribute('aria-valuetext', '08:18:22.000 UTC')
  await expectFlightModel(p, 'empirical')
  await expect(p.getByTestId('received-mag')).toHaveText('−1.24')
  await showModels(p)
  await click(p, 'Jump to classical emission peak')
  await expect(flight).toHaveAttribute('aria-valuetext', '08:18:22.357 UTC')
  await click(p, 'Jump to thermal emission peak')
  await expect(flight).toHaveAttribute('aria-valuetext', '08:18:22.207 UTC')
  await click(p, 'View example sky', 'Explore', 'Watch Geminids')
  // The launch dialog has its own Leave example button for cancellation.
  // Exercise the ongoing visit's exit once the first frame has appeared.
  await expect(p.getByRole('dialog')).toHaveCount(0)
  await expect(p.getByTestId('azimuth')).toHaveText('349°')
  await expect(button(p, 'Leave example')).toHaveAccessibleDescription(
    /Geminids.*14 Dec 2026.*Paused/,
  )
  await button(p, 'Leave example').click()
  await expect(clock(p)).toHaveAttribute('datetime', saved!)
  await expect(button(p, 'Play')).toBeVisible()
})

for (const [width, height] of [
  [1280, 800],
  [390, 844],
  [844, 390],
] as const) {
  test.describe('Pegasus at ' + width + ' px', () => {
    const touch = width !== 1280
    test.use({ viewport: { width, height }, hasTouch: touch, reducedMotion: 'reduce' })
    test('rewinds the visible crossing and opens the same Perseid directly from the sky', async ({
      page: p,
    }) => {
      const epoch = new Date('2026-01-01T00:00:00Z')
      await p.clock.install({ time: epoch })
      await p.clock.pauseAt(new Date(epoch.getTime() + 1000))
      await start(p)
      await click(p, 'Explore', 'Watch Perseids')
      // The head passes just above the center at the seven-second peak.
      const x = Math.round(width / 2 + height * 0.005)
      const y = Math.round(height * 0.327)
      const crossing = () => p.screenshot({ clip: { x: x - 24, y: y - 24, width: 48, height: 48 } })
      async function peak() {
        await p.clock.fastForward(16)
        await expect(clock(p)).toHaveAttribute('datetime', '2026-08-13T08:18:15.000Z')
        await p.clock.fastForward(6984)
        await expect(clock(p)).toHaveAttribute('datetime', '2026-08-13T08:18:22.000Z')
        return crossing()
      }
      const first = await peak()
      await click(p, 'Rewind 10 seconds')
      expect((await peak()).equals(first)).toBe(true)
      if (touch) await p.touchscreen.tap(x, y)
      else await p.mouse.click(x, y)
      await p.clock.resume()
      await expect(p.getByLabel('Flight time')).toHaveAttribute(
        'aria-valuetext',
        '08:18:22.000 UTC',
      )
      await expect(p.getByTestId('received-mag')).toHaveText('−1.24')
    })
  })
}

test('protects saved work in both skies, keeps the draft on failure and commits a retry exactly once', async ({
  page: p,
}) => {
  test.setTimeout(60000)
  await start(p)
  await openObservationSettings(p)
  await click(p, 'Restart observation', 'Geminids activity', 'Inspect flight', 'Edit experiment')
  const mass = p.getByLabel('Mass', { exact: true })
  async function edit(value: string, destination: 'Back to observation' | 'View example sky') {
    await mass.fill(value)
    await mass.press('Enter')
    await expect(button(p, 'Loop experiment')).toBeEnabled()
    await click(p, destination)
  }
  await edit('122', 'Back to observation')
  await click(p, 'Explore', 'Inspect a Perseid', 'Edit experiment')
  await edit('315', 'View example sky')
  await openObservationSettings(p)
  await expect(shower(p)).toHaveValue('PER')
  await setupTab(p, 'Sky & display')
  await field(p, 'Landscape').selectOption('mountain-valley')
  await expect(button(p, 'Start custom observation')).toHaveAccessibleDescription(
    /Clears saved experiments/,
  )
  await click(p, 'Start custom observation')
  const confirm = p.getByRole('dialog', { name: 'Change the observation?' })
  await expect(confirm).toContainText('Geminid experiment')
  await expect(confirm).toContainText('Perseid experiment')
  await click(p, 'Cancel')
  await expect(field(p, 'Landscape')).toHaveValue('mountain-valley')
  await expect(button(p, 'Start custom observation')).toBeFocused()
  await click(
    p,
    'Cancel observation settings',
    'Perseids activity',
    'Restore last experiment',
    'Edit experiment',
  )
  await expect(mass).toHaveValue('315')
  await click(p, 'View example sky')
  await openObservationSettings(p)
  await setupTab(p, 'Sky & display')
  await field(p, 'Landscape').selectOption('mountain-valley')
  await p.route(
    valley,
    (r) => r.fulfill({ status: 200, contentType: 'image/webp', body: 'invalid landscape' }),
    { times: 1 },
  )
  await click(p, 'Start custom observation', 'Open Perseids')
  await expect(setup(p).getByRole('alert')).toContainText('Could not load Mountain Valley')
  await expect(setup(p).locator('input[name=meteor-shower]:checked')).toHaveValue('PER')
  await click(p, 'Retry landscape')
  await expect(setup(p)).toBeHidden()
  await expect(button(p, 'Leave example')).toHaveCount(0)
  await expect(button(p, 'Restore last experiment')).toHaveCount(0)
  await openSubject(p, 'Atmosphere')
  await expect(button(p, 'Sky conditions')).toContainText('Mountain Valley')
  await expect(clock(p)).toHaveAttribute('datetime', '2026-08-13T08:18:15.000Z')
  await click(p, 'Explore', 'Watch Geminids')
  await expect(p.getByRole('dialog')).toHaveCount(0)
  await expect(p.getByTestId('azimuth')).toHaveText('349°')
  await expect(button(p, 'Leave example')).toHaveAccessibleDescription(
    /Perseids.*13 Aug 2026.*Paused/,
  )
  await button(p, 'Leave example').click()
  await expect(button(p, 'Explore')).toContainText('Perseids')
  await openSubject(p, 'Atmosphere')
  await expect(button(p, 'Sky conditions')).toContainText('Mountain Valley')
})

test('only a committed shower change retires invalid seed drafts in the live panels', async ({
  page: p,
}) => {
  await start(p)
  await openObservationSettings(p)
  await click(p, 'Restart observation')
  // The staged setup and live panels have separate controls with the same labels.
  const live = p.locator('aside')
  const seed = live.getByLabel('Simulation seed', { exact: true })
  const observer = live.getByLabel('Observer seed', { exact: true })
  await openActivity(p)
  await seed.fill('-2')
  await openConditions(p)
  await observer.fill('-3')
  await openObservationSettings(p)
  await chooseShower(p, 'PER')
  await click(p, 'Cancel observation settings')
  await expect(seed).toHaveValue('-2')
  await expect(observer).toHaveValue('-3')
  await openObservationSettings(p)
  await chooseShower(p, 'PER')
  await click(p, 'Use Chicago preset', 'Restart observation')
  const warning = p.getByRole('dialog', { name: 'Unsaved sky' })
  await expect(warning).toBeVisible()
  await warning.getByRole('button', { name: 'Cancel' }).click()
  await expect(shower(p)).toHaveValue('PER')
  await expect(seed).toHaveValue('-2')
  await expect(observer).toHaveValue('-3')
  await click(p, 'Restart observation', 'Discard and continue')
  await openActivity(p)
  await expect(seed).toHaveValue('837294')
  if (!(await observer.isVisible())) await openConditions(p)
  await expect(observer).toHaveValue('1')
  await expect(p.getByRole('alert')).toHaveCount(0)
})

test.describe('Touch', () => {
  test.use({ viewport: { width: 390, height: 844 }, hasTouch: true })
  test('portrait and short touch setups retain the example draft and the original demo return path', async ({
    page: p,
  }) => {
    await p.goto('/?demo')
    await button(p, 'Pause').tap()
    const time = await p.getByLabel('Elapsed time').textContent()
    await button(p, 'Explore').tap()
    await expect(button(p, 'Watch Geminids')).toBeInViewport()
    await expect(button(p, 'Watch Perseids')).toBeInViewport()
    await button(p, 'Watch Perseids').tap()
    await openObservationSettings(p, 'tap')
    await expect(shower(p)).toHaveValue('PER')
    await p.setViewportSize({ width: 844, height: 390 })
    await expect(button(p, 'Start custom observation')).toBeInViewport()
    await button(p, 'Start custom observation').tap()
    await expect(button(p, 'Leave example')).toHaveCount(0)
    await expect(button(p, 'Explore')).toContainText('Perseids')
    await p.getByRole('button', { name: /13 Aug 2026/ }).tap()
    await button(p, 'Observation').tap()
    await button(p, 'Return to demo').tap()
    await button(p, 'Discard and continue').tap()
    await expect(p.getByLabel('Elapsed time')).toHaveText(time!)
    await expect(button(p, 'Play')).toBeVisible()
    expect(await p.pageErrors()).toEqual([])
  })
})
