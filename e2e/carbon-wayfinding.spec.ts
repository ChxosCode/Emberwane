import { expect, test, type Page } from '../tools/release/browser'
import { exposed } from './keyboardViewport'
import { openSky } from './observationRoutes'
import { chooseShower } from './setupRoutes'
import { applyTextSpacing } from './textSpacing'

const button = (page: Page, name: string) => page.getByRole('button', { name, exact: true })

test.use({ viewport: { width: 390, height: 844 }, hasTouch: true, reducedMotion: 'reduce' })

test('the observation title and Find action use the words visible on screen', async ({ page }) => {
  await page.goto('/')
  await button(page, 'Pause').tap()
  const geminids = button(page, 'Geminids · Observation settings')
  await expect(geminids).toHaveAccessibleDescription('Chicago · 14 Dec 2026')
  await geminids.tap()
  await chooseShower(page, 'PER')
  await button(page, 'Use peak date').tap()
  await button(page, 'Restart observation').tap()
  const perseids = button(page, 'Perseids · Observation settings')
  await expect(perseids).toHaveAccessibleDescription('Chicago · 13 Aug 2026')
  await perseids.press('Enter')
  await page.keyboard.press('Escape')
  await expect(perseids).toBeFocused()
  await openSky(page)
  const find = button(page, 'Find objects and controls')
  await expect(find).toHaveText('Find objects and controls')
  await find.press('Enter')
  // Touch layouts focus results so browsing does not summon a keyboard.
  await expect(page.getByRole('region', { name: 'Sky results' })).toBeFocused()
  await page.keyboard.press('Escape')
  await expect(find).toBeFocused()
})

test('workspace destinations, clock and Live sky stay clear at larger text sizes', async ({
  page,
}) => {
  await page.goto('/')
  await button(page, 'Pause').tap()
  await page.keyboard.press('m')
  const rail = page.getByRole('navigation', { name: 'Workspace destinations' })
  const clock = page.getByRole('timer', { name: 'Held observation time' })
  const exit = button(page, 'Live sky')
  const label = rail.getByText('Observation', { exact: true })
  await expect(label).toBeVisible()
  const larger = await page.addStyleTag({ content: '* { font-size: max(20px, 1rem) !important }' })
  const items = rail.getByRole('button')
  await expect(items).toHaveCount(6)
  for (const width of [390, 430, 540, 320]) {
    await page.setViewportSize({ width, height: 844 })
    await expect(label).toBeHidden()
    await expect
      .poll(() => rail.evaluate((node) => node.scrollWidth - node.clientWidth))
      .toBeLessThanOrEqual(1)
    await exposed(page, ...(await items.all()), clock, exit)
    const bounds = await rail.boundingBox()
    expect((await clock.boundingBox())!.y).toBeGreaterThan(bounds!.y + bounds!.height)
  }
  await applyTextSpacing(page)
  await page.setViewportSize({ width: 768, height: 1024 })
  await exposed(page, ...(await items.all()), clock, exit)
  const form = page.locator('dialog[open] .cw-stack')
  await expect
    .poll(async () => {
      const bounds = (await form.boundingBox())!
      return (await clock.boundingBox())!.x - (bounds.x + bounds.width)
    })
    .toBeGreaterThan(0)
  await page.setViewportSize({ width: 390, height: 844 })
  await button(page, 'Go to Library').press('Enter')
  await expect(button(page, 'Go to Library')).toHaveAttribute('aria-current', 'page')
  await exposed(page, ...(await items.all()), clock, exit)
  await larger.evaluate((el) => {
    el.parentNode?.removeChild(el)
  })
  await page.setViewportSize({ width: 540, height: 844 })
  await expect(rail.getByText('Library', { exact: true })).toBeVisible()
  await exit.tap()
  await expect(page.getByRole('dialog')).toHaveCount(0)
  await expect(button(page, 'Play')).toBeVisible()
})
