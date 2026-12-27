import { flightPreview, openTool, waitForSurvey } from './tools'
import { expect, test, type Page } from '../tools/release/browser'

const button = (page: Page, name: string) => page.getByRole('button', { name, exact: true })
const time = (page: Page) => page.getByLabel('Flight time', { exact: true })
const flash = (page: Page) => button(page, 'Environmental flash')
const peak = '08:01:28.297 UTC'

async function open(page: Page, touch = false) {
  await page.goto('/?demo')
  const press = (name: string) => (touch ? button(page, name).tap() : button(page, name).click())
  await press('Pause')
  await press('Explore')
  await press('Explore a fireball')
  await expect(time(page)).toHaveAttribute('aria-valuetext', peak, { timeout: 12000 })
  await expect(flash(page)).toHaveAttribute('aria-pressed', 'true')
}

async function leave(page: Page, touch = false) {
  if (touch) {
    await button(page, 'More').tap()
    await button(page, 'Leave example').tap()
  } else {
    await button(page, 'Other exits').click()
    await button(page, 'Leave example').click()
  }
  // Comparing the prepared slots and framing the landscape are reversible.
  await expect(button(page, 'Explore')).toContainText('Demo shower')
  await expect(page.getByRole('dialog')).toHaveCount(0)
  await expect(button(page, 'Play')).toBeVisible()
}

test('the illumination panel distinguishes the end of the flash from a disabled effect', async ({
  page,
}) => {
  await open(page)
  await openTool(page, 'Illumination')
  await button(page, 'Landscape').click()
  await expect(page.getByText('Direct and scattered light illuminate the landscape.')).toBeVisible()
  await time(page).press('End')
  await expect(page.getByText(/Flash ended/)).toBeVisible()
  await button(page, 'Appearance B').click()
  await expect(page.getByText(/Choose a lighting option/)).toBeVisible()
  await button(page, 'Appearance A').click()
  await expect(page.getByText(/Flash ended/)).toBeVisible()
  await button(page, 'Sky only').click()
  await button(page, 'Close panel').click()
  // The two slots now differ in more than one setting.
  await expect(flash(page)).toHaveCount(0)
  await button(page, 'Lighting').click()
  await expect(button(page, 'Sky only')).toHaveAttribute('aria-pressed', 'true')
})

// The same sky and ridge crop stays clear of the facts card, tools and timeline.
async function frame(page: Page) {
  // Both the loading dialog backdrop and the late sky survey change sky
  // pixels. Use the same fully presented state on the original and return.
  await expect(page.getByRole('dialog')).toHaveCount(0)
  await waitForSurvey(page)
  await page.evaluate(
    () =>
      new Promise<void>((done) => requestAnimationFrame(() => requestAnimationFrame(() => done()))),
  )
  const { x, y } = await flightPreview(page)
  return page.screenshot({
    clip: { x: x - 190, y: y - 135, width: 380, height: 270 },
    scale: 'css',
  })
}

test.afterEach(async ({ page }) => {
  expect(await page.pageErrors()).toEqual([])
  await expect(page.locator('vite-error-overlay')).toHaveCount(0)
})

test('the guided fireball compares the same shutter and restores both camera views at peak', async ({
  page,
}) => {
  await page.setViewportSize({ width: 1280, height: 800 })
  await open(page)
  const camera = page.locator('.sky-actions .camera')
  const received = page.getByTestId('received-mag')
  await expect(received).toHaveText('−9.48')
  await expect(camera).toContainText('350° AZ')
  const originalView = await camera.innerText()
  const facing = await frame(page)

  await button(page, 'Look away').click()
  await expect(camera).toContainText('170° AZ')
  await expect(time(page)).toHaveAttribute('aria-valuetext', peak)
  await expect(received).toHaveText('−9.48')
  const lit = await frame(page)
  expect(lit.equals(facing)).toBe(false)
  await page.keyboard.press('b')
  await expect(flash(page)).toHaveAttribute('aria-pressed', 'false')
  await expect(received).toHaveText('−9.48')
  await expect(time(page)).toHaveAttribute('aria-valuetext', peak)
  const dark = await frame(page)
  expect(dark.equals(lit)).toBe(false)
  await flash(page).click()
  await expect(flash(page)).toHaveAttribute('aria-pressed', 'true')
  expect((await frame(page)).equals(lit)).toBe(true)
  await button(page, 'Restore view').click()
  await expect(camera).toHaveText(originalView)
  expect((await frame(page)).equals(facing)).toBe(true)

  await openTool(page, 'Illumination')
  for (const [slot, mode] of [
    ['A', 'Physical'],
    ['B', 'Off'],
  ] as const) {
    if (slot === 'B') await button(page, 'Appearance B').click()
    await expect(button(page, 'Appearance ' + slot)).toHaveAttribute('aria-pressed', 'true')
    await expect(button(page, mode)).toHaveAttribute('aria-pressed', 'true')
    await button(page, 'Sky').click()
    await expect(page.getByTestId('flash-power')).toHaveText('11.44 MW')
    await button(page, 'Landscape').click()
    await expect(button(page, 'Sky + landscape')).toHaveAttribute('aria-pressed', 'true')
    await expect(page.getByText('50 ms', { exact: true })).toBeVisible()
  }
  await button(page, 'Close panel').click()
  await expect(flash(page)).toHaveAttribute('aria-pressed', 'false')
  await button(page, 'Look away').click()
  expect((await frame(page)).equals(dark)).toBe(true)
  await expect(time(page)).toHaveAttribute('aria-valuetext', peak)
  await leave(page)
})

test.describe('Fireball on touch', () => {
  test.use({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true })
  test('the flash and camera controls work from the card without opening a drawer', async ({
    page,
  }) => {
    await open(page, true)
    await expect(flash(page)).toBeInViewport({ ratio: 1 })
    await expect(button(page, 'Look away')).toBeInViewport({ ratio: 1 })
    await button(page, 'Look away').tap()
    await flash(page).tap()
    await expect(flash(page)).toHaveAttribute('aria-pressed', 'false')
    await button(page, 'Restore view').tap()
    await expect(button(page, 'Look away')).toBeVisible()
    await expect(time(page)).toHaveAttribute('aria-valuetext', peak)
    await leave(page, true)
  })
})
