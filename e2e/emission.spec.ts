import { openObservationSettings, setupTab } from './setupRoutes'
import { flightPreview, showModels, openTool } from './tools'
import { openActivity, openSubject } from './observationRoutes'
import { test, expect, type Page } from '../tools/release/browser'

const button = (p: Page, name: string) => p.getByRole('button', { name, exact: true })
const profile = (p: Page) => p.getByRole('combobox', { name: 'Emission profile' })
const emitted = (p: Page) => p.getByTestId('color-intrinsic')
const exposure = (p: Page) => p.getByTestId('color-exposure')

async function open(page: Page) {
  await page.goto('/')
  await expect(page).toHaveTitle(/Emberwane/)
  await button(page, 'Pause').click()
  await openObservationSettings(page)
  await page.getByLabel('Start time (UTC)').fill('08:01:26')
  await setupTab(page, 'Meteors')
  await page.getByLabel('Show Geminid flights').check()
  await page.getByRole('combobox', { name: 'Sky model' }).selectOption('thermal')
  await button(page, 'Restart observation').click()
  await openActivity(page)
}
test.afterEach(async ({ page }) => {
  expect(await page.pageErrors()).toEqual([])
  expect(
    (await page.consoleMessages()).filter((m) => m.type() === 'error').map((m) => m.text()),
  ).toEqual([])
  await expect(page.locator('vite-error-overlay')).toHaveCount(0)
})

async function sky(page: Page) {
  await page.evaluate(
    () =>
      new Promise<void>((resolve) =>
        requestAnimationFrame(() => requestAnimationFrame(() => resolve())),
      ),
  )
  const { x, y } = (await page.locator('.workspace').isVisible())
    ? await flightPreview(page)
    : { x: 640, y: 295 }
  return page.screenshot({ clip: { x: x - 55, y: y - 125, width: 110, height: 250 } })
}

// Decode a crop of the actual WebGL scene. A comparison against Classic alone
// would also pass if a signed spectrum accidentally erased the meteor.
async function greenExcess(page: Page, png: Buffer) {
  return page.evaluate(async (bytes) => {
    const image = await createImageBitmap(new Blob([new Uint8Array(bytes)], { type: 'image/png' }))
    const context = new OffscreenCanvas(image.width, image.height).getContext('2d')!
    context.drawImage(image, 0, 0)
    const pixels = context.getImageData(0, 0, image.width, image.height).data
    image.close()
    let excess = 0
    for (let i = 0; i < pixels.length; i += 4)
      excess = Math.max(excess, pixels[i + 1]! - Math.max(pixels[i]!, pixels[i + 2]!))
    return excess
  }, Array.from(png))
}

for (const fallback of [false, true]) {
  test(
    'signed green emission survives projection and rewind on ' +
      (fallback ? '8-bit' : 'floating point'),
    async ({ page }) => {
      if (fallback)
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
      const click = (n: string) => button(page, n).click()
      await open(page)
      await openSubject(page, 'Meteors')
      await expect(button(page, 'Classic')).toHaveAttribute('aria-pressed', 'true')
      await click('Inspect flight')
      await showModels(page)
      await click('Jump to thermal emission peak')
      await button(page, 'Watch').click()
      await click('Flight paths')
      const classic = await sky(page)
      const mag = await page.getByTestId('received-mag').innerText()
      await page.keyboard.press('e')
      await profile(page).selectOption('depleted')
      await page.getByLabel('Line share').press('End')
      await expect(button(page, 'Spectral')).toHaveAttribute('aria-pressed', 'true')
      await expect(page.getByTestId('emission-power')).toHaveText('1,480 W')
      await expect(page.getByTestId('actual-lines')).toHaveText('100.0% now')
      await expect(emitted(page)).toHaveText(/^#00/)
      const spectral = await sky(page)
      expect(await greenExcess(page, spectral)).toBeGreaterThan(
        (await greenExcess(page, classic)) + 10,
      )
      await click('Forward 10 milliseconds')
      await click('Back 10 milliseconds')
      expect((await sky(page)).equals(spectral)).toBe(true)
      await click('Reset emission')
      await expect(button(page, 'Classic')).toHaveAttribute('aria-pressed', 'true')
      expect((await sky(page)).equals(classic)).toBe(true)
      await click('Close panel')
      await expect(page.getByTestId('received-mag')).toHaveText(mag)
    },
  )
}

test('spectral sky, measured ratios, interactive spectrum and local edits are independent', async ({
  page,
}) => {
  const click = (n: string) => button(page, n).click()
  await open(page)
  await openSubject(page, 'Meteors')
  await click('Spectral')
  await click('Brightest geometric peak')
  await showModels(page)
  await click('Jump to thermal emission peak')
  await button(page, 'Watch').click()
  const time = page.getByLabel('Flight time')
  const at = await time.inputValue()
  await openTool(page, 'Emission')
  await expect(button(page, 'Spectral')).toHaveAttribute('aria-pressed', 'true')
  await expect(emitted(page)).toHaveText('#60D283')
  await profile(page).selectOption('SX336')
  await expect(emitted(page)).toHaveText('#88CC82')
  await click('Inspect Na at 589 nm')
  await expect(page.getByTestId('spectral-bin')).toHaveText('589 nm · 54.9%')
  await page.getByLabel('Spectrum wavelength').press('ArrowRight')
  await expect(page.getByTestId('spectral-bin')).toContainText('590 nm')
  await page.getByLabel('Fade with speed').check()
  await expect(page.getByTestId('actual-lines')).toHaveText('47.8% now')
  await expect(time).toHaveValue(at)
  await click('Terminal')
  await click('Forward 10 milliseconds')
  await expect(emitted(page)).toHaveText('—')
  await expect(exposure(page)).toHaveText(/^#/)
  await click('Inspect emission peak')
  await expect(time).toHaveValue(at)
  await click('Watch')
  await click('Next entry')
  await openTool(page, 'Emission')
  await expect(profile(page)).toHaveValue('geminid')
  await expect(page.getByLabel('Fade with speed')).not.toBeChecked()
  await click('Classic')
  await click('Back to observation')
  await click('Replace saved experiment')
  await expect(button(page, 'Spectral')).toHaveAttribute('aria-pressed', 'true')
})

test('whole-sky color changes keep the paused sky, report and cached worker', async ({ page }) => {
  const click = (name: string) => button(page, name).click()
  await open(page)
  await page.getByRole('combobox', { name: 'Min. mass' }).selectOption('100')
  await openSubject(page, 'Meteors')
  await click('Enhanced')
  await click('Inspect flight')
  await showModels(page)
  await click('Jump to thermal emission peak')
  await button(page, 'Watch').click()
  await click('Continue from here')
  await click('All sky')
  const report = page.getByTestId('sightings')
  await expect(report).toBeVisible({ timeout: 15000 })
  const initial = await report.innerText()
  const workers = page.workers()
  const time = await page.getByRole('timer', { name: 'Simulation UTC' }).innerText()
  const classic = await sky(page)
  await click('Spectral')
  const colored = await sky(page)
  expect(colored.equals(classic)).toBe(false)
  await expect(report).toHaveText(initial, { useInnerText: true })
  expect(page.workers()).toEqual(workers)
  expect(await page.getByRole('timer', { name: 'Simulation UTC' }).innerText()).toBe(time)
  await click('Forward 10 seconds')
  await click('Rewind 10 seconds')
  await expect(page.getByRole('button', { name: /Inspect last meteor/ })).toBeEnabled({
    timeout: 15000,
  })
  expect((await sky(page)).equals(colored)).toBe(true)
  await click('Classic')
  expect((await sky(page)).equals(classic)).toBe(true)
})

test('instantaneous and historical colors straddle an eight-way breakup', async ({ page }) => {
  const click = (n: string) => button(page, n).click()
  await open(page)
  await click('Inspect flight')
  await click('Edit experiment')
  await click('Breakup')
  await click('Try 8 fragments at +1.15 s')
  await click('Inspect trial emission peak')
  await openTool(page, 'Emission')
  await click('Spectral')
  const scope = page.getByLabel('Inspect emission component')
  await expect(page.getByTestId('emission-power')).toHaveText('2,915 W')
  await scope.selectOption({ index: 1 })
  await expect(emitted(page)).toHaveText('—')
  await expect(exposure(page)).toHaveText(/^#/)
  await expect(page.getByTestId('component-exposure')).toHaveText('Exposure 92.84%')
  await scope.selectOption({ index: 2 })
  await expect(emitted(page)).toHaveText('#60D283')
  await expect(page.getByTestId('component-exposure')).toHaveText('Exposure 7.16%')
  await expect(page.getByLabel('Flight time')).toHaveAttribute('aria-valuetext', '08:01:27.683 UTC')
  await click('Reset emission')
  await showModels(page)
  await expect(button(page, 'Experiment')).toContainText('2,915 W')
})

test.describe('Emission on a phone', () => {
  test.use({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true })
  test('selects a comparison and loops with the inspector still open', async ({ page }) => {
    const tap = (n: string) => button(page, n).tap()
    await open(page)
    await tap('Inspect flight')
    await tap('Tools')
    await tap('Emission')
    await profile(page).selectOption('normal')
    await expect(emitted(page)).toHaveText('#8CCB82')
    await tap('Inspect Fe at 536 nm')
    await expect(page.getByTestId('spectral-bin')).toContainText('536 nm')
    await tap('Loop flight')
    await expect(button(page, 'Pause flight')).toBeVisible()
    await tap('Pause flight')
    await tap('Inspect emission peak')
    await expect(page.getByTestId('emission-power')).toHaveText('1,480 W')
    await expect(emitted(page)).toHaveText('#8CCB82')
    await tap('Close panel')
    await tap('More')
    await expect(button(page, 'Loop')).toHaveAttribute('aria-pressed', 'true')
    await tap('Close more actions')
    await tap('Back to observation')
  })
})
