import { expect, test, type Page } from '../tools/release/browser'
import { chooseShower, setupTab } from './setupRoutes'

const button = (p: Page, name: string) => p.getByRole('button', { name, exact: true })
const guard = (p: Page) => p.getByRole('dialog', { name: 'Discard unfinished changes?' })
const settings = (p: Page) => p.getByRole('dialog', { name: 'Observation settings' })

test.use({ viewport: { width: 1280, height: 800 }, reducedMotion: 'reduce' })
test.beforeEach(async ({ page }) => {
  await page.goto('/')
  await button(page, 'Pause').click()
  await button(page, 'Observation settings').click()
})

test('a changed observation is protected on close, after a rail detour and on backdrop dismissal', async ({
  page,
}) => {
  const utc = page.getByLabel('Simulation UTC')
  const instant = await utc.getAttribute('datetime')
  const start = settings(page).getByLabel('Start time (UTC)')
  await start.fill('11:27:30')
  const close = button(page, 'Close observation settings')
  await close.click()
  await expect(guard(page)).toContainText('observation settings')
  await expect(button(page, 'Keep editing')).toBeFocused()
  await page.keyboard.press('Escape')
  await expect(close).toBeFocused()
  await button(page, 'Go to Library').click()
  await button(page, 'Go to Observation').click()
  await expect(start).toHaveValue('11:27:30')
  await page.mouse.click(925, 420)
  await expect(guard(page)).toContainText('observation settings')
  await button(page, 'Keep editing').click()
  await expect(start).toHaveValue('11:27:30')
  await close.click()
  await button(page, 'Discard edit').click()
  await expect(page.getByRole('dialog')).toHaveCount(0)
  await expect(utc).toHaveAttribute('datetime', instant!)
  await expect(button(page, 'Play')).toBeVisible()
  await button(page, 'Observation settings').click()
  await expect(start).toHaveValue('08:01:20')
})

test('Escape corrects the field first and explicit Cancel abandons the edited form directly', async ({
  page,
}) => {
  const latitude = settings(page).getByLabel('Latitude (°)', { exact: true })
  await latitude.fill('43')
  await latitude.press('Enter')
  await latitude.fill('119')
  await latitude.press('Escape')
  await expect(latitude).toHaveValue('43')
  await expect(guard(page)).toHaveCount(0)
  await latitude.press('Escape')
  await expect(button(page, 'Keep editing')).toBeFocused()
  await button(page, 'Keep editing').click()
  await expect(latitude).toHaveValue('43')
  await button(page, 'Cancel observation settings').click()
  await expect(page.getByRole('dialog')).toHaveCount(0)
  await button(page, 'Observation settings').click()
  await expect(latitude).toHaveValue('41.8781')
})

test('browsing, restoring original values and reverting a shower choice need no confirmation', async ({
  page,
}) => {
  await setupTab(page, 'Sky & display')
  await setupTab(page, 'Meteors')
  await chooseShower(page, 'PER')
  await chooseShower(page, 'GEM')
  const start = settings(page).getByLabel('Start time (UTC)')
  await start.fill('12:34:56')
  await start.fill('08:01:20')
  await button(page, 'Close observation settings').click()
  await expect(page.getByRole('dialog')).toHaveCount(0)
  await expect(button(page, 'Observation settings')).toBeFocused()
})

test('closing a pending landscape change stops the request without a second decision', async ({
  page,
}) => {
  let release!: () => void
  const waiting = new Promise<void>((resolve) => (release = resolve))
  await page.route(/mountain-valley-(?:8192|4096)[^/]*\.webp/, async (route) => {
    await waiting
    await route.continue()
  })
  try {
    await setupTab(page, 'Sky & display')
    await settings(page).getByLabel('Landscape', { exact: true }).selectOption('mountain-valley')
    await button(page, 'Restart observation').click()
    await expect(button(page, 'Cancel landscape change')).toBeVisible()
    await button(page, 'Close observation settings').click()
    await expect(page.getByRole('dialog')).toHaveCount(0)
  } finally {
    release()
    await page.unrouteAll({ behavior: 'wait' })
  }
  await button(page, 'Observation settings').click()
  await setupTab(page, 'Sky & display')
  await expect(settings(page).getByLabel('Landscape', { exact: true })).toHaveValue('open-prairie')
})
