import { openObservationSettings, setupTab } from './setupRoutes'
import { openActivity } from './observationRoutes'
import { expectFlightModel, openTool } from './tools'
import { test, expect, type Page } from '../tools/release/browser'

const button = (page: Page, name: string) => page.getByRole('button', { name, exact: true })
const label = (page: Page, name: string) =>
  page.getByLabel(name, { exact: true }).filter({ visible: true })

async function open(page: Page, phone = false, thermal = true) {
  const run = async (...names: string[]) => {
    for (const name of names) {
      if (phone) await button(page, name).tap()
      else await button(page, name).click()
    }
  }
  await page.goto('/')
  await run('Pause')
  if (phone) await openObservationSettings(page, 'tap')
  else await openObservationSettings(page)
  await label(page, 'Start time (UTC)').fill('08:01:26')
  await setupTab(page, 'Meteors')
  await label(page, 'Show Geminid flights').check()
  if (thermal) await label(page, 'Sky model').selectOption('thermal')
  await run('Restart observation')
  if (phone) await run('Geminids activity')
  else await openActivity(page)
  await run('Inspect flight')
  if (thermal) await run('Models', 'Jump to thermal emission peak', 'Watch')
  await openTool(page, 'Illumination')
  return run
}
test.afterEach(async ({ page }) => {
  expect(await page.pageErrors()).toEqual([])
  expect(
    (await page.consoleMessages()).filter((m) => m.type() === 'error').map((m) => m.text()),
  ).toEqual([])
  await expect(page.locator('vite-error-overlay')).toHaveCount(0)
})

// A fixed crop of the opposite sky, away from the probe marker, drawers and horizon.
async function sky(p: Page) {
  await p.evaluate(
    () =>
      new Promise<void>((done) => requestAnimationFrame(() => requestAnimationFrame(() => done()))),
  )
  return p.screenshot({ clip: { x: 475, y: 125, width: 330, height: 95 }, scale: 'css' })
}

async function average(p: Page, png: Buffer) {
  return p.evaluate(async (bytes) => {
    const image = await createImageBitmap(new Blob([new Uint8Array(bytes)], { type: 'image/png' }))
    const ctx = new OffscreenCanvas(image.width, image.height).getContext('2d')!
    ctx.drawImage(image, 0, 0)
    const data = ctx.getImageData(0, 0, image.width, image.height).data
    image.close()
    let sum = 0
    for (let i = 0; i < data.length; i += 4) sum += data[i]! + data[i + 1]! + data[i + 2]!
    return (sum * 4) / (3 * data.length)
  }, Array.from(png))
}
test.describe('Offscreen fireball', () => {
  test.use({ viewport: { width: 1280, height: 800 } })
  for (const fallback of [false, true]) {
    test(
      (fallback ? '8-bit' : 'floating point') +
        ' lights the opposite sky, replays pixels and keeps physical values independent of gain',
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
        const run = await open(page)
        const normal = page.getByTestId('flash-normal')
        await expect(normal).toHaveText('1.8 µlx')
        await expect(button(page, 'Off')).toHaveAttribute('aria-pressed', 'true')
        await run('Try 1 kg fireball')
        await expect(page.getByTestId('flash-mag')).toHaveText('−9.48')
        await expect(page.getByTestId('flash-power')).toHaveText('11.44 MW')
        await expect(page.getByText('1 kg trial', { exact: true })).toBeVisible()
        await expect(page.getByTestId('flash-ground')).toHaveText('8,728 µlx')
        const time = page.getByLabel('Flight time', { exact: true })
        const peak = await time.inputValue()
        await run('Look away', 'Pin probe')
        await expect(time).toHaveValue(peak)
        await expect(label(page, 'Graph quantity')).toHaveValue('scattered')
        const probe = page.getByTestId('flash-added')
        await expect(page.getByTestId('flash-increase')).toHaveText(/\+59\.\d+%/)
        const value = await probe.innerText()
        const lit = await sky(page)
        await run('Off')
        const dark = await sky(page)
        expect(await average(page, lit)).toBeGreaterThan((await average(page, dark)) + 8)
        await run('Physical', 'Enhanced')
        expect(lit.equals(await sky(page))).toBe(true)
        await run('Enhanced', 'To B · Copy appearance', 'Appearance B', 'Inspect')
        await label(page, 'Illumination gain').selectOption('1000')
        expect(await average(page, await sky(page))).toBeGreaterThan(
          (await average(page, lit)) + 15,
        )
        await expect(probe).toHaveText(value)
        await run('Appearance A', 'Face meteor')
        await expect(probe).toHaveText(value)
        await expect(page.getByRole('img', { name: 'Pinned sky direction' })).toHaveCount(0)
        await run('Center pinned probe', 'Back 10 milliseconds', 'Forward 10 milliseconds')
        await expect(time).toHaveValue(peak)
        expect(lit.equals(await sky(page))).toBe(true)
        await run('Jump to illumination peak')
        await expect(time).not.toHaveValue(peak)
        await run('Inspect emission peak')
        await expect(time).toHaveValue(peak)
        await run('Watch', 'Next entry', 'Tools', 'Illumination')
        await expect(button(page, 'Off')).toHaveAttribute('aria-pressed', 'true')
        await expect(button(page, 'Pin probe')).toHaveAccessibleDescription(
          'Probe follows the view center',
        )
        await run('Back to observation')
        await expect(label(page, 'Sky model')).toHaveValue('thermal')
        await expect(label(page, 'Field of view')).toHaveValue('72')
      },
    )
  }
  test('a dark trial and its shutter produce no atmospheric light', async ({ page }) => {
    const run = await open(page)
    await run('Physical', 'Clean preview')
    await openTool(page, 'Edit experiment')
    await label(page, 'Efficiency').fill('0')
    await label(page, 'Efficiency').press('Enter')
    await expectFlightModel(page, 'experiment')
    await openTool(page, 'Illumination')
    await expect(page.getByTestId('flash-normal')).toHaveText('0 µlx')
    await expect(page.getByTestId('flash-added')).toHaveText('0 µcd/m²')
    await expect(page.getByTestId('flash-exposure')).toHaveText('0 µcd/m²')
    const empty = await sky(page)
    await run('Off')
    expect(empty.equals(await sky(page))).toBe(true)
  })
})
test.describe('Atmospheric controls on touch', () => {
  test.use({ hasTouch: true, viewport: { width: 390, height: 844 } })
  test('uses a Thermal comparison over the empirical sky and plots pinned and direct measurements', async ({
    page,
  }) => {
    const run = await open(page, true, false)
    await run('Use Thermal', 'Inspect emission peak', 'Physical', 'Pin probe')
    const normal = page.getByTestId('flash-normal')
    await expect(normal).toHaveText('1.8 µlx')
    await page.getByText('Atmospheric assumptions', { exact: true }).tap()
    await label(page, 'V offset').press('End')
    await expect(label(page, 'V offset')).toHaveAttribute('aria-valuetext', 'positive 2 magnitudes')
    await expect(normal).toHaveText('0.2853 µlx')
    const skyLight = page.getByTestId('flash-added')
    const original = await skyLight.innerText()
    await label(page, 'Aerosol fraction').press('Home')
    await expect(skyLight).not.toHaveText(original)
    const aerosol = label(page, 'Aerosol fraction')
    await aerosol.press('ArrowRight')
    await expect(aerosol).toHaveValue('0.001')
    await expect(aerosol).toHaveAttribute('aria-valuetext', '0.1 percent')
    await expect(button(page, 'Unpin')).toHaveAccessibleDescription('Probe pinned')
    await run('Reset atmosphere')
    await expect(normal).toHaveText('1.8 µlx')
    await run('Close panel')
    for (const metric of ['normalLux', 'horizontalLux', 'scattered', 'power']) {
      await label(page, 'Graph quantity').selectOption(metric)
      await expect(label(page, 'Graph quantity')).toHaveValue(metric)
    }
    await openTool(page, 'Illumination')
    await run('Unpin', 'Back to observation')
    await expect(label(page, 'Sky model')).toHaveValue('empirical')
  })
})
