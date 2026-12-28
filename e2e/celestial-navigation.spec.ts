import { showFlightGraph } from './tools'
import { expect, test, type Page } from '../tools/release/browser'

const button = (p: Page, name: string) => p.getByRole('button', { name, exact: true })
const date = (p: Page) => p.getByRole('button', { name: /14 Dec 2026/ })
const selected = (p: Page) => p.getByRole('region', { name: 'Selected object' })
const click = async (p: Page, ...names: string[]) => {
  for (const n of names) await button(p, n).click()
}
async function settle(p: Page) {
  await p.evaluate(
    () =>
      new Promise<void>((resolve) =>
        requestAnimationFrame(() => requestAnimationFrame(() => resolve())),
      ),
  )
}
test.use({ viewport: { width: 1280, height: 800 }, reducedMotion: 'reduce' })
test.afterEach(async ({ page }) => {
  expect(await page.pageErrors()).toEqual([])
  await expect(page.locator('vite-error-overlay')).toHaveCount(0)
  expect(
    (await page.consoleMessages()).filter((m) => m.type() === 'error').map((m) => m.text()),
  ).toEqual([])
})

test('guides are optional, hiding the interface removes even the WebGL strokes, and the 0.47° pair can be disambiguated', async ({
  page: p,
}) => {
  await p.goto('/')
  await click(p, 'Pause', 'Rewind 10 seconds')
  const overlay = p.getByTestId('celestial-overlay')
  const crop = async () => {
    await settle(p)
    return p.screenshot({ clip: { x: 430, y: 455, width: 480, height: 212 } })
  }
  await expect(overlay).toHaveCount(0)
  await date(p).click()
  await click(p, 'Meteors', 'Center Geminid radiant')
  await date(p).click()
  const sky = await crop()
  await date(p).click()
  await click(p, 'Stars & planets', 'Sky guides', 'Show shower guide')
  await date(p).click()
  await expect(overlay).toContainText('0.47° from Castor')
  await expect(overlay).toContainText('Gemini')
  await expect(overlay).toContainText('GMN')
  expect((await crop()).equals(sky)).toBe(false)
  await p.keyboard.press('h')
  await expect(overlay).toBeHidden()
  expect((await crop()).equals(sky)).toBe(true)
  await p.mouse.click(640, 400)
  await expect(overlay).toBeVisible()
  await expect(selected(p)).toBeHidden()
  await p.mouse.click(640, 400)
  const list = p.getByRole('region', { name: 'Identify object' })
  await expect(list).toBeVisible()
  await expect(list.getByRole('button', { name: 'Geminid radiant', exact: true })).toBeVisible()
  await list.getByRole('button', { name: 'Castor', exact: true }).click()
  await expect(selected(p)).toContainText('HIP 36850')
  await p.getByLabel('Field of view', { exact: true }).press('Home')
  await expect(overlay.locator('[data-target="star:36850"]').first()).toBeVisible()
  await expect(overlay).not.toContainText('from Castor')
  await expect(p.getByLabel('Simulation UTC')).toHaveAttribute(
    'datetime',
    '2026-12-14T08:01:20.000Z',
  )
})

test('the center reticle identifies a planet and selection survives an example', async ({
  page: p,
}) => {
  await p.goto('/')
  await click(p, 'Pause', 'Rewind 10 seconds')
  await p.keyboard.press('n')
  await p.getByRole('searchbox').fill('Jupiter')
  await click(p, 'Center Jupiter')
  await expect(selected(p)).toContainText('Leo')
  await p.keyboard.press('Escape')
  await date(p).click()
  await click(p, 'Stars & planets', 'Sky guides', 'Identify', 'Identify center')
  const list = p.getByRole('region', { name: 'Identify object' })
  if (await list.isVisible()) await list.getByRole('button', { name: 'Jupiter' }).click()
  await expect(selected(p)).toContainText('Jupiter')
  await click(p, 'Explore', 'View the Milky Way')
  await expect(selected(p)).toBeHidden()
  // The closed Explore dialog also contains a Leave button during launch. Wait for the ready-state exit.
  await p.locator('button[aria-label="Leave example"]:visible').click()
  await expect(selected(p)).toContainText('Jupiter')
  await click(p, 'Return to previous view')
  await expect(p.getByTestId('azimuth')).toHaveText('349°')
})

test('trace the actual flight in Cepheus to its own direction and return to the identical paused reading', async ({
  page: p,
}) => {
  await p.goto('/')
  await click(p, 'Pause', 'Explore', 'Inspect a Geminid', 'Tools', 'Overview')
  const rel = button(p, 'Show radiant relationship')
  const time = p.getByLabel('Flight time', { exact: true })
  const instant = await time.getAttribute('aria-valuetext')
  await expect(p.getByText('Current constellation')).toBeVisible()
  await rel.click()
  const panel = p.getByRole('region', { name: 'Radiant relationship' })
  await expect(panel).toContainText('Peak in Cepheus')
  await expect(panel).toContainText('Radiant in Gemini')
  await expect(panel).toContainText(/0\.5\d° from mean/)
  await expect(p.getByTestId('celestial-overlay')).toContainText('Pollux')
  await click(p, 'Camera', 'Increase altitude', 'Close camera')
  await expect(button(p, 'Camera')).toBeFocused()
  await expect(panel).toBeVisible()
  await p.keyboard.press('ArrowLeft')
  await p.keyboard.press('j')
  await p.keyboard.press('Escape')
  await expect(rel).toBeFocused()
  await expect(time).toHaveAttribute('aria-valuetext', instant!)
  await rel.click()
  await p.setViewportSize({ width: 390, height: 844 })
  await click(p, 'Frame relationship')
  await expect(p.getByTestId('radiant-marker')).toBeInViewport()
  await click(p, 'Return to flight')
  await expect(time).toHaveAttribute('aria-valuetext', instant!)
})

test.describe('Direct selection on touch', () => {
  test.use({ hasTouch: true })
  test('a phone tap picks the moving Moonlit Geminid in front of HIP 18724', async ({
    page: p,
  }) => {
    const epoch = new Date('2026-01-01T00:00:00Z')
    await p.clock.install({ time: epoch })
    await p.clock.pauseAt(new Date(epoch.getTime() + 1000))
    await p.setViewportSize({ width: 390, height: 844 })
    await p.goto('/')
    await click(p, 'Pause', 'Explore', 'Moonlit Geminids')
    await p.clock.fastForward(16)
    await p.clock.fastForward(8084)
    await p.touchscreen.tap(124, 559)
    await p.clock.resume()
    await showFlightGraph(p)
    await expect(p.getByLabel('Flight time', { exact: true })).toBeVisible()
    await expect(selected(p)).toBeHidden()
  })
})

test('the framed shower survives graphics loss and Help respects disabled single keys', async ({
  page: p,
}) => {
  await p.goto('/')
  await click(p, 'Pause', 'Rewind 10 seconds')
  await date(p).click()
  await click(p, 'Stars & planets', 'Sky guides', 'Show shower guide', 'Frame shower guide')
  if ((await date(p).getAttribute('aria-expanded')) === 'true') await date(p).click()
  const overlay = p.getByTestId('celestial-overlay')
  await expect(overlay).toContainText('0.47° from Castor')
  await expect(selected(p)).toContainText('Gemini')
  const frame = async () => {
    await settle(p)
    return p.screenshot({ clip: { x: 347, y: 182, width: 570, height: 331 } })
  }
  const before = await frame()
  await p.locator('canvas').evaluate((el: HTMLCanvasElement) => {
    const ext = el.getContext('webgl2')!.getExtension('WEBGL_lose_context')!
    window.addEventListener('rebuild-guides', () => ext.restoreContext(), { once: true })
    ext.loseContext()
  })
  await expect(p.getByText('Graphics interrupted')).toBeVisible()
  await p.evaluate(() => window.dispatchEvent(new Event('rebuild-guides')))
  await expect(p.locator('dialog[data-interruption]')).toBeHidden()
  await expect(overlay).toContainText('0.47° from Castor')
  expect((await frame()).equals(before)).toBe(true)
  await click(p, 'Help')
  await p
    .getByRole('dialog', { name: 'Help' })
    .getByRole('button', { name: 'Current view', exact: true })
    .click()
  const summary = p.getByLabel('Current view', { exact: true })
  await expect(summary).toContainText('Selected object')
  await expect(summary).toContainText('Gemini')
  await click(p, 'Reading guide')
  await click(p, 'Keyboard shortcuts')
  await p.getByRole('checkbox', { name: 'Single-key shortcuts' }).uncheck()
  await p.keyboard.press('Escape')
  await click(p, 'Close current view')
  await p.keyboard.press('n')
  await expect(p.getByRole('searchbox')).toHaveCount(0)
  await date(p).click()
  await click(p, 'Find objects and controls')
  await expect(p.getByRole('searchbox')).toBeFocused()
  await p.keyboard.press('Escape')
  await expect(p.getByLabel('Simulation UTC')).toHaveAttribute(
    'datetime',
    '2026-12-14T08:01:20.000Z',
  )
})
