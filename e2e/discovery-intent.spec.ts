import { expect, test, type Page } from '../tools/release/browser'
import { selectedShower, setupTab, chooseShower, openObservationSettings } from './setupRoutes'
import { openSubject } from './observationRoutes'
import { scanAccessibility } from '../tools/release/accessibility'

const button = (p: Page, name: string) => p.getByRole('button', { name, exact: true })
const search = (p: Page) => p.getByRole('searchbox', { name: 'Search sky' })
const finder = (p: Page) => p.getByRole('search', { name: 'Find in sky' })
const result = (p: Page, name: string) => finder(p).getByRole('button', { name, exact: true })
const settings = (p: Page) => p.getByRole('dialog', { name: 'Observation settings' })
const utc = (p: Page) => p.getByLabel('Simulation UTC')
async function click(p: Page, ...labels: string[]) {
  for (const label of labels) await button(p, label).click()
}

test.use({ viewport: { width: 1280, height: 720 }, reducedMotion: 'reduce' })
test.beforeEach(async ({ page }) => {
  await page.goto('/')
  await click(page, 'Pause', 'Rewind 10 seconds')
})

test('Find offers a visit and a reviewable shower change from the same site', async ({
  page: p,
}) => {
  await click(p, 'Find')
  await search(p).fill('Perseids')
  await expect(result(p, 'Set up Perseids here')).toBeVisible()
  await expect(result(p, 'Watch Perseids')).toHaveAccessibleDescription(/Temporary.*August/)
  await scanAccessibility(p, 'Shower choices')
  await click(p, 'Watch Perseids', 'Visit example')
  await expect(button(p, 'Leave example')).toBeVisible()
  await click(p, 'Leave example')
  await expect(utc(p)).toHaveAttribute('datetime', '2026-12-14T08:01:20.000Z')
  await expect(button(p, 'Play')).toBeVisible()
  await click(p, 'Find')
  await search(p).fill('Perseids')
  await click(p, 'Set up Perseids here')
  await expect(selectedShower(p)).toHaveValue('PER')
  await expect(settings(p).getByLabel('Start date (UTC)')).toHaveValue('2026-12-14')
  await click(p, 'Cancel observation settings')
  await expect(search(p)).toHaveValue('Perseids')
  await expect(result(p, 'Set up Perseids here')).toBeFocused()
  await expect(utc(p)).toHaveAttribute('datetime', '2026-12-14T08:01:20.000Z')
  await click(p, 'Set up Perseids here', 'Use peak date', 'Restart observation')
  await expect(utc(p)).toHaveAttribute('datetime', '2026-08-13T08:01:20.000Z')
  await expect(button(p, 'Perseids activity')).toBeVisible()
})
test('the parent of a live tool, Find and camera history stay distinct', async ({ page: p }) => {
  await openSubject(p, 'Atmosphere')
  await click(p, 'Aurora')
  await expect(button(p, 'Back to Atmosphere')).toBeVisible()
  await click(p, 'Find objects and controls')
  await search(p).fill('Polaris')
  await click(p, 'Center Polaris')
  await expect(button(p, 'Return to previous view')).toBeVisible()
  await click(p, 'Back to results')
  await expect(result(p, 'Polaris')).toBeFocused()
  await click(p, 'Back to Aurora', 'Back to Atmosphere')
  await expect(button(p, 'Aurora')).toBeFocused()
  await click(p, 'Back to Sky')
  await expect(button(p, 'Atmosphere')).toBeFocused()
})

test('keyboard search separates settings, the live clock, meteor actions and individual seeds', async ({
  page: p,
}) => {
  const at = await utc(p).getAttribute('datetime')
  await p.keyboard.press('n')
  const query = search(p)
  await expect(query).toBeFocused()
  await query.fill('change shower')
  await query.press('Enter')
  await expect(selectedShower(p)).toHaveValue('GEM')
  await p.keyboard.press('Escape')
  await expect(result(p, 'Observation settings')).toBeFocused()
  await query.fill('time')
  await expect(result(p, 'Observation settings')).toHaveAccessibleDescription(
    /Change shower, start time or site/,
  )
  await expect(result(p, 'Time & place')).toHaveAccessibleDescription(/Read/)
  await query.fill('meteors')
  await expect(result(p, 'Meteor activity')).toBeVisible()
  await expect(result(p, 'Meteor shower')).toBeVisible()
  await query.fill('seed')
  await expect(finder(p).getByRole('button', { name: / seed$/ })).toHaveText([
    /Simulation seed/,
    /Observer seed/,
    /Aurora seed/,
    /Cloud seed/,
  ])
  await query.press('ArrowDown')
  await expect(result(p, 'Simulation seed')).toBeFocused()
  await p.keyboard.press('Enter')
  await expect(settings(p).getByRole('spinbutton', { name: 'Simulation seed' })).toBeFocused()
  await click(p, 'Cancel observation settings')
  await expect(result(p, 'Simulation seed')).toBeFocused()
  await query.fill('help')
  await query.press('Enter')
  await expect(p.getByRole('dialog', { name: 'Help', exact: true })).toBeVisible()
  await p.keyboard.press('Escape')
  await expect(result(p, 'Help and guides')).toBeFocused()
  await query.fill('speed')
  await expect(result(p, 'Cloud wind')).toHaveAccessibleDescription(/clouds/)
  await query.press('Enter')
  const playback = p.getByRole('combobox', { name: 'Playback speed' })
  await expect(playback).toBeFocused()
  await playback.selectOption('2')
  await expect(playback).toHaveValue('2')
  await expect(utc(p)).toHaveAttribute('datetime', at!)
  await expect(button(p, 'Play')).toBeVisible()
  await query.fill('replay')
  await query.press('Enter')
  await expect(button(p, 'Pause')).toBeVisible()
  await expect(playback).toHaveValue('1')
  await expect(finder(p)).toBeHidden()
})

test('a staged change preserves a custom site, independent models and the original sky', async ({
  page: p,
}) => {
  await openObservationSettings(p)
  await settings(p).getByLabel('Latitude (°)').fill('48.125')
  await settings(p).getByLabel('Start time (UTC)').fill('06:24:10')
  await click(p, 'Restart observation')
  await expect(settings(p)).toHaveCount(0)
  await p.keyboard.press('n')
  await search(p).fill('replay')
  await expect(result(p, 'Replay featured meteor')).toHaveCount(0)
  await search(p).fill('Perseids')
  await result(p, 'Set up Perseids here').press('Enter')
  const setup = settings(p)
  const latitude = setup.getByLabel('Latitude (°)')
  const model = setup.getByLabel('Sky model', { exact: true })
  await expect(latitude).toHaveValue('48.125')
  await expect(setup.getByLabel('Start time (UTC)')).toHaveValue('06:24:10')
  await setupTab(p, 'Meteors')
  await setup.getByText('Advanced shower settings', { exact: true }).click()
  await model.selectOption('thermal')
  await chooseShower(p, 'GEM')
  await expect(model).toHaveValue('empirical')
  await chooseShower(p, 'PER')
  await expect(model).toHaveValue('thermal')
  await click(p, 'Use peak date', 'Go to Library', 'Go to Observation')
  await expect(selectedShower(p)).toHaveValue('PER')
  await expect(latitude).toHaveValue('48.125')
  await expect(setup.getByLabel('Start date (UTC)')).toHaveValue('2026-08-13')
  await click(p, 'Cancel observation settings')
  await expect(utc(p)).toHaveAttribute('datetime', '2026-12-14T06:24:10.000Z')
  await expect(search(p)).toHaveValue('Perseids')
})

test.describe('compact Find', () => {
  test.use({ viewport: { width: 390, height: 844 }, hasTouch: true })
  test('dismiss an offered visit and close settings without displacing the search or losing the example', async ({
    page: p,
  }) => {
    await click(p, 'Explore', 'Watch Perseids')
    await expect(button(p, 'Perseids activity')).toBeVisible()
    await click(p, 'Pause', 'Find')
    const at = await utc(p).getAttribute('datetime')
    await search(p).fill('Geminids')
    await result(p, 'Watch Geminids').tap()
    await expect(button(p, 'Visit example')).toBeVisible()
    await button(p, 'Back to results').tap()
    await expect(result(p, 'Watch Geminids')).toBeFocused()
    await result(p, 'Set up Geminids here').tap()
    await expect(selectedShower(p)).toHaveValue('GEM')
    await expect(settings(p).getByLabel('Start date (UTC)')).toHaveValue('2026-08-13')
    await expect(button(p, 'Start custom observation')).toBeVisible()
    await button(p, 'Cancel observation settings').tap()
    await expect(result(p, 'Set up Geminids here')).toBeFocused()
    await expect(utc(p)).toHaveAttribute('datetime', at!)
    await click(p, 'Close Find in sky', 'Explore', 'Leave example')
    await expect(button(p, 'Geminids activity')).toBeVisible()
    await expect(utc(p)).toHaveAttribute('datetime', '2026-12-14T08:01:20.000Z')
  })
})

for (const width of [1366, 390]) {
  test(
    'the visible Help routes distinguish Sky, Default and the two resets at ' + width + ' px',
    async ({ page: p }) => {
      test.slow()
      await p.setViewportSize({ width, height: width === 390 ? 844 : 768 })
      const reading = p.getByRole('region', { name: 'Using this view' })
      async function help() {
        if (width === 390) await click(p, 'More')
        await click(p, 'Help')
        await expect(reading).toBeVisible()
      }
      await help()
      await reading.getByText('Browse the current sky', { exact: true }).click()
      await expect(reading).toContainText('Open Sky for highlights')
      await click(p, 'Close help')
      const sky = button(p, 'Sky map 14 Dec 2026')
      await expect(sky).toHaveText('Sky')
      await sky.click()
      await expect(p.getByRole('region', { name: 'Highlights' })).toBeVisible()
      await click(p, 'Close sky controls', 'Explore', 'Inspect a Geminid', 'Models')
      await help()
      await expect(reading).toContainText('Default restores only this summary')
      await click(p, 'Close help')
      const summary = p.getByRole('region', { name: 'Flyout summary' })
      const first = summary.locator('button.lead')
      const stamp = p.getByLabel('Flight time', { exact: true })
      const position = await stamp.inputValue()
      await first.click()
      await click(p, 'Altitude')
      await expect(first).toHaveAttribute('data-measurement', 'height')
      await first.click()
      await expect(button(p, 'Default')).toHaveAccessibleDescription(/default readings/)
      await click(p, 'Default')
      await expect(first).toHaveAttribute('data-measurement', 'power')
      await expect(stamp).toHaveValue(position)
      await click(p, 'Tools', 'Observer recovery')
      await expect(button(p, 'Observer B')).toBeVisible()
      await help()
      await reading.getByText('Gaze, sensitivity and target stars', { exact: true }).click()
      await expect(reading).toContainText('Reset observer B')
      await expect(reading).toContainText('Reset study')
      await click(
        p,
        'Close help',
        'Target',
        'HIP 760',
        'Observer B',
        'Response',
        'Adaptation',
        'Reset observer B',
      )
      await expect(button(p, 'Reference')).toHaveAttribute('aria-pressed', 'true')
      await click(p, 'Target')
      await expect(button(p, 'HIP 760')).toHaveAttribute('aria-pressed', 'true')
      await click(p, 'Reset study')
      const reset = p.getByRole('dialog', { name: 'Reset this study?' })
      await reset.getByRole('button', { name: 'Reset study', exact: true }).click()
      await expect(button(p, 'Observer A')).toHaveAttribute('aria-pressed', 'true')
      await expect(button(p, 'HIP 104756')).toHaveAttribute('aria-pressed', 'true')
    },
  )
}
