import { expect, test, type Page } from '../tools/release/browser'

const button = (p: Page, name: string) => p.getByRole('button', { name, exact: true })
async function press(p: Page, ...labels: string[]) {
  for (const label of labels) await button(p, label).click()
}

test('Essentials keeps live settings when folded, then restores a paused sky after a visit', async ({
  page,
}) => {
  const requests: string[] = []
  page.on('request', (request) => requests.push(request.url()))
  await page.goto('/')
  await press(page, 'Pause', 'Sky', 'Environment', 'Aurora', 'Aurora')
  const time = page.getByLabel('Simulation UTC')
  const original = await time.getAttribute('datetime')
  const slider = page.getByRole('slider', { name: 'Brightness', exact: true })
  await expect(slider).toBeVisible()
  const before = await slider.inputValue()
  await press(page, 'Fold sky controls')
  await slider.press('ArrowLeft')
  const after = await slider.inputValue()
  expect(after).not.toBe(before)
  await press(page, 'Unpin aurora')
  await expect(slider).toHaveValue(after)
  await press(page, 'Close sky controls', 'Explore', 'Guided examples', 'Watch Perseids')
  await expect(button(page, 'Leave visit')).toBeVisible()
  await press(page, 'Leave visit')
  await expect(time).toHaveAttribute('datetime', original!)
  await expect(button(page, 'Play')).toBeVisible()
  await press(page, 'Sky', 'Environment', 'Aurora')
  await expect(slider).toHaveValue(after)
  expect(requests.filter((url) => url.includes('places.bin'))).toEqual([])
})

test('a successful save is acknowledged in session notifications and can be cleared', async ({
  page,
}) => {
  await page.goto('/')
  await press(page, 'Pause', 'Save observation')
  const save = page.getByRole('dialog', { name: 'Save observation' })
  await save.getByRole('textbox', { name: 'Observation name' }).fill('Sky above Chicago')
  await save.getByRole('button', { name: 'Save observation' }).click()
  const bell = button(page, 'Notifications')
  await expect(bell).toHaveAttribute('aria-description', /Unread/)
  await bell.click()
  await expect(page.getByRole('dialog', { name: 'Notifications' })).toContainText(
    'Sky above Chicago',
  )
  await press(page, 'Clear read')
  await expect(page.getByText(/No notifications yet/)).toBeVisible()
  await page.keyboard.press('Escape')
  await expect(bell).toBeFocused()
})

test.describe('Compact rail', () => {
  test.use({ viewport: { width: 390, height: 844 }, hasTouch: true })
  test('expands, switches between guided and live panels, and stays usable in landscape', async ({
    page,
  }) => {
    await page.goto('/')
    await button(page, 'Pause').tap()
    await button(page, 'More').tap()
    await button(page, 'Library').tap()
    await expect(page.getByRole('dialog', { name: 'Library' })).toBeVisible()
    await button(page, 'Explore').tap()
    await button(page, 'Find').tap()
    await expect(page.getByRole('region', { name: 'Sky results' })).toBeFocused()
    await button(page, 'Sky').tap()
    await page.setViewportSize({ width: 568, height: 320 })
    await button(page, 'Environment').tap()
    await button(page, 'Sky').tap()
    await expect(button(page, 'Play')).toBeVisible()
  })
})
test('idle hiding is opt-in, can be interrupted, and respects deliberate hide', async ({
  page,
}) => {
  const start = new Date('2026-01-01T00:00:00Z')
  await page.clock.install({ time: start })
  await page.clock.pauseAt(new Date(start.getTime() + 1000))
  await page.goto('/')
  await press(page, 'Pause')
  await page.clock.fastForward(6000)
  await press(page, 'Viewing utilities', 'Auto-hide controls')
  await page.keyboard.press('Escape')
  // A stationary tap might select a star, which intentionally keeps the HUD visible.
  await page.mouse.move(640, 506)
  await page.mouse.down()
  await page.mouse.move(678, 512, { steps: 3 })
  await page.mouse.up()
  await page.clock.fastForward(6000)
  await expect(button(page, 'Sky')).toBeHidden()
  await page.mouse.move(232, 232)
  await expect(button(page, 'Sky')).toBeVisible()
  await press(page, 'Sky')
  await page.clock.fastForward(6000)
  await expect(button(page, 'Close sky controls')).toBeVisible()
  await press(page, 'Sky', 'Hide controls')
  await page.mouse.move(150, 100)
  await expect(button(page, 'Sky')).toBeHidden()
  await page.keyboard.press('Escape')
  await expect(button(page, 'Sky')).toBeVisible()
})
