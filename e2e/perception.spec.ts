import { openObservationSettings, setupTab } from './setupRoutes'
import type { PreviewRect } from '../src/observer/view'
import { openActivity } from './observationRoutes'
import { openTool } from './tools'
import { test, expect, type Page } from '../tools/release/browser'

const button = (p: Page, name: string) => p.getByRole('button', { name, exact: true })
const label = (p: Page, name: string) =>
  p.getByLabel(name, { exact: true }).filter({ visible: true })
async function open(p: Page, touch = false, trial = true) {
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
  await label(p, 'Start time (UTC)').fill('08:01:26')
  await setupTab(p, 'Meteors')
  await label(p, 'Show Geminid flights').check()
  await label(p, 'Sky model').selectOption('thermal')
  await run('Restart observation')
  if (touch) await run('Geminids activity')
  else await openActivity(p)
  await run('Inspect flight', 'Models', 'Jump to thermal emission peak', 'Watch')
  if (trial) {
    await openTool(p, 'Illumination')
    await run('Try 1 kg fireball')
    await expect(p.getByTestId('flash-mag')).toHaveText('−9.48')
  } else await openTool(p, 'After flight')
  await run('Study recovery')
  await expect(button(p, 'Play recovery')).toBeVisible()
  return run
}
test.afterEach(async ({ page }) => {
  expect(await page.pageErrors()).toEqual([])
  expect(
    (await page.consoleMessages()).filter((m) => m.type() === 'error').map((m) => m.text()),
  ).toEqual([])
  await expect(page.locator('vite-error-overlay')).toHaveCount(0)
})
async function patch(page: Page, x: number, y: number) {
  await page.evaluate(
    () =>
      new Promise<void>((done) => requestAnimationFrame(() => requestAnimationFrame(() => done()))),
  )
  return page.screenshot({
    clip: { x: Math.round(x) - 6, y: Math.round(y) - 6, width: 12, height: 12 },
    scale: 'css',
  })
}
async function brightest(page: Page, png: Buffer) {
  return page.evaluate(async (bytes) => {
    const bitmap = await createImageBitmap(new Blob([new Uint8Array(bytes)], { type: 'image/png' }))
    const ctx = new OffscreenCanvas(12, 12).getContext('2d')!
    ctx.drawImage(bitmap, 0, 0)
    bitmap.close()
    const pixels = ctx.getImageData(0, 0, 12, 12).data
    let best = 0
    for (let i = 1; i < pixels.length; i += 4) best = Math.max(best, pixels[i]!)
    return best
  }, Array.from(png))
}

for (const path of ['directly', 'through Flight'] as const) {
  test(
    'continuing from the Recovery peak ' + path + ' preserves the configured start',
    async ({ page: p }) => {
      await p.goto('/')
      const click = (name: string) => button(p, name).click()
      await click('Pause')
      await click('Explore')
      await click('Inspect a Geminid')
      await expect(p.getByLabel('Flight time', { exact: true })).toHaveAttribute(
        'aria-valuetext',
        '08:01:27.711 UTC',
      )
      await openTool(p, 'After flight')
      await click('Study recovery')
      await expect(button(p, 'Play recovery')).toBeVisible()
      if (path === 'through Flight') await click('Back to flight')
      await click('Other exits')
      await click('Continue from here')
      await expect(button(p, 'Play')).toBeVisible()
      await expect(label(p, 'Simulation UTC')).toHaveAttribute('datetime', /T08:01:27.000Z/)
      await openObservationSettings(p)
      await expect(label(p, 'Start time (UTC)')).toHaveValue('08:01:26')
      await click('Close observation settings')
      await click('Rewind 10 seconds')
      await expect(label(p, 'Simulation UTC')).toHaveAttribute('datetime', /T08:01:26.000Z/)
    },
  )
}

test.describe('Fixed-gaze observer', () => {
  test.use({ viewport: { width: 1280, height: 800 } })
  for (const fallback of [false, true]) {
    test(
      (fallback ? '8-bit' : 'float') +
        ' changes the faint target and reproduces its pixels after a skipped flash',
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
        const loss = page.getByTestId('eye-deficit')
        const age = page.getByTestId('recovery-age')
        await expect(loss).toHaveText('0.5537')
        await run('Before')
        await expect(loss).toHaveText('0')
        await expect(age).toHaveText('−3.101 s')
        await run('+1s', 'Target', 'HIP 760', 'Center star')
        await expect(page.getByTestId('target-margin')).toHaveText(/^−/)
        const marker = page.getByRole('img', { name: 'Test star marker' })
        // The optical center follows the available sky beside the Flyout.
        const preview = JSON.parse(
          (await page.locator('.ui-study').getAttribute('data-preview'))!,
        ) as PreviewRect
        const center = Math.round(preview.left + preview.width / 2)
        await expect
          .poll(async () => {
            const box = (await marker.boundingBox())!
            return Math.round(box.x + box.width / 2)
          })
          .toBe(center)
        const pos = await marker.boundingBox()
        const star = () => patch(page, pos!.x + pos!.width / 2, pos!.y + pos!.height / 2)
        await run('Mark star')
        const after = await star()
        const value = await loss.innerText()
        await run('Observer B')
        await expect(loss).toHaveText('0')
        await expect(age).toHaveText('+1.000 s')
        await expect(page.getByTestId('target-margin')).toHaveText(/^\+/)
        expect(await brightest(page, await star())).toBeGreaterThan(
          (await brightest(page, after)) + 8,
        )
        await run('Observer A', 'Before', '+10s', '+1s')
        await expect(loss).toHaveText(value)
        expect((await star()).equals(after)).toBe(true)
        await run('Diagnostic')
        await expect(loss).toHaveText(value)
        await run('Adaptation', 'Jump to star recovery')
        await expect(age).toHaveText(/^\+1\.9\d\d s/)
        await run('HIP 104756')
        await expect(button(page, 'Jump to star recovery')).toHaveAccessibleDescription(
          /^First above threshold 13\.3\d+ seconds after flight end/,
        )
        await run('Jump to star recovery')
        await expect(age).toHaveText(/^\+13\.3\d\d s/)
        await run('Response', 'Within 0.05 mag · Jump to observer recovery')
        await expect(age).toHaveText('+17.074 s')
        await run('Back to flight')
        await expect(page.getByLabel('Flight time', { exact: true })).toHaveAttribute(
          'aria-valuetext',
          '08:01:28.297 UTC',
        )
        await expect(label(page, 'Playback speed')).toHaveValue('0.1')
        await run('Back to observation')
        await expect(label(page, 'Simulation UTC')).toHaveAttribute(
          'datetime',
          '2026-12-14T08:01:26.000Z',
        )
      },
    )
  }
  test('camera, physical exposure and the delayed reaction remain independent', async ({
    page,
  }) => {
    const run = await open(page)
    await run('Gaze', '+5s')
    const dose = page.getByTestId('eye-dose'),
      loss = page.getByTestId('eye-deficit')
    const at = await dose.innerText()
    expect(at).toContain('7,013')
    await page.mouse.move(600, 300)
    await page.mouse.down()
    await page.mouse.move(780, 340, { steps: 6 })
    await page.mouse.up()
    await expect(dose).toHaveText(at)
    await run('Use camera direction')
    await expect(dose).not.toHaveText(at)
    await run('Look away')
    await expect(dose).toHaveText(/221\.8/)
    await expect(page.getByTestId('eye-recovered')).toHaveText('Throughout')
    await expect(button(page, 'Jump to peak illuminance')).toContainText('Peak illuminance')
    await expect(button(page, 'Jump to peak sensitivity loss')).toContainText(
      'Peak sensitivity loss',
    )
    await run('Copy A to B', 'Observer B', 'Face meteor', 'Response')
    await label(page, 'Starting state').selectOption('bright')
    await run('Before')
    await expect(loss).toHaveText('3')
    await run('Data')
    const chances = page.locator('dl').filter({ hasText: 'Fully adapted baseline' })
    await expect(chances).toContainText('At current time')
    const baseline = chances.locator('dd').first()
    const current = chances.locator('dd').last()
    const before = await baseline.innerText()
    expect(parseFloat(before)).toBeGreaterThan(parseFloat(await current.innerText()))
    await run('Emission peak')
    await expect(baseline).toHaveText(before)
    await expect(current).not.toHaveText(before)
    await run('+5s')
    await expect(dose).toHaveCount(0)
    await run('Gaze')
    await expect(dose).toHaveText(at)
    await page.keyboard.press('b')
    await expect(dose).toHaveText(/221\.8/)
    await run('Face meteor', 'Emission peak', 'Response')
    const glare = await page.getByTestId('eye-limit').innerText()
    await label(page, 'Eye glare').uncheck()
    await expect(page.getByTestId('eye-limit')).not.toHaveText(glare!)
    await expect(loss).toHaveText('0.5537')
    await page.getByRole('slider', { name: 'Response', exact: true }).press('Home')
    await expect(loss).toHaveText('0')
    await run('Reset observer A', 'Target', 'Custom at gaze')
    await label(page, 'Magnitude V').press('End')
    const crossing = button(page, 'Jump to star recovery')
    await expect(crossing).toBeDisabled()
    await expect(crossing).toHaveAccessibleDescription(/Below threshold throughout the 10 minutes/)
    await run('HIP 112519')
    await expect(crossing).toHaveAccessibleDescription(/Already above threshold/)
    await expect(crossing).toBeEnabled()
    // Alpha Centauri never rises at the Chicago site.
    await label(page, 'Catalog ID').fill('71683')
    await run('Find star')
    await expect(crossing).toHaveAccessibleDescription(/Search stopped at an obstruction/)
    await expect(crossing).toBeDisabled()
    await expect(page.getByText(/Below threshold throughout the 10 minutes/)).toHaveCount(0)
    await label(page, 'Catalog ID').fill('999999')
    await run('Find star')
    await expect(label(page, 'Catalog ID')).toHaveAccessibleDescription(
      /No match in the local catalog/,
    )
    await expect(label(page, 'Catalog ID')).toHaveAttribute('aria-invalid', 'true')
    const id = label(page, 'Catalog ID')
    await id.fill('0')
    await expect(id).not.toHaveAttribute('aria-invalid', 'false')
    await expect(id).toHaveJSProperty('valueAsNumber', 0)
    expect(await id.evaluate((el) => el.matches(':invalid'))).toBe(true)
    await id.fill('104756')
    await expect(id).not.toHaveAttribute('aria-invalid', 'true')
    await expect(id).toHaveAccessibleDescription('Hipparcos identifier')
  })
  test('resumes the selected star, both gazes and time after editing flight mass', async ({
    page,
  }) => {
    const run = await open(page)
    await run('Gaze', 'Look away', 'Observer B', 'Target', 'HIP 760', 'Mark star', '10 min', '+5s')
    await label(page, 'Recovery speed').selectOption('5')
    const age = page.getByTestId('recovery-age')
    const oldTime = await label(page, 'Recovery time').inputValue()
    await run('Back to flight', 'Edit trial')
    const mass = label(page, 'Mass')
    await mass.fill('100')
    await mass.press('Enter')
    await expect(page.getByText(/Experiment ready/)).toBeVisible()
    await run('Close panel')
    await page.keyboard.press('o')
    await expect(button(page, 'Play recovery')).toBeVisible()
    await expect(age).toHaveText('+5.000 s')
    await expect(label(page, 'Recovery time')).not.toHaveValue(oldTime)
    await expect(label(page, 'Recovery speed')).toHaveValue('5')
    await expect(label(page, 'Recovery graph')).toHaveValue('margin')
    for (const name of ['Observer B', 'Reference', 'Target', 'HIP 760', '10 min']) {
      await expect(button(page, name)).toHaveAttribute('aria-pressed', 'true')
    }
    await expect(button(page, 'Mark star')).toHaveAttribute('aria-pressed', 'false')
    await run('Gaze')
    const gazeB = Number(await label(page, 'Gaze azimuth').inputValue())
    await run('Observer A')
    const gazeA = Number(await label(page, 'Gaze azimuth').inputValue())
    expect(Math.abs(gazeB - gazeA)).toBeCloseTo(180, 1)
    await run('Observer B', 'Reset study')
    await page
      .getByRole('dialog', { name: 'Reset this study?' })
      .getByRole('button', { name: 'Reset study' })
      .click()
    for (const name of [
      'Observer A',
      'Adaptation',
      'Target',
      '60 s',
      'Emission peak',
      'Target marker',
    ]) {
      await expect(button(page, name)).toHaveAttribute('aria-pressed', 'true')
    }
    await expect(label(page, 'Recovery graph')).toHaveValue('margin')
    await expect(label(page, 'Recovery speed')).toHaveValue('1')
    await expect(button(page, 'Play recovery')).toBeVisible()
  })
  test('J/L follow the recovery timeline with explicit fine and coarse overrides', async ({
    page,
  }) => {
    const run = await open(page)
    const age = page.getByTestId('recovery-age')
    await run('Flash', 'Flight end')
    await page.keyboard.press('l')
    await expect(age).toHaveText('+0.010 s')
    await run('Back 10 milliseconds')
    await expect(age).toHaveText('+0.000 s')
    await run('60 s')
    await page.keyboard.press('l')
    await expect(age).toHaveText('+1.000 s')
    await page.keyboard.press('Shift+l')
    await expect(age).toHaveText('+11.000 s')
    await run('10 min')
    await page.keyboard.press('j')
    await expect(age).toHaveText('+1.000 s')
    await page.keyboard.press('Alt+j')
    await expect(age).toHaveText('+0.990 s')
  })
  test('the Observation shortcut works through accelerated replay and long seeks', async ({
    page,
  }) => {
    const run = await open(page, false, false)
    const age = page.getByTestId('recovery-age')
    await expect(page.getByTestId('eye-recovered')).toHaveText('Throughout')
    await run('Flash', 'Before')
    await label(page, 'Recovery time').press('ArrowRight')
    await expect(age).toHaveText('−2.426 s')
    await run('10 min')
    await label(page, 'Recovery speed').selectOption('120')
    await run('Replay recovery')
    await expect(button(page, 'Pause recovery')).toBeVisible()
    await expect(age).toHaveText('+10:00', { timeout: 10000 })
    await expect(button(page, 'Play recovery')).toBeVisible()
    await run('Flash', 'Loop recovery', 'Replay recovery')
    await expect(button(page, 'Pause recovery')).toBeVisible()
    await run('Pause recovery', 'Before')
    await page.keyboard.press('o')
    await expect(page.getByLabel('Flight time', { exact: true })).toHaveAttribute(
      'aria-valuetext',
      '08:01:27.711 UTC',
    )
    await page.keyboard.press('o')
    await expect(button(page, 'Play recovery')).toBeVisible()
    await expect(age).toHaveText('−2.436 s')
    await expect(button(page, 'Flash')).toHaveAttribute('aria-pressed', 'true')
    await expect(button(page, 'Loop recovery')).toHaveAttribute('aria-pressed', 'true')
  })
})
test.describe('Recovery on a phone', () => {
  test.use({ viewport: { width: 390, height: 844 }, hasTouch: true })
  test('switches target, observer and conditions without changing the playhead', async ({
    page,
  }) => {
    const run = await open(page, true)
    await run('More', '+5s', 'Collapse Observer settings')
    await expect(button(page, 'Observer A settings')).toBeFocused()
    await run('Observer A settings')
    await expect(page.locator('.study-editor')).toBeFocused()
    await expect(button(page, 'Target marker')).toBeHidden()
    await run('Target', 'HIP 104756')
    await expect(page.getByTestId('target-margin')).toHaveText('−0.052 mag')
    await run('Observer B')
    await expect(page.getByTestId('target-margin')).toHaveText(/^\+/)
    await expect(button(page, 'Copy B to A')).toHaveAccessibleDescription(
      'Copy gaze and response settings. Keep the shared target.',
    )
    await run('Collapse Observer settings')
    await expect(button(page, 'Observer B settings')).toBeFocused()
    await run('Observer B settings', 'Observer A', 'Collapse Observer settings')
    await expect(button(page, 'Observer A settings')).toBeFocused()
    await run('More')
    await expect(button(page, 'Target marker')).toBeVisible()
    await run('Close more actions', 'Observing conditions')
    await label(page, 'Sky brightness preset').selectOption({ label: 'Urban' })
    await run('Close observer panel')
    await expect(page.getByTestId('recovery-age')).toHaveText('+5.000 s')
    await page.setViewportSize({ width: 320, height: 568 })
    for (const c of await page
      .getByRole('region', { name: 'Recovery timeline' })
      .locator('button:visible,select:visible')
      .all())
      await expect(c).toBeInViewport()
    await run('Back to flight', 'Back to observation')
    await expect(button(page, 'Inspect flight')).toBeVisible()
  })
})
