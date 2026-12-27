import { setupTab } from './setupRoutes'
import { openActivity, openSubject } from './observationRoutes'
import { expect, test, type Page } from '../tools/release/browser'
import { flightPreview, showModels, openTool, waitForSurvey } from './tools'

const button = (p: Page, name: string) => p.getByRole('button', { name, exact: true })
async function open(p: Page, time = '08:00:00') {
  await p.goto('/')
  await button(p, 'Pause').click()
  await p.keyboard.press('m')
  await p.getByLabel('Start time (UTC)').fill(time)
  await setupTab(p, 'Meteors')
  await p.getByLabel('Show Geminid flights').check()
  await button(p, 'Restart observation').click()
  await openActivity(p)
}
async function reference(p: Page) {
  await open(p)
  await button(p, 'All sky').click()
  await button(p, 'Next reference sighting').click()
  await showModels(p)
  await expect(button(p, 'Classical')).toBeEnabled()
  return p.getByLabel('Flight time')
}

async function exposure(p: Page) {
  await p.evaluate(
    () =>
      new Promise<void>((resolve) =>
        requestAnimationFrame(() => requestAnimationFrame(() => resolve())),
      ),
  )
  const { x, y } = await flightPreview(p)
  return p.screenshot({
    clip: { x: x - 130, y: y - 95, width: 260, height: 212 },
  })
}

test.afterEach(async ({ page }) => {
  expect(await page.pageErrors()).toEqual([])
  expect(
    (await page.consoleMessages()).filter((m) => m.type() === 'error').map((m) => m.text()),
  ).toEqual([])
})

test('switches real solutions at fixed UTC, then explicitly jumps between peaks and replays the same light', async ({
  page,
}) => {
  const time = await reference(page)
  const click = (name: string) => button(page, name).click()
  await expect(time).toHaveAttribute('aria-valuetext', '08:01:27.462 UTC')
  await expect(button(page, 'Compare')).toHaveAttribute('aria-pressed', 'false')
  await expect(page.locator('g[data-curve]')).toHaveCount(1)
  await click('Compare')
  await expect(page.locator('g[data-curve]')).toHaveCount(3)
  await expect(button(page, 'Empirical')).toContainText('1,049 W')
  await expect(button(page, 'Thermal')).toContainText('308 W')
  await expect(button(page, 'Classical')).toContainText('182 W')
  await click('Flight paths')
  await waitForSurvey(page)
  const before = await exposure(page)
  await page.keyboard.press('3')
  await expect(button(page, 'Thermal')).toHaveAttribute('aria-pressed', 'true')
  await expect(time).toHaveAttribute('aria-valuetext', '08:01:27.462 UTC')
  expect((await exposure(page)).equals(before)).toBe(false)
  await page.keyboard.press('p')
  await expect(time).toHaveAttribute('aria-valuetext', '08:01:27.711 UTC')
  await expect(button(page, 'Empirical')).toContainText('Ended')
  await expect(button(page, 'Thermal')).toContainText('1,480 W')
  const peak = await exposure(page)
  await page.keyboard.press('2')
  await expect(time).toHaveAttribute('aria-valuetext', '08:01:27.711 UTC')
  await expect(button(page, 'Classical')).toContainText('609 W')
  await click('Jump to classical emission peak')
  await expect(time).toHaveAttribute('aria-valuetext', '08:01:27.919 UTC')
  await page.keyboard.press('c')
  await expect(page.locator('g[data-curve]')).toHaveCount(1)
  await click('Jump to thermal emission peak')
  await expect(time).toHaveAttribute('aria-valuetext', '08:01:27.711 UTC')
  expect((await exposure(page)).equals(peak)).toBe(true)
  await click('Jump to empirical emission peak')
  expect((await exposure(page)).equals(before)).toBe(true)
})

test('inspection step sizes, compare and camera shortcuts stay contextual', async ({ page }) => {
  const time = await reference(page)
  const initial = Number(await time.inputValue())
  for (const [keys, delta] of [
    ['l', 10],
    ['Shift+j', -90],
    ['Alt+l', -89],
  ] as const) {
    await page.keyboard.press(keys)
    await expect.poll(async () => Number(await time.inputValue())).toBeCloseTo(initial + delta, 2)
  }
  await page.getByLabel('Step size').selectOption('1')
  await button(page, 'Back 1 millisecond').click()
  expect(Number(await time.inputValue())).toBeCloseTo(initial - 90, 2)
  await button(page, 'Follow').click()
  await page.keyboard.press('r')
  await expect(button(page, 'Follow')).toHaveAttribute('aria-pressed', 'false')
  await page.keyboard.press('t')
  await expect(page.getByLabel('Projected luminous paths')).toBeHidden()
  await page.keyboard.press('t')
  const thermalPeak = page.getByRole('button', { name: /^Show Thermal emission peak position/ })
  await expect(thermalPeak).toHaveCount(0)
  await page.keyboard.press('c')
  await expect(thermalPeak).toBeVisible()
  await expect(thermalPeak).toHaveAccessibleName(
    'Show Thermal emission peak position · ' + (await thermalPeak.innerText()).trim(),
  )
  await expect(thermalPeak).toHaveAccessibleDescription('Time in seconds after entry')
  await thermalPeak.click()
  await expect(button(page, 'Thermal')).toHaveAttribute('aria-pressed', 'true')
  await page.keyboard.press('h')
  await expect(time).toBeHidden()
  await page.keyboard.press('Escape')
  await expect(time).toBeVisible()
  await button(page, 'Watch').click()
  await page.keyboard.press('Escape')
  await expect(page.getByLabel('Simulation UTC')).toHaveAttribute(
    'datetime',
    '2026-12-14T08:00:00.000Z',
  )
  await expect(page.getByTestId('sightings').locator('dd').first()).toHaveText('1.28')
  await button(page, 'Next reference sighting').click()
  await showModels(page)
  await expect(button(page, 'Compare')).toHaveAttribute('aria-pressed', 'true')
  await expect(page.locator('g[data-curve]')).toHaveCount(3)
})

test('a recent flash is selectable by keyboard or sight line and return restores the parked session', async ({
  page,
}) => {
  await open(page, '08:00:52')
  await page.keyboard.press('r')
  await page.getByLabel('Playback speed').selectOption('5')
  await button(page, 'Reset view').click()
  for (let i = 0; i < 7; i++) await page.keyboard.press('Shift+ArrowRight')
  await expect(page.locator('.last')).toBeEnabled()
  await page.keyboard.press('i')
  const time = page.getByLabel('Flight time')
  await expect(time).toHaveAttribute('aria-valuetext', '08:00:51.968 UTC')
  await button(page, 'Observing conditions').click()
  await page.getByLabel('Sky brightness preset', { exact: true }).selectOption({ label: 'Urban' })
  await button(page, 'Close panel').click()
  await page.keyboard.press('i')
  await expect(page.getByLabel('Simulation UTC')).toHaveAttribute(
    'datetime',
    '2026-12-14T08:00:52.000Z',
  )
  await expect(page.getByLabel('Playback speed')).toHaveValue('5')
  await expect(page.getByTestId('azimuth')).toHaveText('105°')
  await expect(page.getByTestId('altitude')).toHaveText('24°')
  await expect(page.getByLabel('Field of view')).toHaveValue('72')
  await expect(button(page, 'Play')).toBeVisible()
  await openSubject(page, 'Atmosphere')
  await expect(button(page, 'Sky conditions')).toContainText('21.7')
  // Projected point for this event at the default 1280×720 Playwright size.
  await page.mouse.click(665, 430)
  await expect(time).toHaveAttribute('aria-valuetext', '08:00:51.968 UTC')
  await expect(page.getByTestId('received-mag')).toHaveText('+1.73')
  await button(page, 'Continue from here').click()
  await expect(page.getByLabel('Simulation UTC')).toHaveAttribute(
    'datetime',
    '2026-12-14T08:00:51.000Z',
  )
  await expect(page.getByTestId('azimuth')).toHaveText('108°')
})

test('a click immediately after a camera turn uses the new projection before the next frame', async ({
  page,
}) => {
  const start = Date.UTC(2026, 11, 14)
  await page.clock.install({ time: start })
  await open(page, '08:00:52')
  await page.keyboard.press('r')
  for (let i = 0; i < 6; i++) await page.keyboard.press('Shift+ArrowRight')
  await page.clock.pauseAt(start + 60000)
  await page.clock.runFor(40)
  await expect(page.getByTestId('azimuth')).toHaveText('090°')
  await page.keyboard.press('Shift+ArrowRight')
  await page.mouse.click(665, 430)
  await page.clock.resume()
  await expect(page.getByLabel('Flight time')).toHaveAttribute('aria-valuetext', '08:00:51.968 UTC')
})

test('switching thermal calibration and internal heating keeps time, flags extrapolation and enables core data', async ({
  page,
}) => {
  const time = await reference(page)
  const click = (n: string) => button(page, n).click()
  await click('Thermal')
  const original = await time.inputValue()
  await page.getByLabel('CAMO photometry').check()
  await expect(page.getByText(/CAMO efficiency is extrapolated/)).toBeVisible()
  await page.getByLabel('Two-zone thermal model').check()
  await page.getByLabel('Graph quantity').selectOption('core')
  await expect(page.locator('g[data-curve="thermal"] path').last()).toHaveAttribute('d', /^M.+L/)
  await expect(button(page, 'Thermal')).toContainText('K')
  await expect(time).toHaveValue(original)
  await click('Close panel')
  await openTool(page, 'Overview')
  await expect(button(page, 'Summary')).toHaveAttribute('aria-pressed', 'true')
  await expect(page.getByText('Jump to a milestone')).toBeVisible()
  await click('Close panel')
  await click('Back to observation')
  await expect(page.getByTestId('sightings').locator('dd').first()).toHaveText('1.28')
})
