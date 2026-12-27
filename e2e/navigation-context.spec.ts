import { expect, test, type Page } from '../tools/release/browser'
import { openTool } from './tools'

const button = (page: Page, name: string) => page.getByRole('button', { name, exact: true })
const chooser = (page: Page) => page.getByRole('dialog', { name: 'Explore the sky' })
const utc = (page: Page) => page.getByLabel('Simulation UTC')
async function click(page: Page, ...names: string[]) {
  for (const name of names) await button(page, name).click()
}
async function edit(page: Page, value: string) {
  await openTool(page, 'Edit experiment')
  const mass = page.getByRole('spinbutton', { name: 'Mass', exact: true })
  await mass.fill(value)
  await mass.press('Enter')
  await expect(button(page, 'Loop experiment')).toBeEnabled()
}

test.use({ reducedMotion: 'reduce', viewport: { width: 1280, height: 800 } })

test('canceling a switch or restart keeps the scrolled chooser, its focus and its clock hold', async ({
  page,
}) => {
  test.setTimeout(45000)
  await page.setViewportSize({ width: 390, height: 844 })
  await page.goto('/')
  await click(page, 'Pause', 'Rewind 10 seconds', 'Explore', 'Inspect a Geminid')
  await edit(page, '316')
  await click(page, 'View example sky', 'Play', 'Explore')
  const time = await utc(page).getAttribute('datetime')
  const options = chooser(page).locator('.groups')
  const restart = 'Restart Inspect a Geminid'
  for (const [item, action] of [
    ['Inspect grain lag', 'switch'],
    [restart, 'restart'],
  ] as const) {
    const choice = button(page, item)
    await choice.scrollIntoViewIfNeeded()
    const scroll = await options.evaluate((el) => el.scrollTop)
    expect(scroll).toBeGreaterThan(0)
    await choice.click()
    const prompt = page.getByRole('dialog', {
      name: action === 'switch' ? /Switch to .*Inspect grain lag/ : /Restart .*Inspect a Geminid/,
    })
    await expect(prompt).toContainText('Leave example')
    await expect(button(page, 'Discard edits and ' + action)).toBeVisible()
    await expect(button(page, 'Cancel')).toBeFocused()
    if (action === 'switch') await page.keyboard.press('Escape')
    else await button(page, 'Cancel').click()
    await expect(chooser(page)).toBeVisible()
    await expect(choice).toBeFocused()
    await expect.poll(() => options.evaluate((el) => el.scrollTop)).toBe(scroll)
  }
  // Verify an entire displayed second cannot elapse behind the chooser.
  await page.waitForTimeout(1100)
  await expect(utc(page)).toHaveAttribute('datetime', time!)
  await click(page, 'Close Explore')
  await expect(utc(page)).not.toHaveAttribute('datetime', time!)
  await click(page, 'Pause', 'Geminids activity', 'Restore last experiment')
  await openTool(page, 'Edit experiment')
  await expect(page.getByRole('spinbutton', { name: 'Mass', exact: true })).toHaveValue('316')
  await click(page, 'View example sky', 'Explore', restart, 'Discard edits and restart')
  await expect(page.getByLabel('Flight time', { exact: true })).toHaveAttribute(
    'aria-valuetext',
    '08:01:27.711 UTC',
  )
  await openTool(page, 'Edit experiment')
  await expect(page.getByRole('spinbutton', { name: 'Mass', exact: true })).toHaveValue('110.7338')
  await click(page, 'More', 'Leave example')
  await expect(utc(page)).toHaveText(/08:01:20/)
  await expect(button(page, 'Play')).toBeVisible()
})

async function openFeaturedFlight(page: Page) {
  // An expensive startup must not add wall time to the observation
  // before the visitor parks the opening sky for this round trip.
  const epoch = Date.UTC(2026, 11, 14)
  await page.clock.install({ time: epoch })
  await page.clock.pauseAt(epoch + 1000)
  await page.goto('/')
  await click(page, 'Pause', 'Rewind 10 seconds')
  await expect(utc(page)).toHaveAttribute('datetime', '2026-12-14T08:01:20.000Z')
  await page.clock.resume()
  await click(page, 'Geminids activity', 'Inspect featured Geminid')
  // The loading dialog has a rollback action with the same name as Flight's
  // exit. Measure the actual workspace only once the dialog has closed.
  await expect(page.getByLabel('Flight time', { exact: true })).toHaveAttribute(
    'aria-valuetext',
    '08:01:27.462 UTC',
  )
  await expect(page.getByRole('dialog')).toHaveCount(0)
}

test('discarding visit edits switches examples, leaving restores the original saved meteor', async ({
  page,
}) => {
  await openFeaturedFlight(page)
  await edit(page, '125')
  await click(page, 'Back to observation', 'Explore', 'Inspect a Geminid')
  await edit(page, '322')
  await click(page, 'View example sky', 'Explore', 'Watch Perseids')
  const prompt = page.getByRole('dialog', { name: /Switch to .*Watch Perseids/ })
  await expect(prompt).toContainText('Inspect a Geminid')
  await expect(prompt).toContainText(/saved experiment/i)
  await click(page, 'Discard edits and switch', 'Pause')
  await expect(button(page, 'Explore')).toContainText('Perseids')
  await expect(button(page, 'Leave example')).toHaveAccessibleDescription(
    /Geminids.*08:01:20 UTC.*Paused.*Saved experiment/,
  )
  await click(page, 'Explore', 'Moonlit Geminids')
  await expect(page.getByRole('dialog')).toHaveCount(0)
  await expect(button(page, 'Sky map 14 Dec 2024')).toBeVisible()
  await click(page, 'Leave example')
  await expect(utc(page)).toHaveText(/08:01:20/)
  await expect(button(page, 'Play')).toBeVisible()
  await click(page, 'Restore last experiment', 'Edit experiment')
  await expect(page.getByRole('spinbutton', { name: 'Mass', exact: true })).toHaveValue('125')
})

test('Flight and study exits stay accessible across the intermediate and compact layouts', async ({
  page,
}) => {
  await openFeaturedFlight(page)
  async function checkHeader() {
    await expect
      .poll(() =>
        page.locator('header button:visible').evaluateAll((buttons) => {
          const rects = buttons.map((b) => b.getBoundingClientRect())
          return rects.every(
            (r, i) =>
              r.left >= 0 &&
              r.right <= innerWidth + 1 &&
              rects.slice(i + 1).every((b) => b.right <= r.left || b.left >= r.right),
          )
        }),
      )
      .toBe(true)
  }
  await page.setViewportSize({ width: 320, height: 568 })
  await checkHeader()
  await click(page, 'Back to observation', 'Explore', 'Inspect a Geminid')
  await openTool(page, 'After flight')
  await click(page, 'Study recovery')
  // The launch dialog has its own rollback action until the study is ready.
  await expect(button(page, 'Play recovery')).toBeVisible()
  await expect(page.getByRole('dialog')).toHaveCount(0)
  await expect(button(page, 'Back to flight')).toHaveAccessibleDescription(/in this example/)
  for (const [width, height] of [
    [320, 568],
    [568, 320],
    [768, 1024],
    [1024, 768],
    [1280, 800],
  ] as const) {
    await page.setViewportSize({ width, height })
    await expect(button(page, 'Back to flight')).toBeVisible()
    await checkHeader()
    const launcher = button(page, width < 1200 ? 'More' : 'Other exits')
    await launcher.click()
    const navigation = page.getByRole('group', { name: 'Navigation', exact: true })
    await expect(navigation.getByRole('button').first()).toHaveAccessibleName('Leave example')
    await expect(button(page, 'View example sky')).toHaveAccessibleDescription(
      /Stay in the example/,
    )
    await expect(button(page, 'Continue from here')).toHaveAccessibleDescription(
      /paused.*previous zoom/,
    )
    await page.keyboard.press('Escape')
    await expect(launcher).toBeFocused()
  }
  await click(page, 'Other exits', 'View example sky')
  await expect(utc(page)).toHaveText(/08:01:26/)
  await click(page, 'Leave example')
  await expect(utc(page)).toHaveText(/08:01:20/)
})
