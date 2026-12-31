import { expect, test, type Page } from '../tools/release/browser'

import { scanAccessibility } from '../tools/release/accessibility'

const button = (page: Page, name: string) => page.getByRole('button', { name, exact: true })
const replay = (page: Page) => page.getByRole('region', { name: 'Meteor replay', exact: true })
const cursor = (page: Page) => replay(page).getByRole('slider', { name: 'Meteor replay cursor' })

async function start(page: Page, summer = false) {
  await page.goto('/')
  await button(page, 'Explore').click()
  await button(page, 'Guided examples').click()
  await button(page, summer ? 'Watch Perseids' : 'Watch Geminids').click()
  await expect(button(page, 'Leave visit')).toBeVisible()
  await button(page, 'Pause').click()
  const time = await page.getByLabel('Simulation UTC').getAttribute('datetime')
  await button(page, 'Sky').click()
  await page
    .getByRole('region', { name: 'Highlights' })
    .getByRole('button', { name: 'Replay', exact: true })
    .click()
  await expect(cursor(page)).toHaveAttribute('max', summer ? '452' : '300')
  return time!
}

test('Guided replays the original pulse through card dismissal, options and return', async ({
  page,
}) => {
  const original = await start(page, true)
  await expect(replay(page)).toContainText('Swift–Tuttle')
  await expect(cursor(page)).toHaveAttribute('aria-valuetext', /negative 1.24/)
  await expect(cursor(page)).toHaveValue('344')
  await cursor(page).press('Home')
  await expect(cursor(page)).toHaveValue('0')
  await expect(replay(page)).toContainText('Dark')
  await button(page, 'Jump to brightest moment').focus()
  await page.keyboard.press('p')
  await expect(cursor(page)).toHaveValue('344')
  const peak = Number(await cursor(page).inputValue())
  await button(page, 'Hide meteor card').click()
  await expect(button(page, 'Open meteor information')).toBeVisible()
  await cursor(page).press('ArrowLeft')
  await expect(cursor(page)).toHaveValue(String(peak - 1))
  await button(page, 'View Perseid meteor details').click()
  await expect(cursor(page)).toHaveValue(String(peak - 1))
  await button(page, 'About this crossing').click()
  await expect(replay(page)).toContainText('109P/Swift–Tuttle')
  await expect(replay(page)).not.toContainText('Missed')
  await page.keyboard.press('Escape')
  await expect(button(page, 'About this crossing')).toHaveAttribute('aria-expanded', 'false')
  await button(page, 'Replay options').click()
  await button(page, '100 ms').click()
  await page.keyboard.press('Escape')
  await button(page, 'Back 100 milliseconds').click()
  await expect(cursor(page)).toHaveValue(String(peak - 101))
  await page.keyboard.press('Shift+l')
  await expect(cursor(page)).toHaveValue(String(peak - 1))
  await page.keyboard.press('Alt+l')
  await expect(cursor(page)).toHaveValue(String(peak))
  await button(page, 'Path').click()
  await expect(button(page, 'Path')).toHaveAttribute('aria-pressed', 'true')
  await button(page, 'Follow').click()
  await expect(button(page, 'Follow')).toHaveAttribute('aria-pressed', 'true')
  await button(page, 'Radiant relationship').click()
  await expect(page.getByRole('region', { name: 'Radiant relationship' })).toBeVisible()
  await page.keyboard.press('Escape')
  await expect(cursor(page)).toHaveValue(String(peak))
  await button(page, 'Back to observation').click()
  await expect(replay(page)).toBeHidden()
  await expect(page.getByLabel('Simulation UTC')).toHaveAttribute('datetime', original)
})

test('Guided replay on a small phone retains the same step and curve through rotation', async ({
  page,
}) => {
  await page.setViewportSize({ width: 320, height: 668 })
  await start(page)
  await button(page, 'Replay options').click()
  await button(page, '1 ms').click()
  await page.keyboard.press('Escape')
  const value = Number(await cursor(page).inputValue())
  await button(page, 'Forward 1 millisecond').click()
  await expect(cursor(page)).toHaveValue(String(value + 1))
  await button(page, 'Hide meteor card').click()
  for (const [width, height] of [
    [568, 320],
    [390, 844],
    [844, 390],
  ] as const) {
    await page.setViewportSize({ width, height })
    await expect(cursor(page)).toHaveValue(String(value + 1))
    await expect(button(page, 'Open meteor information')).toBeInViewport()
    await expect(button(page, 'Back to observation')).toBeInViewport()
    await expect
      .poll(() => page.locator('.replay-deck').evaluate((d) => d.scrollWidth <= d.clientWidth + 1))
      .toBe(true)
  }
  await button(page, 'Open meteor information').click()
  await button(page, 'Frame path').click()
  await button(page, 'Replay options').click()
  await button(page, 'Continue from here Paused').click()
  await expect(replay(page)).toBeHidden()
  await expect(button(page, 'Play')).toBeVisible()
})

test('Guided current view and Help describe this crossing without laboratory shortcuts', async ({
  page,
}) => {
  await start(page, true)
  await scanAccessibility(page, 'Guided replay')
  await page.keyboard.press('s')
  const snapshot = page.getByRole('region', { name: 'Current view', exact: true })
  await expect(snapshot).toContainText('Received magnitude')
  await expect(snapshot).toContainText('−1.24 mag')
  await expect(snapshot).not.toContainText('Simulated outcome')
  await button(page, 'Close current view').click()
  await page.keyboard.press('?')
  await expect(page.getByText('Read the brightness curve', { exact: true })).toBeVisible()
  await button(page, 'Keyboard shortcuts').click()
  await expect(page.getByText('Brightest received light', { exact: true })).toBeVisible()
  await expect(page.getByText('Study recovery', { exact: true })).toHaveCount(0)
  await page.keyboard.press('Escape')
  await expect(cursor(page)).toHaveValue('344')
})

test('Guided examples retain a hypothetical fireball and the terrain comparison', async ({
  page,
}) => {
  await page.goto('/')
  await button(page, 'Pause').click()
  const time = await page.getByLabel('Simulation UTC').getAttribute('datetime')
  await button(page, 'Explore').click()
  await button(page, 'Guided examples').click()
  await button(page, 'Explore a fireball').click()
  await expect(replay(page)).toContainText('hypothetical fireball', { timeout: 12000 })
  await button(page, 'Look toward the ground').click()
  await button(page, 'Restore view').click()
  await button(page, 'Replay options').click()
  await button(page, 'Leave example').click()
  await expect(page.getByLabel('Simulation UTC')).toHaveAttribute('datetime', time!)
  await button(page, 'Explore').click()
  await button(page, 'Guided examples').click()
  await button(page, 'Compare landscapes').click()
  await expect(cursor(page)).toBeVisible({ timeout: 12000 })
  const at = await cursor(page).inputValue()
  const landscape = replay(page).getByRole('combobox', { name: 'Landscape', exact: true })
  await expect(landscape).toHaveValue('open-prairie')
  await landscape.selectOption('mountain-valley')
  await expect(replay(page)).toContainText('Obscured', { timeout: 10000 })
  await expect(cursor(page)).toHaveValue(at)
  await landscape.selectOption('open-prairie')
  await expect(replay(page)).toContainText('−0.92', { timeout: 10000 })
  await expect(cursor(page)).toHaveValue(at)
})
