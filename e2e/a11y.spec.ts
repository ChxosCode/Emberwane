import { test, expect, type Page } from '../tools/release/browser'

const button = (p: Page, name: string) => p.getByRole('button', { name, exact: true })
const summary = (p: Page) => p.getByLabel('Current view', { exact: true })

test.afterEach(async ({ page }) => {
  expect(await page.pageErrors()).toEqual([])
  await expect(page.locator('vite-error-overlay')).toHaveCount(0)
})

test('Help samples on demand while playback continues and single-key shortcuts are optional', async ({
  page,
}) => {
  await page.goto('/?demo')
  await button(page, 'Help').click()
  await page.getByText('Current view', { exact: true }).click()
  await expect(summary(page)).toContainText('Playing')
  const elapsed = page.getByLabel('Elapsed time')
  const clock = await elapsed.innerText()
  const original = await summary(page).innerText()
  await expect(elapsed).not.toHaveText(clock)
  await expect(summary(page)).toHaveText(original, { useInnerText: true })
  await button(page, 'Refresh').click()
  await expect(summary(page)).not.toHaveText(original, { useInnerText: true })
  await button(page, 'Keyboard shortcuts').click()
  await page.getByRole('checkbox', { name: 'Single-key shortcuts' }).uncheck()
  await expect(page.getByRole('dialog')).not.toContainText('J / L')
  await page.keyboard.press('Escape')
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
  await expect(button(page, 'Jump to thermal emission peak')).toBeEnabled()
  await expect(page.getByRole('dialog')).toHaveCount(0)
  await expect(page.getByRole('region', { name: 'Flight inspection', exact: true })).toBeFocused()
  await expect(button(page, 'Emission')).not.toHaveAttribute('aria-keyshortcuts')
  await page.keyboard.press('e')
  await page.keyboard.press('1')
  await expect(button(page, 'Thermal')).toHaveAttribute('aria-pressed', 'true')
  await expect(button(page, 'Emission')).toHaveAttribute('aria-pressed', 'false')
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
  await button(page, 'Emission').click()
  const description = page.locator('summary').filter({ hasText: 'How to read this spectrum' })
  await description.press('Space')
  await expect(description.locator('..')).toHaveAttribute('open', '')
  await expect(button(page, 'Play')).toBeVisible()
  await button(page, 'Help').click()
  await page.getByText('Current view', { exact: true }).click()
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
    await page.getByText('Current view', { exact: true }).click()
    await expect(summary(page)).toContainText('Fictional demo shower')
    await page.keyboard.press('Escape')
    await expect(more).toBeFocused()
    await more.press('Enter')
    await page.setViewportSize({ width: 1280, height: 800 })
    await expect(page.getByRole('dialog')).toHaveCount(0)
    await expect(button(page, 'Help')).toBeFocused()
    await page.setViewportSize({ width: 390, height: 844 })
    await expect(more).toBeFocused()
  })
  test('the observer transport stays reachable at the narrowest map sizes', async ({ page }) => {
    await page.goto('/')
    await button(page, 'Pause').tap()
    await button(page, 'Observation settings').tap()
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
      const targets = page.locator('footer button,footer select,footer input,header button:visible')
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
