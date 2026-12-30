import { openObservationSettings, setupTab } from './setupRoutes'
import { delayOneReply, flightPreview, showFlightGraph, showModels } from './tools'
import { openActivity } from './observationRoutes'
import { expect, test, type Page } from '../tools/release/browser'

const button = (page: Page, name: string) => page.getByRole('button', { name, exact: true })

async function referenceFlight(page: Page, phone = false) {
  await page.goto('/')
  await button(page, 'Pause').click()
  await openObservationSettings(page)
  await page.getByLabel('Start time (UTC)').fill('08:00:00')
  await setupTab(page, 'Meteors')
  await page.getByLabel('Show Geminid flights').check()
  await button(page, 'Restart observation').click()
  if (phone) await button(page, 'Geminids activity').tap()
  else await openActivity(page)
  await button(page, 'All sky').click()
  await button(page, 'Next reference sighting').click()

  const plot = page.locator('.flight-plot')
  const quantity = plot.getByLabel('Graph quantity')
  const time = plot.getByLabel('Flight time')
  // Wait for the full time domain but keep single-model plots for scrubbing.
  await showModels(page)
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
  await button(page, 'Zoom graph').click()
  await button(page, 'Full flight').click()
  await button(page, 'Done').click()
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

test('zoom holds a moving flight, resumes on unchanged dismissal and leaves an edit paused', async ({
  page,
}) => {
  const { time } = await referenceFlight(page)
  const launch = button(page, 'Zoom graph')
  const controls = page.getByRole('group', { name: 'Graph zoom' })
  const inside = (name: string) => controls.getByRole('button', { name, exact: true })
  const speed = page.getByLabel('Playback speed')
  await speed.selectOption('0.1')
  await button(page, 'Play').click()
  await launch.press('Enter')
  await expect(inside('Zoom in')).toBeFocused()
  const initial = await time.inputValue()
  await expect(inside('Zoom out')).toBeDisabled()
  await page.keyboard.press('Shift+Tab')
  await page.keyboard.press('Space')
  await expect(time).toHaveValue(initial)
  await page.keyboard.press('Escape')
  await expect(launch).toBeFocused()
  await expect(button(page, 'Pause')).toBeVisible()
  await expect(time).not.toHaveValue(initial)

  await launch.press('Space')
  const held = await time.inputValue()
  const full = Number(await time.getAttribute('max'))
  await inside('Zoom in').press('Enter')
  await inside('Zoom in').press('Space')
  const span = async () =>
    Number(await time.getAttribute('max')) - Number(await time.getAttribute('min'))
  await expect.poll(span).toBeCloseTo(full / 2.25, 2)
  await inside('Zoom out').click()
  await expect.poll(span).toBeCloseTo(full / 1.5, 2)
  await inside('Done').click()
  await expect(launch).toBeFocused()
  await expect(button(page, 'Play')).toBeVisible()
  await expect(time).toHaveValue(held)
  await expect(speed).toHaveValue('0.1')
  await launch.click()
  await inside('Full flight').press('Enter')
  await expect.poll(span).toBe(full)
  await button(page, 'Play').click()
  await expect(controls).toBeHidden()
  await expect(time).not.toHaveValue(held)
})

async function guidedTrial(page: Page) {
  await page.goto('/')
  for (const name of ['Pause', 'Explore', 'Inspect a Geminid', 'Edit experiment'])
    await button(page, name).click()
  const graph = page.getByRole('region', { name: 'Scientific graph' })
  const time = graph.getByRole('slider', { name: 'Flight time' })
  await expect(time).toHaveAttribute('aria-valuetext', '08:01:27.711 UTC')
  const cursor = await time.inputValue()
  await button(page, '316').click()
  await expect(graph.locator('.cursor-reading')).toHaveText('3,887 W')
  await expect(graph.locator('[data-curve]')).toHaveCount(2)
  await expect(graph.locator('[data-curve=thermal]')).toBeVisible()
  await expect(graph.locator('[data-curve=experiment]')).toBeVisible()
  return { graph, time, cursor }
}

test('direct time zoom and peak detail keep the original and trial on a shared clock', async ({
  page,
}) => {
  const { graph, time, cursor } = await guidedTrial(page)
  const readRange = () =>
    time.evaluate((el: HTMLInputElement) => [Number(el.min), Number(el.max)] as const)
  const full = await readRange()
  await button(page, 'Peak detail').click()
  const detail = await readRange()
  expect(detail[1] - detail[0]).toBeCloseTo(350, 2)
  expect(detail[0]).toBeLessThan(Number(cursor))
  expect(detail[1]).toBeGreaterThan(Number(cursor) + 61.4)
  await expect(time).toHaveValue(cursor)
  await button(page, 'Full flight').click()
  expect(await readRange()).toEqual(full)
  await expect(button(page, 'Zoom out of time range')).toBeDisabled()

  await button(page, 'Play').click()
  await button(page, 'Zoom into time range').click()
  await expect(button(page, 'Play')).toBeVisible()
  const held = await time.inputValue()
  const zoomed = await readRange()
  expect(zoomed[1] - zoomed[0]).toBeCloseTo((full[1] - full[0]) / 1.5, 2)
  await button(page, 'Zoom out of time range').click()
  expect(await readRange()).toEqual(full)
  await expect(time).toHaveValue(held)
  await expect(graph.getByRole('combobox', { name: 'Graph quantity' })).toHaveValue('power')
})

test('a pending Thermal replacement cannot become an implicit trial baseline', async ({ page }) => {
  await delayOneReply(page)
  const { graph, time, cursor } = await guidedTrial(page)
  await showModels(page)
  await page.getByLabel('CAMO photometry').check()
  await expect(graph.locator('[data-curve=experiment]')).toBeVisible()
  await expect(graph.locator('[data-curve=thermal]')).toHaveCount(0)
  await expect(button(page, 'Peak detail')).toHaveCount(0)
  await expect(time).not.toHaveAccessibleDescription(/Thermal/)
  await button(page, 'Revert settings').click()
  await expect(graph.locator('[data-curve=thermal]')).toBeVisible()
  await expect(button(page, 'Peak detail')).toBeEnabled()
  await expect(time).toHaveValue(cursor)
})

test('an applied meteor stands alone until re-edited, then supplies its own baseline', async ({
  page,
}) => {
  const { graph, time, cursor } = await guidedTrial(page)
  await button(page, 'Apply to sky').click()
  await page
    .locator('dialog.meteor-dialog[open]')
    .getByRole('button', { name: 'Apply to sky' })
    .click()
  await expect(graph.locator('[data-curve]')).toHaveCount(1)
  await expect(graph.locator('.legend')).toContainText('Applied')
  await expect(button(page, 'Peak detail')).toHaveCount(0)
  await button(page, '1,000').click()
  await expect(graph.locator('[data-curve=applied]')).toBeVisible()
  await expect(graph.locator('[data-curve=experiment]')).toBeVisible()
  await expect(graph.locator('[data-curve=thermal]')).toHaveCount(0)
  await expect(graph.locator('.legend')).toContainText('Trial · 1,000 mg')
  await button(page, 'Peak detail').click()
  await button(page, 'Chart readings').click()
  const readings = page.getByRole('region', { name: 'Chart readings' })
  await expect(readings.locator('dt')).toHaveText(['Trial', 'Applied'])
  const applied = readings.locator('dd').last()
  await expect(applied.locator('[aria-hidden=true]')).toHaveText('3,887 W')
  await expect(applied.locator('.ui-sr-only')).toHaveText('3,887 watts')
  await button(page, 'Close chart readings').click()
  await showModels(page)
  await button(page, 'Compare').click()
  await expect(graph.locator('[data-curve=applied]')).toHaveCount(0)
  await expect(graph.locator('[data-curve=thermal]')).toBeVisible()
  await expect(graph.locator('[data-curve=experiment]')).toBeVisible()
  await expect(time).toHaveValue(cursor)
})

test.describe('phone inspection timeline', () => {
  test.use({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true })
  test('the temporary header preserves the plot, cursor and camera through repeated taps and rotation', async ({
    page,
  }) => {
    test.setTimeout(60000)
    await page.goto('/')
    for (const name of ['Pause', 'Explore', 'Inspect a Geminid']) await button(page, name).tap()
    await expect(page.getByRole('dialog')).toHaveCount(0)
    await showFlightGraph(page)
    const time = page.getByRole('slider', { name: 'Flight time' })
    await expect(time).toHaveAttribute('aria-valuetext', '08:01:27.711 UTC')
    const cursor = await time.inputValue()
    const launch = button(page, 'Zoom graph')
    const picker = page.getByLabel('Graph quantity')
    const plot = page.locator('.flight-plot .graph')
    const header = page.locator('.plot-head')
    const group = page.getByRole('group', { name: 'Graph zoom' })
    const zoomIn = group.getByRole('button', { name: 'Zoom in' })
    const frame = async () =>
      page.evaluate(
        () =>
          new Promise<void>((resolve) =>
            requestAnimationFrame(() => requestAnimationFrame(() => resolve())),
          ),
      )
    for (const [width, height, metric] of [
      [390, 844, 'power'],
      [320, 568, 'solid'],
      [568, 320, 'density'],
    ] as const) {
      await page.setViewportSize({ width, height })
      await picker.selectOption(metric)
      await frame()
      const ring = page.locator('.head-ring')
      await expect(ring).toBeVisible()
      // Showing the graph (or rotating) changes the sky's usable area.
      // Wait for the renderer to present that framing before testing whether
      // the temporary zoom controls move the plot or the meteor.
      await expect
        .poll(async () => {
          const center = await flightPreview(page)
          const rect = (await ring.boundingBox())!
          return Math.max(
            Math.abs(rect.x + rect.width / 2 - center.x),
            Math.abs(rect.y + rect.height / 2 - center.y),
          )
        })
        .toBeLessThan(2)
      const before = await plot.boundingBox()
      const head = await ring.boundingBox()
      const noOverflow = () => header.evaluate((el) => el.scrollWidth <= el.clientWidth + 1)
      expect(await noOverflow()).toBe(true)
      await launch.tap()
      await expect(picker).toBeHidden()
      await expect(zoomIn).toBeFocused()
      await zoomIn.tap()
      await frame()
      expect(await noOverflow()).toBe(true)
      expect(await plot.boundingBox()).toEqual(before)
      expect(await ring.boundingBox()).toEqual(head)
      await button(page, 'Done').tap()
      await expect(launch).toBeFocused()
      await expect(picker).toHaveValue(metric)
      await expect(time).toHaveValue(cursor)
    }
    await launch.tap()
    for (let n = 0; n < 14 && (await zoomIn.isEnabled()); n++) await zoomIn.tap()
    await expect(zoomIn).toBeDisabled()
    await expect(group).toContainText('Span 20 ms')
    await page.setViewportSize({ width: 1024, height: 768 })
    await page.keyboard.press('Escape')
    await expect(launch).toBeFocused()
    await expect(time).toHaveValue(cursor)
    expect(Number(await time.getAttribute('max')) - Number(await time.getAttribute('min'))).toBe(20)
  })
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
