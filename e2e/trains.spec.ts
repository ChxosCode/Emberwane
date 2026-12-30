import { openObservationSettings, setupTab } from './setupRoutes'
import { openActivity } from './observationRoutes'
import { test, expect, type Page } from '../tools/release/browser'

const button = (page: Page, name: string) => page.getByRole('button', { name, exact: true })
const label = (page: Page, name: string) =>
  page.getByLabel(name, { exact: true }).filter({ visible: true })
async function open(page: Page, thermal = true, touch = false) {
  const run = async (...names: string[]) => {
    for (const name of names) {
      const b = button(page, name)
      if (touch) await b.tap()
      else await b.click()
    }
  }
  await page.goto('/')
  await run('Pause')
  if (touch) await openObservationSettings(page, 'tap')
  else await openObservationSettings(page)
  await label(page, 'Start time (UTC)').fill('08:01:26')
  await setupTab(page, 'Meteors')
  await label(page, 'Show Geminid flights').check()
  if (thermal) {
    await label(page, 'Sky model').selectOption('thermal')
    await label(page, 'Breakup').selectOption('erosion')
  }
  await run('Restart observation')
  if (touch) await run('Geminids activity')
  else await openActivity(page)
  await run('Inspect flight')
  if (thermal) await run('Models', 'Jump to thermal emission peak', 'Watch')
  return run
}

test.afterEach(async ({ page }) => {
  expect(await page.pageErrors()).toEqual([])
  expect(
    (await page.consoleMessages()).filter((m) => m.type() === 'error').map((m) => m.text()),
  ).toEqual([])
  await expect(page.locator('vite-error-overlay')).toHaveCount(0)
})
async function frame(page: Page) {
  await page.evaluate(
    () =>
      new Promise<void>((done) => requestAnimationFrame(() => requestAnimationFrame(() => done()))),
  )
  // The projected sky now reserves the Flyout's actual width on the left.
  const box = (await page.locator('.study-stack').boundingBox())!
  const center = (box.x + box.width + page.viewportSize()!.width) / 2
  return page.screenshot({
    clip: { x: Math.round(center) - 145, y: 265, width: 290, height: 240 },
    scale: 'css',
  })
}

test.describe('Atmospheric replay', () => {
  test.use({ viewport: { width: 1280, height: 800 } })
  test('both graph windows expose each arrow step after the compact clock starts rounding', async ({
    page,
  }) => {
    await page.goto('/')
    for (const name of ['Pause', 'Explore', 'Follow a persistent train'])
      await button(page, name).click()
    await expect(page.getByRole('dialog')).toHaveCount(0, { timeout: 15000 })
    const time = label(page, 'Time after flight')
    const age = page.getByTestId('train-age')
    await expect(time).toHaveAttribute('aria-valuetext', '60 seconds after flight end')
    await time.press('ArrowRight')
    await expect(time).toHaveAttribute('aria-valuetext', '60.1 seconds after flight end')
    await expect(age).toHaveText('+1:00')
    await button(page, 'First 30 seconds').click()
    await button(page, '+10s').click()
    await time.press('ArrowRight')
    await expect(time).toHaveAttribute('aria-valuetext', '10.01 seconds after flight end')
    await expect(age).toHaveText('+0:10')
    await time.press('ArrowLeft')
    await expect(time).toHaveAttribute('aria-valuetext', '10 seconds after flight end')
  })

  test('source light is independent of extinction and display gain while received light responds to extinction', async ({
    page,
  }) => {
    await page.goto('/')
    for (const name of ['Pause', 'Explore', 'Follow a persistent train'])
      await button(page, name).click()
    await expect(page.getByRole('dialog')).toHaveCount(0, { timeout: 15000 })
    await expect(page.getByTestId('train-age')).toHaveText('+1:00')
    const enhanced = button(page, 'Enhanced')
    await expect(enhanced).toHaveAttribute('aria-pressed', 'true')
    await expect(enhanced).toContainText('40×')
    await expect(enhanced).toHaveAccessibleDescription(/40×.*detection stay unchanged/)
    const received = page.getByTestId('train-flux')
    await expect(received).toBeVisible()
    await expect(received.locator('..')).toHaveAccessibleName(/Received light/i)
    const time = label(page, 'Time after flight')
    await expect(time).toHaveAccessibleDescription(/Source light.*relative.*Afterglow.*Persistent/)
    const readings = page.getByRole('region', { name: 'Chart readings' })
    const sourceLight = async () => {
      await button(page, 'Chart readings').click()
      const value = await readings.locator('dl').innerText()
      await button(page, 'Close chart readings').click()
      return value
    }
    const source = await sourceLight()
    const flux = await received.innerText()
    await enhanced.click()
    await expect(received).toHaveText(flux)
    expect(await sourceLight()).toBe(source)
    await button(page, 'Observing conditions').click()
    await label(page, 'Extinction coefficient').press('End')
    await expect(received).not.toHaveText(flux)
    expect(parseFloat(await received.innerText())).toBeLessThan(parseFloat(flux))
    expect(await sourceLight()).toBe(source)
    await expect(page.getByTestId('train-age')).toHaveText('+1:00')
  })
  test('reproduces the same sky after transport edits and nonsequential seeks', async ({
    page,
  }) => {
    const run = await open(page)
    const time = await page.getByLabel('Flight time', { exact: true }).inputValue()
    await page.keyboard.press('d')
    await run('Simulate persistent train', 'Enhanced')
    const age = page.getByTestId('train-age')
    await expect(age).toHaveText('+1:00')
    await expect(page.getByTestId('train-drift')).toHaveText('1,124 m')
    await label(page, 'Train camera').selectOption('fixed')
    const lit = await frame(page)
    await run('Still')
    await expect(page.getByTestId('train-drift')).toHaveText('0 m')
    expect(lit.equals(await frame(page))).toBe(false)
    await run('East')
    await expect(page.getByTestId('train-drift')).toHaveText(/1,8\d\d m/)
    await run('Shear', '+15m', '+1m')
    expect(lit.equals(await frame(page))).toBe(true)
    await run('Deposits')
    await expect(page.getByTestId('band-mass')).toHaveText('59.79 mg')
    await run('Light')
    await label(page, 'Persistent').press('Home')
    await label(page, 'Afterglow').press('Home')
    await expect(page.getByTestId('train-flux')).toHaveText('0')
    await expect(button(page, 'Fit train')).toBeDisabled()
    const dark = await frame(page)
    const change = await page.evaluate(
      async ([a, b]) => {
        const canvas = new OffscreenCanvas(290, 240)
        const ctx = canvas.getContext('2d')!
        async function read(bytes: number[]) {
          const bitmap = await createImageBitmap(
            new Blob([new Uint8Array(bytes)], { type: 'image/png' }),
          )
          ctx.drawImage(bitmap, 0, 0)
          bitmap.close()
          return ctx.getImageData(0, 0, 290, 240).data
        }
        const l = await read(a!),
          d = await read(b!)
        let n = 0
        for (let i = 0; i < l.length; i += 4) if (l[i]! > d[i]! + 24) n++
        return n
      },
      [Array.from(lit), Array.from(dark)],
    )
    expect(change).toBeGreaterThan(600)
    await run('Reset train', '+2m', 'Back to flight')
    await expect(page.getByLabel('Flight time', { exact: true })).toHaveValue(time)
    await expect(label(page, 'Playback speed')).toHaveValue('0.1')
    await run('Tools', 'After flight', 'Resume train')
    await expect(age).toHaveText('+2:00')
    await run('End experiment')
    await expect(button(page, 'Watch')).toHaveAttribute('aria-pressed', 'true')
    await run('Back to observation')
    await expect(label(page, 'Field of view')).toHaveValue('72')
    await expect(label(page, 'Breakup')).toHaveValue('erosion')
  })

  test('supports a Thermal comparison, the short range, acceleration and a fresh entry', async ({
    page,
  }) => {
    const run = await open(page, false)
    await run(
      'Tools',
      'After flight',
      'Use Thermal',
      'Simulate persistent train',
      'First 30 seconds',
      '+2s',
    )
    const age = page.getByTestId('train-age')
    await expect(age).toHaveText('+2.000 s')
    await label(page, 'Time after flight').press('ArrowRight')
    await expect(age).toHaveText('+2.010 s')
    await run('Original path')
    await expect(page.locator('svg.paths')).toBeVisible()
    await page.keyboard.press('l')
    await expect(age).toHaveText('+3.010 s')
    await run('Back 1 second')
    await expect(age).toHaveText('+2.010 s')
    await page.keyboard.press('Shift+l')
    await expect(age).toHaveText('+1:02')
    await expect(button(page, 'First 30 seconds')).toHaveAccessibleDescription(
      'Showing all 15 minutes. First 30 seconds moves the cursor to flight end.',
    )
    await page.keyboard.press('j')
    await expect(age).toHaveText('+0:52')
    await page.keyboard.press('Alt+j')
    await expect(age).toHaveText('+0:51')
    await run('+10m')
    await label(page, 'Train speed').selectOption('120')
    await run('Play train')
    await expect(page.getByText('Selected meteor only')).toBeVisible()
    await expect(age).toHaveText('+15:00')
    await expect(button(page, 'Play train')).toBeVisible()
    await run('Emission peak', 'Back to flight')
    await expect(page.getByLabel('Flight time', { exact: true })).toHaveAttribute(
      'aria-valuetext',
      '08:01:27.711 UTC',
    )
    await run('Next entry')
    await expect(button(page, 'Watch')).toHaveAttribute('aria-pressed', 'true')
    await run('Back to observation')
    await expect(label(page, 'Sky model')).toHaveValue('empirical')
  })
})

test.describe('Train on a phone', () => {
  test.use({ hasTouch: true, viewport: { width: 390, height: 844 } })
  test('opens settings even when the Geminid entries were expanded', async ({ page }) => {
    const run = await open(page, true, true)
    await run('Tools', 'After flight', 'Simulate persistent train', 'Still', 'Data')
    await expect(page.getByTestId('train-drift')).toHaveText('0 m')
    await run('Wind')
    const wind = label(page, 'East wind at 90 km')
    await expect(wind).toHaveAccessibleDescription('meters per second')
    await wind.fill('200')
    await wind.press('Tab')
    await expect(wind).toHaveValue('200')
    await expect(wind).toHaveAccessibleDescription(
      /negative 100 to 100 meters per second.*Last applied 0 meters per second/,
    )
    await wind.press('Escape')
    await expect(wind).toHaveValue('0')
    await wind.fill('100')
    await wind.press('Enter')
    await expect(wind).toHaveValue('100')
    await run(
      'Collapse Train settings',
      'More',
      '+5m',
      'More',
      'Fit train',
      'More',
      'Enhanced',
      'Close more actions',
      'Observing conditions',
    )
    await expect(button(page, 'Reset conditions')).toBeVisible()
    await run('Close train panel')
    await page.setViewportSize({ width: 320, height: 568 })
    const timeline = page.getByRole('region', { name: 'Train timeline' })
    await expect(timeline.locator('.caption')).toHaveText('Source light · relative')
    await expect(timeline.locator('.caption')).toBeInViewport({ ratio: 1 })
    await expect(page.getByTestId('train-age')).toBeInViewport({ ratio: 1 })
    for (const control of await timeline.locator('button:visible,select:visible').all()) {
      await expect(control).toBeInViewport({ ratio: 1 })
    }
    await run('More', 'Loop train', 'Close more actions', 'Back to flight', 'Back to observation')
    await expect(button(page, 'Inspect flight')).toBeVisible()
  })
})
