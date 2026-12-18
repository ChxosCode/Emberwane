import { expect, test, type Page } from '../tools/release/browser'

const button = (page: Page, name: string) => page.getByRole('button', { name, exact: true })

async function referenceFlight(page: Page, phone = false) {
  await page.goto('/')
  await button(page, 'Pause').click()
  await button(page, 'Observation settings').click()
  await page.getByLabel('Start time (UTC)').fill('08:00:00')
  await page.getByLabel('Show Geminid flights').check()
  await button(page, 'Restart observation').click()
  if (phone) await button(page, 'Geminids activity').tap()
  await button(page, 'All sky').click()
  await button(page, 'Next reference sighting').click()

  const plot = page.locator('.flight-plot')
  const quantity = plot.getByLabel('Graph quantity')
  const time = plot.getByLabel('Flight time')
  // Wait for the full time domain but keep single-model plots for scrubbing.
  await expect(button(page, 'Thermal')).toBeEnabled()
  await expect(button(page, 'Classical')).toBeEnabled()
  await expect(plot.locator('g[data-curve]')).toHaveCount(1)
  await expect(time).toHaveAttribute('aria-valuetext', '08:01:27.462 UTC')
  return { plot, quantity, time }
}

test.afterEach(async ({ page }) => {
  expect(await page.pageErrors()).toEqual([])
  expect(
    (await page.consoleMessages()).filter((m) => m.type() === 'error').map((m) => m.text()),
  ).toEqual([])
})

test('model traces and hover measurements share the same UTC clock', async ({ page }) => {
  const { plot, quantity, time } = await referenceFlight(page)
  await button(page, 'Compare').click()
  await expect(plot.locator('g[data-curve]')).toHaveCount(3)
  const initial = await time.inputValue()
  const bounds = await time.boundingBox()
  const from = Number(await time.getAttribute('min'))
  const to = Number(await time.getAttribute('max'))
  const fraction = (Number(initial) - from) / (to - from)
  await page.mouse.move(bounds!.x + bounds!.width * fraction, bounds!.y + 12)
  const tooltip = plot.locator('.preview')
  await expect(tooltip).toContainText('Empirical')
  await expect(tooltip).toContainText('Classical')
  await expect(tooltip).toContainText('Thermal')
  await expect(time).toHaveValue(initial)
  await quantity.selectOption('temperature')
  await expect(plot.locator('[data-curve="thermal"] path').last()).toHaveAttribute('d', /^M.+L/)
  await expect(plot.locator('[data-curve="empirical"] path').last()).toHaveAttribute('d', '')
  await expect(plot.locator('[data-curve="classical"] path').last()).toHaveAttribute('d', '')
  await quantity.selectOption('mass')
  const scale = button(page, 'Logarithmic scale')
  await expect(scale).toHaveAttribute('aria-pressed', 'false')
  const line = plot.locator('[data-curve="thermal"] path').last()
  const linear = await line.getAttribute('d')
  await scale.click()
  await expect(scale).toHaveAttribute('aria-pressed', 'true')
  expect(await line.getAttribute('d')).not.toEqual(linear)
  await quantity.selectOption('received')
  await expect(line).toHaveAttribute('d', /^M.+L/)
  await expect(time).toHaveValue(initial)
})

test('zoom leaves the clock fixed and scrubbing stops playback at the selected time', async ({
  page,
}) => {
  const { time } = await referenceFlight(page)
  const initial = await time.inputValue()
  const duration = async () =>
    Number(await time.getAttribute('max')) - Number(await time.getAttribute('min'))
  await expect.poll(duration).toBeGreaterThan(2500)
  const full = await duration()
  await time.press('=')
  await expect.poll(duration).toBeLessThan(full)
  await time.press('-')
  await expect.poll(duration).toBeCloseTo(full, 1)
  await time.hover()
  await page.mouse.wheel(0, -170)
  await expect.poll(duration).toBeLessThan(full)
  await expect(time).toHaveValue(initial)
  await button(page, 'Full flight').click()
  await expect.poll(duration).toBe(full)
  await button(page, 'Play').click()
  const r = await time.boundingBox()
  await page.mouse.move(r!.x + r!.width * 0.7, r!.y + 10)
  await page.mouse.down()
  await page.mouse.move(r!.x + r!.width * 0.3, r!.y + 15, { steps: 4 })
  await page.mouse.up()
  await expect(button(page, 'Play')).toBeVisible()
  const after = Number(await time.inputValue())
  expect(Math.abs(after - 0.3 * full)).toBeLessThan(8)
  await time.press('ArrowRight')
  expect(Number(await time.inputValue()) - after).toBeCloseTo(1, 2)
  await time.press('Shift+ArrowLeft')
  expect(Number(await time.inputValue()) - after).toBeCloseTo(-9, 2)
  await time.press('Home')
  await expect(time).toHaveValue('0')
  await time.press('End')
  expect(Number(await time.inputValue())).toBeCloseTo(full, 2)
})

test.describe('phone inspection timeline', () => {
  test.use({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true })
  test('touch scrub and pinch on the graph are separate from camera gestures', async ({ page }) => {
    const { time, quantity } = await referenceFlight(page, true)
    await quantity.selectOption('density')
    await expect(button(page, 'Logarithmic scale')).toHaveAttribute('aria-pressed', 'true')
    const r = await time.boundingBox()
    const full = Number(await time.getAttribute('max'))
    const at = (f: number) => r!.x + r!.width * f
    const y = r!.y + r!.height / 2
    await page.touchscreen.tap(at(0.45), y)
    const after = Number(await time.inputValue())
    expect(Math.abs(after - full * 0.45)).toBeLessThan(15)
    const touch = await page.context().newCDPSession(page)
    const fingers = (left: number, right: number) => [
      { x: at(left), y, id: 1 },
      { x: at(right), y, id: 2 },
    ]
    // A canceled tap must not seek. The first contact of a staggered
    // pinch can move slightly before the second finger arrives.
    await touch.send('Input.dispatchTouchEvent', {
      type: 'touchStart',
      touchPoints: [{ x: at(0.12), y, id: 1 }],
    })
    await touch.send('Input.dispatchTouchEvent', { type: 'touchCancel', touchPoints: [] })
    await expect(time).toHaveValue(String(after))
    await touch.send('Input.dispatchTouchEvent', {
      type: 'touchStart',
      touchPoints: [{ x: at(0.3) - 3, y, id: 1 }],
    })
    await touch.send('Input.dispatchTouchEvent', {
      type: 'touchMove',
      touchPoints: [{ x: at(0.3), y, id: 1 }],
    })
    await touch.send('Input.dispatchTouchEvent', {
      type: 'touchStart',
      touchPoints: fingers(0.3, 0.7),
    })
    await touch.send('Input.dispatchTouchEvent', {
      type: 'touchMove',
      touchPoints: fingers(0.15, 0.85),
    })
    await touch.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] })
    await expect
      .poll(
        async () => Number(await time.getAttribute('max')) - Number(await time.getAttribute('min')),
      )
      .toBeLessThan(full)
    expect(Number(await time.inputValue())).toBeCloseTo(after, 2)
    // A fresh touch after all fingers lift can scrub again.
    await page.touchscreen.tap(at(0.78), y)
    await expect.poll(async () => Number(await time.inputValue())).toBeGreaterThan(after)
  })
  test('rotation abandons the old touch coordinates without moving the clock', async ({ page }) => {
    const { time } = await referenceFlight(page, true)
    const before = await time.inputValue()
    const r = (await time.boundingBox())!
    const touch = await page.context().newCDPSession(page)
    await touch.send('Input.dispatchTouchEvent', {
      type: 'touchStart',
      touchPoints: [{ x: r.x + 10, y: r.y + 10, id: 1 }],
    })
    await page.setViewportSize({ width: 844, height: 390 })
    await expect.poll(async () => (await time.boundingBox())!.width).toBeGreaterThan(r.width)
    await touch.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] })
    await expect(time).toHaveValue(before)
    await time.press('ArrowRight')
    expect(Number(await time.inputValue()) - Number(before)).toBeCloseTo(1, 2)
  })
})
