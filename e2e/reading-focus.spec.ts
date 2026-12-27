import { expect, test, type Page } from '../tools/release/browser'

const button = (page: Page, name: string) => page.getByRole('button', { name, exact: true })
const reading = (page: Page) => page.getByRole('region', { name: 'Current view', exact: true })

async function checkTabs(page: Page, from: string, backwards = false) {
  // By default WebKit on macOS limits Tab to form controls. Option+Tab
  // traverses links and buttons as well.
  const full =
    page.context().browser()?.browserType().name() === 'webkit' && process.platform === 'darwin'
      ? 'Alt+'
      : ''
  await button(page, from).focus()
  // Cross the pause control, header and inspector boundary in both directions.
  // Include the browser's own Tab stop, which temporarily leaves body active.
  let playback = false
  for (let i = 0; i < 22; i++) {
    await page.keyboard.press((backwards ? 'Shift+' : '') + full + 'Tab')
    const focus = await reading(page).evaluate((view) => {
      const active = document.activeElement
      if (!active || active === document.body) return null
      const r = active.getBoundingClientRect()
      const top = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2)
      return {
        label: active.getAttribute('aria-label') || active.textContent,
        covered: !view.contains(active) && view.contains(top),
      }
    })
    if (!focus) continue
    expect(focus.covered, focus.label ?? 'focused control').toBe(false)
    if (focus.label === 'Play') playback = true
    if (focus.label === from) break
  }
  expect(playback).toBe(true)
  await expect(button(page, from)).toBeFocused()
}

test.use({ viewport: { width: 390, height: 844 }, hasTouch: true, reducedMotion: 'reduce' })

test('a reading excludes only the covered hint and restores its opener', async ({ page }) => {
  await page.goto('/')
  await button(page, 'Pause').click()
  const clock = page.getByLabel('Simulation UTC')
  const start = await clock.getAttribute('datetime')
  const hint = button(page, 'Dismiss navigation hint')
  await expect(hint).toBeVisible()
  await button(page, 'More').press('s')
  await expect(button(page, 'Close current view')).toBeFocused()
  await expect(hint).toHaveCount(0)
  await checkTabs(page, 'More')
  await checkTabs(page, 'More', true)
  await page.setViewportSize({ width: 320, height: 568 })
  await expect(hint).toHaveCount(0)
  await checkTabs(page, 'More')
  await checkTabs(page, 'More', true)
  await page.setViewportSize({ width: 1280, height: 800 })
  await expect(hint).toBeVisible()
  await hint.focus()
  await page.setViewportSize({ width: 390, height: 844 })
  await expect(button(page, 'Close current view')).toBeFocused()
  await page.keyboard.press('Escape')
  await expect(button(page, 'More')).toBeFocused()
  await expect(hint).toBeVisible()
  await expect(clock).toHaveAttribute('datetime', start!)
})

test('Current view keeps playback reachable across folded inspection, rotation and tool visits', async ({
  page,
}) => {
  await page.setViewportSize({ width: 320, height: 568 })
  await page.goto('/')
  for (const action of ['Pause', 'Explore', 'Inspect a Geminid', 'Edit experiment'])
    await button(page, action).click()
  const mass = page.getByRole('spinbutton', { name: 'Mass', exact: true })
  await mass.fill('-1')
  await mass.press('Enter')
  await expect(mass).toHaveAttribute('aria-invalid', 'true')
  await button(page, 'Collapse Experiment').press('Enter')
  const reopen = button(page, 'Reopen Experiment')
  const marker = page.getByRole('button', { name: /Show Thermal emission peak position/ })
  const graph = page.getByRole('slider', { name: 'Flight time' })
  await expect(reopen).toBeVisible()
  await expect(marker).toBeVisible()
  await expect(graph).toBeVisible()
  const time = await graph.getAttribute('aria-valuetext')
  await button(page, 'More').click()
  await button(page, 'Current view').click()
  await expect(button(page, 'Close current view')).toBeFocused()
  const capture = await reading(page).innerText()
  await expect(marker).toHaveCount(0)
  await expect(reopen).toHaveCount(0)
  await expect(graph).toHaveCount(0)
  await checkTabs(page, 'More')
  await checkTabs(page, 'More', true)
  await page.setViewportSize({ width: 568, height: 320 })
  await expect(marker).toBeVisible()
  await checkTabs(page, 'More')
  await button(page, 'Reading guide').click()
  await button(page, 'Camera').click()
  await button(page, 'Close camera').click()
  await expect(button(page, 'Close current view')).toBeFocused()
  await expect(graph).toHaveCount(0)
  await expect(marker).toBeVisible()
  await page.setViewportSize({ width: 320, height: 256 })
  await expect(button(page, 'Play')).toHaveCount(0)
  await page.setViewportSize({ width: 1280, height: 800 })
  await expect(button(page, 'Play')).toBeVisible()
  await expect(graph).toBeVisible()
  await expect(marker).toHaveCount(0)
  await expect(reading(page)).toHaveText(capture, { useInnerText: true })
  await page.setViewportSize({ width: 390, height: 844 })
  await expect(graph).toHaveCount(0)
  await checkTabs(page, 'More')
  await checkTabs(page, 'More', true)
  await page.keyboard.press('Escape')
  await expect(button(page, 'More')).toBeFocused()
  await expect(reopen).toBeVisible()
  await expect(graph).toHaveAttribute('aria-valuetext', time!)
  await reopen.press('Enter')
  await expect(mass).toHaveValue('-1')
  await expect(mass).toHaveAttribute('aria-invalid', 'true')
})
