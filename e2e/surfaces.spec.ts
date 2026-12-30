import { openObservationSettings, setupTab } from './setupRoutes'
import { openActivity } from './observationRoutes'
import { flightPreview, openTool } from './tools'
import { expect, test, type Page } from '../tools/release/browser'

const button = (p: Page, name: string) => p.getByRole('button', { name, exact: true })
const field = (p: Page, name: string) =>
  p.getByLabel(name, { exact: true }).filter({ visible: true })
async function open(p: Page, touch = false) {
  const run = async (...names: string[]) => {
    for (const name of names) {
      if (touch) await button(p, name).tap()
      else await button(p, name).click()
    }
  }
  await p.goto('/')
  await expect(p).toHaveTitle(/Emberwane/)
  await run('Pause')
  if (touch) await openObservationSettings(p, 'tap')
  else await openObservationSettings(p)
  await setupTab(p, 'Sky & display')
  await p.getByRole('combobox', { name: 'Landscape', exact: true }).selectOption('mountain-valley')
  await setupTab(p, 'Start')
  await field(p, 'Start time (UTC)').fill('08:01:26')
  await setupTab(p, 'Meteors')
  await field(p, 'Show Geminid flights').check()
  await field(p, 'Sky model').selectOption('thermal')
  await run('Restart observation')
  if (touch) await run('Geminids activity')
  else await openActivity(p)
  await run('Inspect flight', 'Models', 'Jump to thermal emission peak', 'Watch')
  await openTool(p, 'Illumination')
  await run('Landscape')
  await expect(button(p, 'Off')).toHaveAttribute('aria-pressed', 'true')
  await expect(button(p, 'Sky only')).toHaveAttribute('aria-pressed', 'true')
  await run('Try 1 kg fireball')
  await expect(button(p, 'Sky + landscape')).toHaveAttribute('aria-pressed', 'true')
  await expect(button(p, 'Physical')).toHaveAttribute('aria-pressed', 'true')
  await expect(p.getByTestId('landscape-bearing')).toHaveText('170.0° AZ')
  return run
}

test.afterEach(async ({ page }) => {
  expect(await page.pageErrors()).toEqual([])
  expect(
    (await page.consoleMessages()).filter((m) => m.type() === 'error').map((m) => m.text()),
  ).toEqual([])
  await expect(page.locator('vite-error-overlay')).toHaveCount(0)
})

// At 170° the southern pines cross the center of the shot. Use square
// patches near 187° to sample exposed rock and the sky above it, with
// the same angular area in both the desktop and portrait previews.
async function frame(p: Page) {
  await p.evaluate(
    () =>
      new Promise<void>((done) => requestAnimationFrame(() => requestAnimationFrame(() => done()))),
  )
  const { top, height: usable, left, width } = await flightPreview(p)
  const bottom = top + usable
  const x = Math.floor(left + width / 2 + 0.445 * usable)
  const size = Math.floor(0.08 * usable)
  const crop = (fraction: number) =>
    p.screenshot({
      clip: {
        x,
        y: Math.floor(bottom - usable * (1 - fraction)),
        width: size,
        height: size,
      },
      scale: 'css',
    })
  return { sky: await crop(0.13), ridge: await crop(0.38) }
}
async function mean(p: Page, image: Buffer) {
  return p.evaluate(async (bytes) => {
    const bitmap = await createImageBitmap(new Blob([new Uint8Array(bytes)], { type: 'image/png' }))
    const ctx = new OffscreenCanvas(bitmap.width, bitmap.height).getContext('2d')!
    ctx.drawImage(bitmap, 0, 0)
    const data = ctx.getImageData(0, 0, bitmap.width, bitmap.height).data
    bitmap.close()
    let total = 0
    for (let i = 0; i < data.length; i += 4) total += data[i + 1]!
    return (total * 4) / data.length
  }, Array.from(image))
}

test.describe('Lighting the ridge from behind the camera', () => {
  test.use({ viewport: { width: 1280, height: 800 } })
  for (const fallback of [false, true]) {
    test(
      (fallback ? '8-bit' : 'floating point') +
        ' isolates terrain channels and restores the same pixels across UTC and A/B',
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
        const time = page.getByLabel('Flight time', { exact: true })
        const peak = await time.inputValue()
        const both = await frame(page)
        await run('Sky only')
        const sky = await frame(page)
        await run('Direct only')
        const direct = await frame(page)
        await run('Scattered only')
        const fill = await frame(page)
        for (const other of [sky, direct, fill]) expect(other.sky.equals(both.sky)).toBe(true)
        const base = await mean(page, sky.ridge)
        const lit = await mean(page, both.ridge)
        expect(lit).toBeGreaterThan(base + 18)
        for (const other of [direct, fill]) {
          const value = await mean(page, other.ridge)
          expect(value).toBeGreaterThan(base + 2)
          expect(value).toBeLessThan(lit - 1)
        }
        await run('Sky + landscape', 'To B · Copy appearance', 'Appearance B', 'Sky only')
        expect((await frame(page)).ridge.equals(sky.ridge)).toBe(true)
        await run('Appearance A', 'Back 10 milliseconds', 'Forward 10 milliseconds')
        await expect(time).toHaveValue(peak)
        expect((await frame(page)).ridge.equals(both.ridge)).toBe(true)
        await run('Restore view', 'Frame landscape')
        await expect(time).toHaveValue(peak)
        expect((await frame(page)).ridge.equals(both.ridge)).toBe(true)
        await run('Watch', 'Next entry', 'Tools', 'Illumination', 'Landscape')
        await expect(button(page, 'Frame landscape')).toBeVisible()
        await expect(button(page, 'Sky only')).toHaveAttribute('aria-pressed', 'true')
        await expect(button(page, 'Off')).toHaveAttribute('aria-pressed', 'true')
      },
    )
  }
  test('reference surface orientation and reflection leave the landscape untouched', async ({
    page,
  }) => {
    const run = await open(page)
    await run('Surface', 'Toward', 'Graph Added reflected luminance')
    await expect(field(page, 'Graph quantity')).toHaveValue('surfaceReflected')
    const direct = page.getByTestId('surfaceDirect')
    const added = page.getByTestId('surfaceAdded')
    const reflected = page.getByTestId('surfaceReflected')
    await expect(direct).toHaveText('15,400 µlx')
    const gray = await reflected.innerText()
    const original = await frame(page)
    await field(page, 'Surface material').selectOption('snow')
    await expect(reflected).not.toHaveText(gray)
    await run('Away')
    await expect(direct).toHaveText('0 µlx')
    await expect(added).not.toHaveText('0 µlx')
    await field(page, 'Sky exposure').press('Home')
    await expect(added).toHaveText('0 µlx')
    expect((await frame(page)).ridge.equals(original.ridge)).toBe(true)
    await run('Reset reference surface', 'Toward')
    await expect(reflected).toHaveText(gray)
    await run('To B · Copy appearance', 'Appearance B', 'Level', 'Inspect')
    await expect(direct).toHaveText('8,728 µlx')
    await run('Appearance A')
    await expect(reflected).toHaveText(gray)
    await expect(field(page, 'Slope')).toHaveValue('45')
    const time = page.getByLabel('Flight time', { exact: true })
    const before = await time.inputValue()
    await run('Jump to surface peak')
    await expect(time).not.toHaveValue(before)
    for (const quantity of [
      'surfaceSky',
      'surfaceTotal',
      'surfaceAdded',
      'surfaceDirect',
      'power',
    ]) {
      await field(page, 'Graph quantity').selectOption(quantity)
      await expect(field(page, 'Graph quantity')).toHaveValue(quantity)
    }
  })
})
test.describe('Portrait landscape controls', () => {
  test.use({ viewport: { width: 390, height: 844 }, hasTouch: true })
  test('keeps the illuminated mountain band above the drawer, taps through to the graph and returns', async ({
    page,
  }) => {
    const run = await open(page, true)
    const both = await frame(page)
    await run('Sky only')
    const sky = await frame(page)
    expect(both.sky.equals(sky.sky)).toBe(true)
    expect(await mean(page, both.ridge)).toBeGreaterThan((await mean(page, sky.ridge)) + 10)
    await run(
      'Sky + landscape',
      'Surface',
      'Toward',
      'Graph Added reflected luminance',
      'Close panel',
    )
    await expect(field(page, 'Graph quantity')).toHaveValue('surfaceReflected')
    await page.setViewportSize({ width: 320, height: 568 })
    await expect(
      page.getByRole('img', {
        name: 'Added reflected luminance (µcd/m²) · Whole flight by seconds since entry',
        exact: true,
      }),
    ).toBeVisible()
    await openTool(page, 'Illumination')
    await run('Landscape', 'Restore view', 'Back to observation')
    await expect(button(page, 'Inspect flight')).toBeVisible()
  })
})
