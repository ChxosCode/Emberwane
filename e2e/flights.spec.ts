import { setupTab } from './setupRoutes'
import { openActivity, openSubject } from './observationRoutes'
import { expect, test, type Page } from '../tools/release/browser'
import { flightPreview, showModels, showFlightGraph, openTool, waitForSurvey } from './tools'

async function openMap(page: Page, entries = false) {
  await page.goto('/?demo')
  await page.getByRole('button', { name: 'Pause', exact: true }).click()
  await page.keyboard.press('m')
  await setupTab(page, 'Meteors')
  await page.getByLabel('Show Geminid flights').check()
  if (entries) await page.getByLabel('Show entry markers').check()
  await page.getByRole('button', { name: 'Start observation', exact: true }).click()
  await openActivity(page)
  await expect(page.getByRole('complementary', { name: 'Geminid entry inspector' })).toBeVisible()
}

const aimed = new WeakMap<Page, { x: number; y: number }>()
async function head(page: Page) {
  await waitForSurvey(page)
  await page.evaluate(
    () =>
      new Promise<void>((resolve) =>
        requestAnimationFrame(() => requestAnimationFrame(() => resolve())),
      ),
  )
  // H hides the workspace but preserves its last framing.
  if (await page.locator('.workspace').isVisible()) aimed.set(page, await flightPreview(page))
  const { x, y } = aimed.get(page)!
  return page.screenshot({ clip: { x: x - 60, y: y - 60, width: 120, height: 120 } })
}

test.afterEach(async ({ page }) => {
  expect(await page.pageErrors()).toEqual([])
  expect(
    (await page.consoleMessages()).filter((m) => m.type() === 'error').map((m) => m.text()),
  ).toEqual([])
})

test('flight peak, dark approach, 10 ms stepping, photometry and exact exposure replay', async ({
  page,
}) => {
  await openMap(page)
  const button = (name: string) => page.getByRole('button', { name, exact: true })
  const phase = page.getByTestId('phase')
  const magnitude = page.getByTestId('apparent-mag')
  await button('Inspect flight').click()
  await expect(phase).toHaveText('Emission peak')
  await showModels(page)
  await button('Compare').click()
  await expect(button('Classical')).toBeEnabled()
  await button('Watch').click()
  await showFlightGraph(page)
  await expect(magnitude).toHaveText('+6.16')
  await expect(page.getByLabel('Flight time')).toHaveAttribute('aria-valuetext', '08:00:02.466 UTC')
  await button('Flight paths').click()
  const natural = await head(page)
  await button('Enhanced').click()
  const boosted = await head(page)
  expect(boosted.equals(natural)).toBe(false)
  await expect(magnitude).toHaveText('+6.16')
  await button('Entry').click()
  await expect(phase).toHaveText('Pre-luminous')
  await expect(magnitude).toHaveText('—')
  const dark = await head(page)
  expect(dark.equals(boosted)).toBe(false)
  await button('Onset').click()
  await expect(phase).toHaveText('Onset')
  await button('Forward 10 milliseconds').click()
  await expect(phase).toHaveText('Brightening')
  await button('Back 10 milliseconds').click()
  await expect(phase).toHaveText('Onset')
  await button('Extinction').click()
  await expect(phase).toHaveText('Extinction')
  await button('Emission peak').click()
  expect((await head(page)).equals(boosted)).toBe(true)
  await button('Flight paths').click()
  await expect(
    page.getByLabel('Projected luminous paths').locator('.focus path').first(),
  ).toHaveAttribute('d', /^M.+L/)
  await button('Flight paths').click()
  await page.keyboard.press('h')
  expect((await head(page)).equals(boosted)).toBe(true)
  await page.keyboard.press('h')
  const slider = page.getByLabel('Flight time')
  const rect = await slider.boundingBox()
  await page.mouse.click(rect!.x + rect!.width * 0.1, rect!.y + 4)
  await expect(phase).toHaveText('Pre-luminous')
  await openTool(page, 'Overview')
  await button('Entry details').click()
  await page.getByText('Event identifier', { exact: true }).click()
  await expect(page.locator('code')).toContainText('GEM.')
  await button('View flight').click()
  await expect(phase).toHaveText('Emission peak')
  await button('Continue from here').click()
  await button('Brightest geometric peak').click()
  await expect(phase).toHaveText('Emission peak')
  expect(Number((await magnitude.innerText()).replace('−', '-'))).toBeLessThan(6.16)
})

test('loop and follow the same event, then return to free playback', async ({ page }) => {
  await openMap(page, true)
  const button = (name: string) => page.getByRole('button', { name, exact: true })
  await button('Inspect flight').click()
  await expect(page.getByLabel('Playback speed')).toHaveValue('0.1')
  await button('Follow').click()
  await button('Loop').click()
  await page.getByLabel('Playback speed').selectOption('1')
  await button('Replay').click()
  await expect(button('Pause')).toBeVisible()
  await expect
    .poll(async () => Number(await page.getByLabel('Flight time').inputValue()))
    .toBeGreaterThan(650)
  await button('Loop').click()
  await expect(page.getByTestId('phase')).toHaveText('Complete')
  await expect(button('Play')).toBeVisible()
  const slider = page.getByLabel('Flight time')
  const finished = Number(await slider.inputValue())
  await button('Back 10 milliseconds').click()
  // The shared clock ends on the latest model. The empirical wake is already over.
  await expect(page.getByTestId('phase')).toHaveText('Ended')
  await showModels(page)
  await button('Classical').click()
  await button('Watch').click()
  await expect(page.getByTestId('phase')).toHaveText('Wake')
  expect(Number(await slider.inputValue())).toBeCloseTo(finished - 10, 2)
  await page.getByLabel('Playback speed').selectOption('0.01')
  await expect(page.getByTestId('phase')).toHaveText('Wake')
  await button('Play').click()
  await expect(page.getByTestId('phase')).toHaveText('Wake')
  await expect(page.getByTestId('phase')).toHaveText('Complete')
  await page.keyboard.press('ArrowLeft')
  await expect(button('Follow')).toHaveAttribute('aria-pressed', 'false')
  await button('Continue from here').click()
  await expect(page.getByLabel('Field of view')).toHaveValue('72')
  await page.keyboard.press('v')
  await expect(button('Inspect entry')).toBeVisible()
  await page.keyboard.press('g')
  await expect(button('Inspect entry')).toBeHidden()
  await openSubject(page, 'Observation')
  await button('Return to demo').click()
  await button('Discard and continue').click()
  await expect(page.getByLabel('Elapsed time')).toBeVisible()
})

test('inspection keeps the original neighbors when a flash crosses into the next minute', async ({
  page,
}) => {
  await openMap(page)
  const button = (name: string) => page.getByRole('button', { name, exact: true })
  await button('Next minute').click()
  await button('Next minute').click()
  const chart = button('Inspect nearest timeline entry')
  // Two arrivals are less than one chart pixel apart at the end of this minute.
  await chart.press('End')
  await expect(page.getByLabel('Flight time')).toHaveAttribute('aria-valuetext', '08:03:00.678 UTC')
  await expect(button('Previous entry')).toBeEnabled()
  await expect(button('Next entry')).toBeDisabled()
  await button('Previous entry').click()
  await expect(page.getByLabel('Flight time')).toHaveAttribute('aria-valuetext', '08:03:00.514 UTC')
  await expect(button('Next entry')).toBeEnabled()
  await button('Next entry').click()
  await openTool(page, 'Overview')
  await button('Entry details').click()
  await expect(page.getByText('08:02:59.942 UTC')).toBeVisible()
})

test.describe('portrait phone', () => {
  test.use({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true })
  test('scrubs a flight while keeping the meteor in view', async ({ page }) => {
    await openMap(page)
    await page.getByRole('button', { name: 'Inspect flight' }).tap()
    const inspector = page.locator('.flyout')
    await expect(page.getByTestId('phase')).toHaveText('Emission peak')
    const top = (await inspector.boundingBox())!.y
    const head = page.locator('.head-ring')
    await expect(head).toBeInViewport({ ratio: 1 })
    const ring = (await head.boundingBox())!
    expect(ring.y + ring.height).toBeLessThan(top)
    await page.getByRole('button', { name: 'Fold editor' }).tap()
    await expect.poll(async () => (await inspector.boundingBox())!.y).toBeGreaterThan(844 / 2)
    await page.getByRole('button', { name: 'Open editor' }).tap()
    await page.getByRole('button', { name: 'More', exact: true }).tap()
    await page.getByRole('button', { name: 'Onset', exact: true }).tap()
    await expect(page.getByTestId('phase')).toHaveText('Onset')
  })
})

test('the 8-bit WebGL fallback draws the same flight without float render targets', async ({
  page,
}) => {
  await page.addInitScript(() => {
    const original = WebGL2RenderingContext.prototype.getExtension
    WebGL2RenderingContext.prototype.getExtension = function (
      this: WebGL2RenderingContext,
      name: string,
    ) {
      if (/^EXT_color_buffer_(half_)?float$/i.test(name)) return null
      return Reflect.apply(original, this, [name])
    } as typeof original
  })
  await openMap(page)
  const click = (name: string) => page.getByRole('button', { name, exact: true }).click()
  await openSubject(page, 'Meteors')
  await click('Enhanced')
  await click('Brightest geometric peak')
  await expect(page.getByTestId('phase')).toHaveText('Emission peak')
  await showModels(page)
  await expect(page.getByRole('button', { name: 'Classical', exact: true })).toBeEnabled()
  await click('Watch')
  await click('Flight paths')
  const lit = await head(page)
  await click('Onset')
  expect((await head(page)).equals(lit)).toBe(false)
  await click('Emission peak')
  expect((await head(page)).equals(lit)).toBe(true)
})
