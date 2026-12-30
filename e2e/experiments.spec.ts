import { openObservationSettings, setupTab } from './setupRoutes'
import { openActivity } from './observationRoutes'
import { expect, test, type Page } from '../tools/release/browser'
import { showModels, expectFlightModel, openTool } from './tools'

const button = (page: Page, name: string) => page.getByRole('button', { name, exact: true })
const field = (page: Page, name: string) => page.getByRole('spinbutton', { name, exact: true })
const trial = (page: Page) => button(page, 'Experiment')

async function referenceFlight(page: Page, mobile = false) {
  await page.goto('/')
  await button(page, 'Pause').click()
  await openObservationSettings(page)
  await page.getByLabel('Start time (UTC)').fill('08:00:00')
  await setupTab(page, 'Meteors')
  await page.getByLabel('Show Geminid flights').check()
  await button(page, 'Restart observation').click()
  if (mobile) await button(page, 'Geminids activity').tap()
  else await openActivity(page)
  await button(page, 'All sky').click()
  await button(page, 'Next reference sighting').click()
  await showModels(page)
  await expect(button(page, 'Thermal')).toBeEnabled()
  await expect(page.getByLabel('Flight time')).toHaveAttribute('aria-valuetext', '08:01:27.462 UTC')
}

async function edit(page: Page, name: string, value: string) {
  const input = field(page, name)
  await input.fill(value)
  await input.press('Enter')
}

async function ready(page: Page, curves = 2) {
  await expect(page.getByText(/Experiment ready/)).toBeVisible()
  await expectFlightModel(page, 'experiment')
  await expect(page.locator('g[data-curve]')).toHaveCount(curves)
  await expect(page.locator('g[data-curve=thermal]')).toHaveCount(1)
  await expect(page.locator('g[data-curve=experiment]')).toHaveCount(1)
}

test.afterEach(async ({ page }) => {
  expect(await page.pageErrors()).toEqual([])
  expect(
    (await page.consoleMessages()).filter((m) => m.type() === 'error').map((m) => m.text()),
  ).toEqual([])
})

test('rapid edits use the latest physical inputs and reset restores the thermal original', async ({
  page,
}) => {
  await referenceFlight(page)
  const graph = page.getByLabel('Graph quantity')
  const time = page.getByLabel('Flight time')
  await button(page, 'Entry').click()
  await graph.selectOption('mass')
  await button(page, 'Compare').click()
  await openTool(page, 'Edit experiment')
  await expect(button(page, 'Loop experiment')).toBeDisabled()
  await expect(page.locator('g[data-curve=experiment]')).toHaveCount(0)
  const originalMass = await field(page, 'Mass').inputValue()
  const originalSpeed = await field(page, 'Air-relative speed at entry').inputValue()
  // These are intentionally back-to-back. No waiting for intermediate
  // solves. The graph must agree with the final controls after the queue drains.
  await edit(page, 'Mass', '25')
  await page.getByLabel('Bulk density slider').press('End')
  await edit(page, 'Heat of ablation', '8.6')
  await edit(page, 'Air-relative speed at entry', '40.32')
  await edit(page, 'Mass', '332.75')
  await edit(page, 'Efficiency', '1.35')
  await ready(page, 4)
  await expect(time).toHaveValue('0')
  await expect(field(page, 'Bulk density')).toHaveValue('8000')
  await expect(field(page, 'Heat of ablation')).toHaveValue('8.6')
  await showModels(page)
  await expect(trial(page)).toContainText('332.75 mg')
  await expect(button(page, 'Thermal')).toContainText('110.73 mg')
  await graph.selectOption('velocity')
  await expect(trial(page)).toContainText('40.32 km/s')
  await expect(button(page, 'Thermal')).toContainText('35.219 km/s')
  await graph.selectOption('efficiency')
  await expect(trial(page)).toContainText('1.35 %')
  await expect(button(page, 'Thermal')).toContainText('0.7 %')
  await openTool(page, 'Edit experiment')
  await edit(page, 'Bulk density', '9000')
  await expect(field(page, 'Bulk density')).toHaveValue('9000')
  await expect(field(page, 'Bulk density')).toHaveAccessibleDescription(
    /100 to 8000 kilograms per cubic meter.*Last applied 8000 kilograms per cubic meter/,
  )
  await expect(button(page, 'Loop experiment')).toBeDisabled()
  await button(page, 'Reset entire experiment').click()
  await button(page, 'Reset experiment').click()
  await expect(page.locator('.correction')).toHaveCount(0)
  await expect(page.locator('g[data-curve=experiment]')).toHaveCount(0)
  await expect(page.locator('g[data-curve]')).toHaveCount(3)
  await expectFlightModel(page, 'empirical')
  await expect(field(page, 'Mass')).toHaveValue(originalMass)
  await expect(field(page, 'Air-relative speed at entry')).toHaveValue(originalSpeed)
  await expect(field(page, 'Bulk density')).toHaveValue('2000')
  await expect(button(page, 'Loop experiment')).toBeDisabled()
  await expect(time).toHaveValue('0')
})

test('experiment drafts survive blur, reject invalid input and support correction or cancellation', async ({
  page,
}) => {
  await referenceFlight(page)
  await openTool(page, 'Edit experiment')
  const mass = field(page, 'Mass')
  const notice = page.locator('.number-field').filter({ has: mass }).locator('[aria-live="polite"]')
  await expect(mass).toHaveAccessibleDescription('milligrams')
  await expect(field(page, 'Bulk density')).toHaveAccessibleDescription('kilograms per cubic meter')
  await expect(field(page, 'Air-relative speed at entry')).toHaveAccessibleDescription(
    'kilometers per second',
  )
  await expect(field(page, 'Heat of ablation')).toHaveAccessibleDescription(
    'megajoules per kilogram',
  )
  await expect(field(page, 'Efficiency')).toHaveAccessibleDescription('percent')
  await mass.fill('0.009')
  await expect(mass).toHaveAttribute('aria-invalid', 'true')
  await expect(notice).toBeEmpty()
  await expect(page.getByRole('alert')).toHaveCount(0)
  await mass.press('Tab')
  await expect(notice).toHaveText(
    'Mass. Enter a value from 0.01 to 1000000 milligrams. Last applied 110.7338 milligrams.',
  )
  await expect(mass).toHaveValue('0.009')
  await expect(mass).toHaveAttribute('aria-invalid', 'true')
  await expect(mass).toHaveAccessibleDescription(/0\.01 to 1000000 milligrams.*Last applied 110\./)
  await expect(page.locator('g[data-curve=experiment]')).toHaveCount(0)
  await edit(page, 'Mass', '100')
  await expect(notice).toBeEmpty()
  await ready(page)
  await mass.fill('')
  await mass.press('Enter')
  await expect(notice).toContainText('Last applied 100 milligrams.')
  await expect(mass).toBeFocused()
  await expect(mass).toHaveAccessibleDescription(/Last applied 100 milligrams/)
  await expect(button(page, 'Loop experiment')).toBeDisabled()
  await expect(page.getByText(/Experiment ready/)).toHaveCount(0)
  await mass.press('Escape')
  await expect(mass).toBeFocused()
  await expect(mass).toHaveValue('100')
  await expect(mass).toHaveAttribute('aria-invalid', 'false')
  await expect(mass).toHaveAccessibleDescription('milligrams')
  await expect(notice).toBeEmpty()
  await expect(page.locator('.correction')).toHaveCount(0)
  await ready(page)
  await mass.fill('220')
  await mass.press('Escape')
  await expect(mass).toHaveValue('100')
  await expect(button(page, 'Loop experiment')).toBeEnabled()
})

test('the smallest mass and density support precise edits and adjacent keyboard steps', async ({
  page,
}) => {
  await referenceFlight(page)
  await openTool(page, 'Edit experiment')
  const slider = page.getByLabel('Mass slider', { exact: true })
  const mass = field(page, 'Mass')
  const density = field(page, 'Bulk density')
  await expect(slider).toHaveAttribute('aria-valuetext', '110.7338 milligrams')
  await slider.press('End')
  await expect(mass).toHaveValue('1000000')
  await slider.press('Home')
  await expect(mass).toHaveValue('0.01')
  await slider.press('ArrowRight')
  const next = Number(await mass.inputValue())
  expect(next).toBeGreaterThan(0.01)
  expect(next).toBeLessThan(0.011)
  await slider.press('ArrowLeft')
  await expect(mass).toHaveValue('0.01')
  await page.getByLabel('Bulk density slider').press('Home')
  await expect(density).toHaveValue('100')
  await ready(page)
  await edit(page, 'Bulk density', '99')
  await expect(density).toHaveAccessibleDescription(
    /100 to 8000 kilograms per cubic meter.*Last applied 100 kilograms/,
  )
  await density.press('Escape')
  await expect(density).toHaveValue('100')
  await edit(page, 'Mass', '0.0223456789')
  await ready(page)
  await expect(mass).toHaveValue('0.0223456789')
  await expect(slider).toHaveAttribute('aria-valuetext', '0.0223456789 milligrams')
  await edit(page, 'Mass', '0')
  await expect(mass).toHaveAccessibleDescription(/Last applied 0\.0223456789 milligrams/)
  await mass.press('Escape')
  await expect(mass).toHaveValue('0.0223456789')
})

test('mass presets keep the cursor, distinguish received brightness from peak power and edit only mass', async ({
  page,
}) => {
  await page.goto('/')
  for (const name of ['Pause', 'Explore', 'Inspect a Geminid', 'Edit experiment']) {
    await button(page, name).click()
  }
  const results = page.getByRole('region', { name: 'Experiment results' })
  const time = page.getByLabel('Flight time', { exact: true })
  const mass = field(page, 'Mass')
  await expect(button(page, 'Original')).toHaveAttribute('aria-pressed', 'true')
  await button(page, '316').click()
  await ready(page)
  await expect(time).toHaveAttribute('aria-valuetext', '08:01:27.711 UTC')
  await expect(results).toContainText('2.86× brighter here')
  await expect(results).toContainText('Peak received · whole flight')
  await expect(results).toContainText('Peak received at 1.246 s after entry')
  await expect(results).toContainText('Thermal → Trial')
  await expect(results).toContainText('+0.37 → −0.77 mag')
  await expect(results.locator('.cursor')).toContainText('3,887 W')
  await expect(results.locator('.cursor')).toContainText('−0.67 mag')
  await expect(results.getByRole('button', { name: 'Apply to sky' })).toBeEnabled()
  const peak = results.getByRole('button', { name: 'Jump to experiment emission peak' })
  await expect(peak).toContainText('4,162 W')
  await expect(peak).toHaveAccessibleDescription(/4,162 W at 1\.240 s after entry/)
  await expect(peak).toContainText('61.4 ms ahead')
  await peak.click()
  await expect(results.locator('.cursor')).toContainText('4,162 W')
  await expect(time).toHaveAttribute('aria-valuetext', '08:01:27.772 UTC')

  await edit(page, 'Mass', '0.009')
  await expect(results).toBeHidden()
  await expect(button(page, 'Apply to sky')).toBeDisabled()
  await button(page, '316').click()
  await expect(mass).toHaveValue('316')
  await expect(mass).toHaveAttribute('aria-invalid', 'false')
  await edit(page, 'Bulk density', '1800')
  for (const [preset, value] of [
    ['50', '50'],
    ['1,000', '1000'],
    ['Original', '110.7338'],
  ] as const) {
    await button(page, preset).click()
    await expect(mass).toHaveValue(value)
    await expect(field(page, 'Bulk density')).toHaveValue('1800')
  }
  await ready(page)
})

test('zero efficiency leaves an inspectable dark solution and no light peak', async ({ page }) => {
  await referenceFlight(page)
  const time = page.getByLabel('Flight time')
  const t = await time.inputValue()
  const originalPower = await button(page, 'Thermal').innerText()
  await openTool(page, 'Edit experiment')
  await page.getByLabel('Efficiency slider').press('Home')
  await ready(page)
  await expect(field(page, 'Efficiency')).toHaveValue('0')
  await expect(page.getByRole('region', { name: 'Experiment results' })).toContainText(
    'This meteor produces no visible light.',
  )
  await expect(button(page, 'Jump to experiment emission peak')).toBeDisabled()
  await showModels(page)
  await expect(trial(page)).toContainText('0 W')
  await expect(button(page, 'Jump to experiment emission peak')).toBeDisabled()
  await button(page, 'Close panel').click()
  await expect(page.getByTestId('phase')).toHaveText('Dark')
  await expect(page.getByTestId('reference')).toHaveText('No light')
  await expect(page.getByTestId('received-mag')).toHaveText('—')
  await showModels(page)
  await expect(button(page, 'Compare')).toHaveAttribute('aria-pressed', 'false')
  await expect(button(page, 'Thermal')).toHaveText(originalPower, { useInnerText: true })
  await page.getByLabel('Graph quantity').selectOption('mass')
  await expect(trial(page)).toContainText('109.7 mg')
  await expect(button(page, 'Thermal')).toContainText('109.7 mg')
  await expect(time).toHaveValue(t)
})

test('looping a trial and returning to observation preserves the original event and timeline', async ({
  page,
}) => {
  await referenceFlight(page)
  const time = page.getByLabel('Flight time')
  const initial = await time.getAttribute('aria-valuetext')
  const thermal = await button(page, 'Thermal').innerText()
  await page.getByLabel('Playback speed').selectOption('1')
  await openTool(page, 'Edit experiment')
  await edit(page, 'Efficiency', '1.4')
  await ready(page)
  await showModels(page)
  await expect(trial(page)).toContainText('616 W')
  await openTool(page, 'Edit experiment')
  await button(page, 'Loop experiment').click()
  await expect(button(page, 'Loop')).toHaveAttribute('aria-pressed', 'true')
  await expect(button(page, 'Pause')).toBeVisible()
  await expect(button(page, 'Close panel')).toBeHidden()
  const length = Number(await time.getAttribute('max'))
  const progress = async () => Number(await time.inputValue()) / length
  await expect.poll(progress, { intervals: [80, 120] }).toBeGreaterThan(0.6)
  await expect.poll(progress, { intervals: [80, 120] }).toBeLessThan(0.4)
  await button(page, 'Pause').click()
  await expectFlightModel(page, 'experiment')
  await button(page, 'Back to observation').click()
  await expect(page.getByTestId('sightings').locator('dd').first()).toHaveText('1.28')
  await button(page, 'Next reference sighting').click()
  await expect(time).toHaveAttribute('aria-valuetext', initial!)
  await showModels(page)
  await expect(trial(page)).toHaveCount(0)
  await expect(page.locator('g[data-curve=experiment]')).toHaveCount(0)
  await expectFlightModel(page, 'empirical')
  await expect(button(page, 'Loop')).toHaveAttribute('aria-pressed', 'false')
  await expect(button(page, 'Thermal')).toHaveText(thermal, { useInnerText: true })
  await openTool(page, 'Edit experiment')
  await expect(field(page, 'Efficiency')).toHaveValue('0.7')
})

test.describe('touch experiment controls', () => {
  test.use({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true })
  test('an invalid trial remains clear of editor and playback through focus and orientation changes', async ({
    page,
  }) => {
    await page.setViewportSize({ width: 320, height: 568 })
    await page.goto('/')
    for (const action of ['Pause', 'Explore', 'Inspect a Geminid']) await button(page, action).tap()
    const time = page.getByLabel('Flight time', { exact: true })
    await expect(time).toHaveAttribute('aria-valuetext', '08:01:27.711 UTC')
    await openTool(page, 'Edit experiment')
    const mass = field(page, 'Mass')
    const restore = button(page, 'Restore value')
    const loop = button(page, 'Loop experiment')
    const panel = page.getByRole('region', { name: 'Experiment', exact: true })
    const verifyTimes = async () => {
      await expect(page.locator('.peak-guide.named')).toHaveText(/Peak\s*1\.240 s/)
      await expect(page.locator('.edit-stamp')).toHaveText('+1.178 s')
    }
    const clear = async () => {
      await expect
        .poll(() =>
          panel.evaluate((el) => {
            const box = (selector: string) => el.querySelector(selector)!.getBoundingClientRect()
            return Math.min(
              box('[aria-label="Mass"]').top - el.getBoundingClientRect().top,
              Math.min(el.getBoundingClientRect().bottom, box('.experiment-status').top) -
                box('.correction').bottom,
            )
          }),
        )
        .toBeGreaterThanOrEqual(7)
    }
    await edit(page, 'Mass', '316')
    await expect(loop).toBeEnabled()
    await mass.fill('-1')
    await expect(mass).toHaveAccessibleDescription(
      'Enter a value from 0.01 to 1000000 milligrams. Last applied 316 milligrams.',
    )
    await expect(panel.locator('.validation-error')).toHaveText(
      'Enter 0.01–1,000,000 mg. Last applied 316 mg.',
    )
    await clear()

    // A keyboard can cover the lower part of the sheet without resizing the page.
    const keyboard = (height: number) =>
      page.evaluate((height) => {
        const viewport = window.visualViewport!
        Object.defineProperty(viewport, 'height', { configurable: true, value: height })
        viewport.dispatchEvent(new Event('resize'))
      }, height)
    await keyboard(450)
    await expect(panel.locator('.experiment-status')).toHaveCSS('position', 'static')
    await clear()
    await keyboard(320)
    await expect
      .poll(() => panel.evaluate((el) => el.getBoundingClientRect().bottom))
      .toBeLessThan(320)
    await expect(mass).toBeFocused()
    await expect(mass).toBeInViewport({ ratio: 1 })
    await keyboard(568)
    await expect(panel.locator('.experiment-status')).toHaveCSS('position', 'static')
    await mass.press('Tab')
    await expect(restore).toBeFocused()
    await clear()
    await verifyTimes()
    for (const [width, height] of [
      [568, 320],
      [320, 568],
    ] as const) {
      await page.setViewportSize({ width, height })
      await clear()
      await expect(restore).toBeFocused()
      await expect(mass).toHaveValue('-1')
      await expect(loop).toBeDisabled()
    }
    await restore.tap()
    await expect(mass).toBeFocused()
    await expect(mass).toHaveValue('316')
    await expect(mass).toHaveAccessibleDescription('milligrams')
    await expect(loop).toBeEnabled()
    await verifyTimes()
    await button(page, 'Close panel').tap()
    await expect(time).toHaveAttribute('aria-valuetext', '08:01:27.711 UTC')
  })
  test('edits log mass, selects the trial peak and switches back to the unmodified flight', async ({
    page,
  }) => {
    await referenceFlight(page, true)
    await openTool(page, 'Edit experiment')
    const slider = page.getByLabel('Mass slider', { exact: true })
    await slider.tap()
    await expect(page.getByText(/Experiment ready/)).toBeVisible()
    // A center tap lies close to the geometric mean of 100 mg.
    const mass = Number(await field(page, 'Mass').inputValue())
    expect(mass).toBeGreaterThan(80)
    expect(mass).toBeLessThan(125)
    await button(page, 'Close panel').tap()
    await expectFlightModel(page, 'experiment')
    await showModels(page)
    await trial(page).scrollIntoViewIfNeeded()
    await expect(trial(page)).toBeInViewport({ ratio: 1 })
    await button(page, 'Jump to experiment emission peak').tap()
    await button(page, 'Watch').tap()
    await expect(page.getByTestId('phase')).toHaveText('Emission peak')
    const t = await page.getByLabel('Flight time').inputValue()
    await showModels(page)
    await button(page, 'Thermal').tap()
    await expectFlightModel(page, 'thermal')
    await expect(page.getByLabel('Flight time')).toHaveValue(t)
  })
})
