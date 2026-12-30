import { openObservationSettings } from './setupRoutes'
import { expect, test, type Page } from '../tools/release/browser'
import { scanAccessibility } from '../tools/release/accessibility'
const button = (p: Page, name: string) => p.getByRole('button', { name, exact: true })
const sequence = (p: Page) => p.getByRole('group', { name: 'Event sequence' })
const clock = (p: Page) => p.getByLabel('Simulation UTC', { exact: true })
const field = (p: Page, name: string) => p.getByRole('textbox', { name, exact: true })
async function click(p: Page, ...names: string[]) {
  for (const name of names) await button(p, name).click()
}
async function winter(p: Page) {
  await p.goto('/')
  await click(p, 'Pause', 'Explore', 'Winter’s Last Light')
  await expect(p.getByRole('dialog')).toHaveCount(0, { timeout: 20000 })
  await click(p, 'Pause', 'Rewind 10 seconds')
}
test.use({ viewport: { width: 1440, height: 900 }, reducedMotion: 'reduce' })
test('L keeps cards distinct, rehearses a peak and parks a draft across a library detour', async ({
  page: p,
}) => {
  test.slow()
  await winter(p)
  const live = await clock(p).getAttribute('datetime')
  await click(p, 'Scenario overview')
  const events = sequence(p).locator('.tl-event')
  await expect(events).toHaveCount(3)
  await expect(sequence(p).locator('img')).toHaveCount(3)
  const photos = await sequence(p)
    .locator('img')
    .evaluateAll((images) => images.map((el) => el.getAttribute('src')))
  expect(new Set(photos).size).toBe(3)
  await expect(button(p, 'Attach timeline')).toBeVisible()
  await scanAccessibility(p, 'Scenario with Linked Strip')
  await events.nth(1).click()
  await expect(events.nth(1)).toHaveAttribute('aria-pressed', 'true')
  await expect(p.getByRole('article')).toContainText('Through the veil')
  await click(p, 'Edit opening')
  await expect(button(p, 'Play preview')).toBeEnabled()
  await field(p, 'Seconds from start').fill('2.125')
  await events.nth(2).click()
  const slider = p.getByLabel('Preview position')
  await expect(slider).toHaveValue('17439')
  await expect(field(p, 'Seconds from start')).toHaveValue('2.125')
  await click(p, 'Camera')
  const frame = p.getByRole('group', { name: 'Preview sky' })
  await frame.press('ArrowRight')
  const camera = await frame.textContent()
  await click(p, 'Attach timeline', 'Fold panel')
  await expect(events.nth(2)).toHaveAttribute('aria-pressed', 'true')
  await expect(slider).toHaveValue('17439')
  await click(p, 'Go to Library')
  await expect(sequence(p)).toHaveCount(0)
  await expect(button(p, 'Go to Opening')).toHaveAttribute('data-draft', 'true')
  await click(p, 'Go to Opening')
  await expect(button(p, 'Play preview')).toBeEnabled()
  await expect(slider).toHaveValue('17439')
  await expect(frame).toHaveText(camera!)
  await expect(button(p, 'Camera')).toHaveAttribute('aria-pressed', 'true')
  await expect(button(p, 'Detach timeline')).toBeVisible()
  await click(p, 'Hide preview controls', 'Show controls')
  await expect(frame).toBeFocused()
  await frame.press('a')
  await expect(button(p, 'Attach timeline')).toBeVisible()
  await frame.press('t')
  await expect(sequence(p)).toHaveCount(0)
  await expect(slider).toHaveValue('17439')
  await frame.press('t')
  await frame.press('k')
  await expect(button(p, 'Reopen panel')).toBeVisible()
  await click(p, 'Reopen panel', 'Time')
  await expect(field(p, 'Seconds from start')).toHaveValue('2.125')
  await click(p, 'Cancel', 'Close scenario')
  await expect(clock(p)).toHaveAttribute('datetime', live!)
  await expect(button(p, 'Play')).toBeVisible()
})
test('Opening keeps an unapplied text error but releases it on explicit cancel', async ({
  page: p,
}) => {
  await winter(p)
  await click(p, 'Scenario overview', 'Edit opening', 'Camera')
  const altitude = field(p, 'Altitude')
  await altitude.fill('-6')
  await expect(button(p, 'Apply opening')).toBeDisabled()
  await click(p, 'Go to Explore', 'Go to Opening')
  await expect(altitude).toHaveValue('-6')
  await expect(button(p, 'Apply opening')).toBeDisabled()
  await altitude.press('Escape')
  await expect(altitude).toHaveValue('24')
  await click(p, 'Cancel', 'Go to Observation')
  await expect(p.getByLabel('Keep scenario opening')).toBeChecked()
  await click(p, 'Go to Scenario', 'Edit opening', 'Camera')
  await expect(altitude).toHaveValue('24')
})
test('a selected event survives the live sky handoff and settings opened by title retain the opening choice', async ({
  page: p,
}) => {
  await winter(p)
  await openObservationSettings(p)
  await expect(p.getByLabel('Keep scenario opening')).toBeChecked()
  await click(p, 'Go to Scenario')
  await sequence(p).locator('.tl-event').nth(1).click()
  await click(p, 'Live sky')
  await expect(p.getByRole('dialog')).toHaveCount(0)
  await expect(p.getByRole('article', { name: 'Selected authored meteor' })).toContainText(
    'Through the veil',
  )
})
test.describe('compact Linked Strip', () => {
  test.use({ viewport: { width: 390, height: 844 }, hasTouch: true })
  test('attachment, rotation, opening and selection stay independent', async ({ page: p }) => {
    test.slow()
    await winter(p)
    await click(p, 'More', 'Scenario', 'Edit opening', 'Camera')
    await expect(button(p, 'Play preview')).toBeEnabled()
    const events = sequence(p).locator('.tl-event')
    const slider = p.getByLabel('Preview position')
    for (const [w, h] of [
      [390, 844],
      [844, 390],
      [568, 320],
      [320, 568],
    ] as const) {
      await p.setViewportSize({ width: w, height: h })
      for (const name of ['Attach timeline', 'Detach timeline']) {
        await expect(button(p, name)).toBeInViewport()
        await button(p, name).tap()
        await events.last().tap()
        await expect(slider).toHaveValue('19564')
        await expect(button(p, 'Play preview')).toBeInViewport()
        await expect(button(p, 'Apply opening')).toBeInViewport()
        const dims = await p
          .locator('dialog[open]')
          .evaluate((el) => el.scrollWidth - el.clientWidth)
        expect(dims).toBeLessThanOrEqual(1)
      }
    }
  })
})
