import { observationTitle, openObservationSettings } from './setupRoutes'
import { expectFlightModel, openTool } from './tools'
import { test, expect, type Page } from '../tools/release/browser'

const button = (p: Page, name: string) => p.getByRole('button', { name, exact: true })
const summary = (p: Page) => p.getByLabel('Current view', { exact: true })

test.afterEach(async ({ page }) => {
  expect(await page.pageErrors()).toEqual([])
  await expect(page.locator('vite-error-overlay')).toHaveCount(0)
})

test('Help and the hidden sky keep a visible keyboard route with single-key shortcuts off', async ({
  page: p,
}) => {
  await p.goto('/')
  await button(p, 'Pause').click()
  await button(p, 'Help').press('Enter')
  const tabs = p.getByRole('group', { name: 'Help sections' }).getByRole('button')
  await tabs.last().press('Tab')
  const region = p.getByRole('region', { name: 'Using this view' })
  await expect(region).toBeFocused()
  await expect(region).toHaveCSS('box-shadow', 'none')
  await expect(region).toHaveCSS('background-color', 'rgb(37, 39, 43)')
  await p.keyboard.press('Shift+Tab')
  await expect(tabs.last()).toBeFocused()
  await button(p, 'Keyboard shortcuts').press('Enter')
  await p.getByLabel('Single-key shortcuts').uncheck()
  await p.keyboard.press('Escape')
  const hide = button(p, 'Hide controls')
  await expect(button(p, 'Help')).toBeFocused()
  await hide.press('Enter')
  const sky = p.locator('canvas')
  const show = button(p, 'Show controls')
  await expect(sky).toBeFocused()
  await expect(sky).toHaveAccessibleDescription(/Tab to Show controls/)
  await expect(show).toHaveCSS('clip-path', 'inset(50%)')
  await p.keyboard.press('h')
  await expect(sky).toBeFocused()
  await p.keyboard.press('Tab')
  await expect(show).toBeFocused()
  await expect(show).toHaveCSS('clip-path', 'none')
  await expect(show).toBeInViewport({ ratio: 1 })
  await p.keyboard.press('Shift+Tab')
  await expect(sky).toBeFocused()
  await expect(show).toHaveCSS('clip-path', 'inset(50%)')
  await p.keyboard.press('Tab')
  await p.keyboard.press('Space')
  await expect(hide).toBeFocused()
  await expect(button(p, 'Play')).toBeVisible()
  await hide.press('Enter')
  await p.keyboard.press('Space')
  await show.dispatchEvent('click', { detail: 0 })
  await expect(button(p, 'Pause')).toBeVisible()
  await expect(hide).toBeFocused()
})

test('shortcuts opening a dialog from the hidden sky return to the right layer', async ({
  page: p,
}) => {
  await p.goto('/')
  await button(p, 'Pause').click()
  await button(p, 'Hide controls').click()
  await p.keyboard.press('Shift+Slash')
  await expect(p.getByRole('dialog', { name: 'Help' })).toBeVisible()
  await p.keyboard.press('Escape')
  await expect(p.locator('canvas')).toBeFocused()
  await p.keyboard.press('m')
  await expect(p.getByRole('dialog', { name: 'Observation settings' })).toBeVisible()
  await p.keyboard.press('Escape')
  await expect(observationTitle(p)).toBeFocused()
  await expect(button(p, 'Play')).toBeVisible()
})

test('disabling the last layer from the plot leaves focus on the visible settings button', async ({
  page: p,
}) => {
  await p.goto('/')
  for (const name of ['Pause', 'Geminids activity', 'All sky']) await button(p, name).click()
  const plot = button(p, 'Inspect nearest candidate')
  await expect(plot).toBeEnabled()
  await plot.press('v')
  await expect(button(p, 'Geminids activity')).toHaveCount(0)
  await expect(observationTitle(p)).toBeFocused()
})

test('Help samples on demand while playback continues and single-key shortcuts are optional', async ({
  page,
}) => {
  await page.goto('/?demo')
  await button(page, 'Help').click()
  await page
    .getByRole('dialog', { name: 'Help' })
    .getByRole('button', { name: 'Current view', exact: true })
    .click()
  await expect(summary(page)).toContainText('Playing')
  const elapsed = page.getByLabel('Elapsed time')
  const clock = await elapsed.innerText()
  const original = await summary(page).innerText()
  await expect(elapsed).not.toHaveText(clock)
  await expect(summary(page)).toHaveText(original, { useInnerText: true })
  await button(page, 'Refresh').click()
  await expect(summary(page)).not.toHaveText(original, { useInnerText: true })
  await button(page, 'Reading guide').click()
  await button(page, 'Keyboard shortcuts').click()
  await page.getByRole('checkbox', { name: 'Single-key shortcuts' }).uncheck()
  await expect(page.getByRole('dialog')).not.toContainText('J / L')
  await page.keyboard.press('Escape')
  await button(page, 'Close current view').click()
  await button(page, 'Pause').click()
  const before = await elapsed.innerText()
  for (const key of ['l', 'm', '?', 'h']) await page.keyboard.press(key)
  await expect(elapsed).toHaveText(before)
  await expect(page.getByRole('dialog')).toHaveCount(0)
  const reset = button(page, 'Reset view')
  const framing = 'Restore 0° azimuth, 24° altitude and 72° field of view without changing time.'
  await expect(reset).toHaveAccessibleDescription(framing)
  await expect(reset).toHaveAttribute('title', 'Reset view · ' + framing)
  await page.keyboard.press('ArrowRight')
  await expect(page.getByTestId('azimuth')).toHaveText('005°')
  await button(page, 'Explore').click()
  await button(page, 'Inspect a Geminid').click()
  await expect(button(page, 'Graph')).toBeEnabled()
  await expect(page.getByRole('dialog')).toHaveCount(0)
  await expect(page.getByRole('region', { name: 'Flight inspection', exact: true })).toBeFocused()
  await button(page, 'Tools').click()
  await expect(button(page, 'Emission')).not.toHaveAttribute('aria-keyshortcuts')
  await page.keyboard.press('Escape')
  await page.keyboard.press('e')
  await page.keyboard.press('1')
  await expectFlightModel(page, 'thermal')
  await expect(button(page, 'Watch')).toHaveAttribute('aria-pressed', 'true')
  await button(page, 'Tools').click()
  await expect(button(page, 'Emission')).toHaveAttribute('aria-pressed', 'false')
  await page.keyboard.press('Escape')
  await page.keyboard.press('Escape')
  await expect(button(page, 'Explore')).toBeVisible()
  await page.reload()
  await expect(reset).toHaveAttribute('title', 'Reset view · ' + framing + ' (R)')
})

test('Space operates native disclosures, and browser magnification leaves the sky unchanged', async ({
  page,
}) => {
  await page.goto('/')
  await button(page, 'Pause').click()
  const camera = page.getByLabel('Field of view', { exact: true })
  const start = await camera.inputValue()
  const controls = await page.locator('canvas').evaluate((el) =>
    ['ctrlKey', 'metaKey', 'none'].map((modifier) =>
      el.dispatchEvent(
        new WheelEvent('wheel', {
          [modifier]: true,
          deltaY: 10,
          cancelable: true,
          bubbles: true,
        }),
      ),
    ),
  )
  expect(controls).toEqual([true, true, false])
  await expect(camera).not.toHaveValue(start)
  expect(Number(await camera.inputValue())).toBeCloseTo(Number(start) + 1)
  await button(page, 'Explore').click()
  await button(page, 'Inspect a Geminid').click()
  await openTool(page, 'Emission')
  const description = page.locator('summary').filter({ hasText: 'How to read this spectrum' })
  await description.press('Space')
  await expect(description.locator('..')).toHaveAttribute('open', '')
  await expect(button(page, 'Play')).toBeVisible()
  await button(page, 'Help').click()
  await page
    .getByRole('dialog', { name: 'Help' })
    .getByRole('button', { name: 'Current view', exact: true })
    .click()
  await expect(summary(page)).toContainText('08:01:27.711')
  await expect(summary(page)).toContainText('Thermal')
  await expect(summary(page)).toContainText('GEM.1.v1.')
})

test.describe('compact controls', () => {
  test.use({ viewport: { width: 320, height: 568 }, hasTouch: true })
  test('Reset, compact actions, keyboard recovery and resizing restore a visible focus', async ({
    page,
  }) => {
    await page.goto('/?demo')
    await button(page, 'Pause').tap()
    await page.keyboard.press('ArrowRight')
    await expect(page.getByTestId('azimuth')).toHaveText('005°')
    await button(page, 'Reset view').tap()
    await expect(page.getByTestId('azimuth')).toHaveText('000°')
    const more = button(page, 'More')
    await more.press('Enter')
    await button(page, 'Hide controls').press('Enter')
    await expect(page.locator('canvas')).toBeFocused()
    await page.keyboard.press('Escape')
    await expect(more).toBeFocused()
    await more.press('Enter')
    await button(page, 'Help').press('Enter')
    await page
      .getByRole('dialog', { name: 'Help' })
      .getByRole('button', { name: 'Current view', exact: true })
      .click()
    await expect(summary(page)).toContainText('Fictional demo shower')
    await page.keyboard.press('Escape')
    await expect(more).toBeFocused()
    await more.press('Enter')
    // The utility rail stays reachable through both layouts, including Help.
    await page.setViewportSize({ width: 1280, height: 800 })
    await expect(button(page, 'Close more actions')).toBeFocused()
    await expect(button(page, 'My scenarios')).toBeVisible()
    await page.setViewportSize({ width: 390, height: 844 })
    const menuHelp = page.getByRole('dialog').getByRole('button', { name: 'Help', exact: true })
    await menuHelp.focus()
    await expect(menuHelp).toBeFocused()
    await page.setViewportSize({ width: 1280, height: 800 })
    await expect(menuHelp).toBeFocused()
    await expect(menuHelp).toBeInViewport()
    await page.keyboard.press('Escape')
    await expect(page.getByRole('dialog')).toHaveCount(0)
    await expect(more).toBeFocused()
    await page.setViewportSize({ width: 390, height: 844 })
    await expect(more).toBeFocused()
  })
  test('the observer transport stays reachable at the narrowest map sizes', async ({ page }) => {
    await page.goto('/')
    await button(page, 'Pause').tap()
    await openObservationSettings(page, 'tap')
    await button(page, 'Restart observation').tap()
    await page.getByLabel('Playback speed').selectOption('3600')
    for (const [width, height] of [
      [320, 568],
      [390, 844],
      [568, 320],
      [720, 360],
      [844, 390],
    ] as const) {
      await page.setViewportSize({ width, height })
      for (const name of [
        'Reset view',
        'Play',
        'Rewind 10 seconds',
        'Forward 10 seconds',
        'Geminids activity',
      ]) {
        await expect(button(page, name)).toBeVisible()
      }
      await expect(page.getByRole('slider', { name: 'Field of view' })).toBeVisible()
      await expect(page.getByRole('combobox', { name: 'Playback speed' })).toBeVisible()
      const targets = page.locator(
        'footer button:visible,footer select:visible,footer input:visible,header button:visible',
      )
      await expect
        .poll(() =>
          targets.evaluateAll((nodes) =>
            nodes.every((node) => {
              const r = node.getBoundingClientRect()
              return (
                r.left >= 0 &&
                r.right <= innerWidth &&
                r.bottom <= innerHeight &&
                r.width >= 44 &&
                r.height >= 44 &&
                node.contains(document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2))
              )
            }),
          ),
        )
        .toBe(true)
    }
  })
})
