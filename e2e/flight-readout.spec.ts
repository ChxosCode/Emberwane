import { showModels, showFlightGraph } from './tools'
import { expect, test, type Page } from '../tools/release/browser'
const button = (page: Page, name: string) => page.getByRole('button', { name, exact: true })
const flight = (page: Page) => page.getByLabel('Flight time', { exact: true })
test.use({ viewport: { width: 390, height: 844 }, hasTouch: true, reducedMotion: 'reduce' })
test.beforeEach(async ({ page: p }) => {
  await p.goto('/')
  for (const name of ['Pause', 'Explore', 'Inspect a Perseid']) await button(p, name).tap()
  await expect(flight(p)).toHaveAttribute('aria-valuetext', '08:18:22.000 UTC')
})

test('portrait readings clear the full path and stay in place through replay and camera gestures', async ({
  page: p,
}) => {
  const panel = p.locator('.facts')
  await expect(panel.locator('dd:visible')).toHaveCount(4)
  await expect(panel.getByTestId('received-mag')).toHaveText('−1.24')
  await expect(panel.getByRole('group', { name: 'Whole flight visibility' })).toContainText(
    'whole flight',
  )
  const gap = () =>
    p.evaluate(() => {
      const top = document.querySelector('.flyout')!.getBoundingClientRect().top
      const end = Math.max(
        ...[...document.querySelectorAll('.paths .endpoint,.peak-guide,.head-ring')].map(
          (el) => el.getBoundingClientRect().bottom,
        ),
      )
      return top - end
    })
  await expect(p.locator('.head-ring')).toBeVisible()
  await expect.poll(gap).toBeGreaterThanOrEqual(8)
  await showModels(p)
  await p.getByLabel('Graph quantity').selectOption('mass')
  await expect(button(p, 'Empirical')).toContainText('Unavailable')
  await button(p, 'Watch').tap()
  await expect(panel).toContainText('4,522 W')
  await p.getByLabel('Graph quantity').selectOption('power')
  await button(p, 'Graph').tap()
  const fixed = await panel.boundingBox()
  await button(p, 'Play').tap()
  await expect(flight(p)).not.toHaveAttribute('aria-valuetext', '08:18:22.000 UTC')
  expect(await panel.boundingBox()).toEqual(fixed)
  await button(p, 'Pause').tap()
  await button(p, 'Emission peak').tap()
  await p.mouse.move(280, 160)
  await p.mouse.down()
  await p.mouse.move(280, 246, { steps: 5 })
  // Wait past the camera settling interval with the pointer still held.
  await p.waitForTimeout(170)
  expect(await panel.boundingBox()).toEqual(fixed)
  await p.mouse.up()
  await expect.poll(() => panel.boundingBox()).toEqual(fixed)
  await p.mouse.down()
  await p.mouse.move(280, 160, { steps: 5 })
  await p.mouse.up()
  await expect.poll(() => panel.boundingBox()).toEqual(fixed)
  await showModels(p)
  await button(p, 'Compare').tap()
  await button(p, 'Watch').tap()
  await expect(panel.getByTestId('apparent-mag')).toBeVisible()
  await expect(flight(p)).toHaveAttribute('aria-valuetext', '08:18:22.000 UTC')
})
test('short landscape keeps signed brightness separate from the whole-flight detection', async ({
  page: p,
}) => {
  for (const [width, height] of [
    [568, 320],
    [844, 390],
    [761, 601],
    [320, 568],
    [390, 844],
  ] as const) {
    await p.setViewportSize({ width, height })
    const facts = p.locator('.facts')
    const mag = facts.getByTestId('received-mag')
    await mag.scrollIntoViewIfNeeded()
    await expect(mag).toBeInViewport({ ratio: 1 })
    await expect(mag).toHaveText('−1.24')
    await expect(facts.getByTestId('reference')).toHaveText('Seen')
    await expect(facts.getByTestId('field-chance')).toHaveText(width === 761 ? '100.00%' : '100%')
    await expect
      .poll(() =>
        facts.evaluate((el) => {
          const box = el.getBoundingClientRect()
          const control = document.querySelector('.flight-tools')!.getBoundingClientRect()
          const playback = document.querySelector('.ui-deck')!.getBoundingClientRect()
          return Math.min(
            Math.max(playback.top - box.bottom, playback.left - box.right),
            box.top - control.bottom,
          )
        }),
      )
      .toBeGreaterThanOrEqual(0)
  }
})

test('tracking and scrubbing do not move the readout to follow the head', async ({ page: p }) => {
  const panel = p.locator('.facts')
  await button(p, 'More').tap()
  await button(p, 'Follow').tap()
  await expect(button(p, 'Follow')).toHaveAttribute('aria-pressed', 'true')
  await p.keyboard.press('Escape')
  await showFlightGraph(p)
  const fixed = await panel.boundingBox()
  const time = flight(p)
  await time.press('Home')
  await expect(time).not.toHaveAttribute('aria-valuetext', '08:18:22.000 UTC')
  expect(await panel.boundingBox()).toEqual(fixed)
  await time.press('End')
  expect(await panel.boundingBox()).toEqual(fixed)
  await button(p, 'More').tap()
  await button(p, 'Flight paths').tap()
  await p.keyboard.press('Escape')
  await expect(p.locator('.head-ring')).toHaveCount(0)
  await expect(panel.getByTestId('received-mag')).toBeVisible()
})
