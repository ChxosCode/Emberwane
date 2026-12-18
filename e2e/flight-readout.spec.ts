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
  await expect(panel).toHaveAttribute('data-readout', 'strip')
  await expect(panel.locator('dd:visible')).toHaveCount(4)
  await expect(panel.getByTestId('received-mag')).toHaveText('−1.24')
  await expect(panel.getByRole('group', { name: 'Whole flight visibility' })).toContainText(
    'whole flight',
  )
  const gap = () =>
    p.evaluate(() => {
      const box = (s: string) => document.querySelector(s)!.getBoundingClientRect()
      const strip = box('.facts')
      const end = Math.max(
        ...[...document.querySelectorAll('.paths .endpoint,.peak-guide')].map(
          (el) => el.getBoundingClientRect().bottom,
        ),
      )
      return Math.min(
        strip.top - end,
        box('.sky-actions').top - strip.bottom,
        box('.neighbors').top - strip.bottom,
      )
    })
  expect(await gap()).toBeGreaterThanOrEqual(8)
  await p.getByLabel('Graph quantity').selectOption('mass')
  await expect(button(p, 'Empirical')).toContainText('Unavailable')
  await expect(panel).toContainText('4,522 W')
  await p.getByLabel('Graph quantity').selectOption('power')
  await button(p, 'Play').tap()
  await expect(flight(p)).not.toHaveAttribute('aria-valuetext', '08:18:22.000 UTC')
  await expect(panel).toHaveAttribute('data-readout', 'strip')
  await button(p, 'Pause').tap()
  await button(p, 'Jump to empirical emission peak').tap()
  await p.mouse.move(280, 160)
  await p.mouse.down()
  await p.mouse.move(280, 246, { steps: 5 })
  // Wait past the camera settling interval with the pointer still held.
  await p.waitForTimeout(170)
  await expect(panel).toHaveAttribute('data-readout', 'strip')
  await p.mouse.up()
  await expect(panel).not.toHaveAttribute('data-readout', 'strip')
  // Reverse the pan. Frame flight would fit the whole arc at a different angle.
  await p.mouse.down()
  await p.mouse.move(280, 160, { steps: 5 })
  await p.mouse.up()
  await expect(panel).toHaveAttribute('data-readout', 'strip')
  await button(p, 'Compare').tap()
  await expect(panel).not.toHaveAttribute('data-readout', 'strip')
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
    if (width === 568) await expect(facts).toHaveAttribute('data-readout', 'magnitude')
    if (width === 320) await expect(facts).not.toHaveAttribute('data-readout', 'strip')
    const mag = facts.getByTestId('received-mag')
    await expect(mag).toBeInViewport({ ratio: 1 })
    await expect(mag).toHaveText('−1.24')
    await expect(facts.getByTestId('reference')).toHaveText('Seen')
    await expect(facts.getByTestId('field-chance')).toHaveText(width === 761 ? '100.00%' : '100%')
    await expect
      .poll(() =>
        facts.evaluate((el) => {
          const box = el.getBoundingClientRect()
          const bar = document.querySelector('.upper .sky-actions')?.getBoundingClientRect()
          const deck = document.querySelector('.ui-deck')!.getBoundingClientRect()
          return Math.min(
            (bar?.height ? bar.top : deck.top) - box.bottom,
            box.top - document.querySelector('header')!.getBoundingClientRect().bottom,
          )
        }),
      )
      .toBeGreaterThanOrEqual(0)
  }
})

test('tracking and scrubbing do not move the readout to follow the head', async ({ page: p }) => {
  const panel = p.locator('.facts')
  await expect(panel).toHaveAttribute('data-readout', 'strip')
  await button(p, 'Follow').tap()
  await expect(button(p, 'Follow')).toHaveAttribute('aria-pressed', 'true')
  const time = flight(p)
  await time.press('Home')
  await expect(time).not.toHaveAttribute('aria-valuetext', '08:18:22.000 UTC')
  await expect(panel).toHaveAttribute('data-readout', 'strip')
  await time.press('End')
  await expect(panel).toHaveAttribute('data-readout', 'strip')
  await button(p, 'Flight paths').tap()
  await expect(panel).not.toHaveAttribute('data-readout', 'strip')
  await expect(panel.getByTestId('received-mag')).toBeVisible()
})
