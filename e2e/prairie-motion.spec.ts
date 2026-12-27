import { observationTitle, setupTab } from './setupRoutes'
import { openConditions } from './observationRoutes'
import { expect, test, type Page } from '../tools/release/browser'
import { waitForSurvey } from './tools'

const button = (p: Page, name: string) => p.getByRole('button', { name, exact: true })
const landscape = (p: Page) => p.getByRole('combobox', { name: 'Landscape', exact: true })
const motion = (p: Page) => p.getByRole('checkbox', { name: 'Grass motion' })

async function openPrairie(p: Page, touch = false) {
  await p.goto('/')
  await button(p, 'Pause').click()
  await observationTitle(p).click()
  await p.getByLabel('Start time (UTC)').fill('08:00:00')
  await setupTab(p, 'Meteors')
  await p.getByLabel('Show Geminid flights').uncheck()
  await setupTab(p, 'Sky & display')
  await expect(landscape(p)).toHaveValue('open-prairie')
  await expect(motion(p)).toHaveCount(0)
  await button(p, 'Restart observation').click()
  if (touch) await p.getByRole('button', { name: /14 Dec 2026/ }).tap()
  else await button(p, 'Reset view').click()
  await openConditions(p)
  await p.locator('[data-landscape] summary:visible').click()
  await expect(motion(p)).not.toBeChecked()
}

async function visibility(p: Page, hidden: boolean) {
  await p.evaluate((hidden) => {
    Object.defineProperty(document, 'hidden', { value: hidden, configurable: true })
    document.dispatchEvent(new Event('visibilitychange'))
  }, hidden)
}

test.use({ viewport: { width: 1280, height: 800 }, reducedMotion: 'no-preference' })
test.afterEach(async ({ page }) => {
  expect(await page.pageErrors()).toEqual([])
  await expect(page.locator('vite-error-overlay')).toHaveCount(0)
})

test('the breeze moves only grass, freezes with the sky and replays at the same UTC', async ({
  page: p,
}) => {
  await openPrairie(p)
  for (let i = 0; i < 2; i++) await p.keyboard.press('Shift+ArrowDown')
  await expect(p.getByTestId('altitude')).toHaveText('0°')

  // The level 72° camera puts the astronomical horizon at y=400. Include
  // a strip down to −6.6°, comfortably above the first moving grass.
  async function crop(y: number, height: number, x = 0, width = 1280) {
    await p.evaluate(
      () =>
        new Promise<void>((done) =>
          requestAnimationFrame(() => requestAnimationFrame(() => done())),
        ),
    )
    return p.screenshot({ clip: { x, y, width, height } })
  }
  const grass = () => crop(515, 285)
  const withControls = () => crop(526, 125, 460, 360)
  const stillCenter = await withControls()
  await button(p, 'Hide controls').click()
  await waitForSurvey(p)
  const sky = await crop(0, 464)
  const still = await grass()
  await p.keyboard.press('h')
  await motion(p).check()
  await button(p, 'Hide controls').click()
  const fixedTime = await grass()
  expect(fixedTime.equals(still)).toBe(false)
  expect((await crop(0, 464)).equals(sky)).toBe(true)
  expect((await grass()).equals(fixedTime)).toBe(true)
  await p.keyboard.press('l')
  expect((await grass()).equals(fixedTime)).toBe(false)
  await p.keyboard.press('j')
  expect((await grass()).equals(fixedTime)).toBe(true)

  // Rate changes while paused should immediately resolve the appropriate
  // wind at this exact UTC, even when no flight layer is requesting redraws.
  await p.keyboard.press('h')
  const movingCenter = await withControls()
  expect(movingCenter.equals(stillCenter)).toBe(false)
  for (const [rate, expected] of [
    ['60', stillCenter],
    ['10', movingCenter],
    ['1', movingCenter],
  ] as const) {
    await p.getByLabel('Playback speed').selectOption(rate)
    expect((await withControls()).equals(expected), rate + '×').toBe(true)
  }

  await motion(p).uncheck()
  await button(p, 'Hide controls').click()
  expect((await grass()).equals(still)).toBe(true)
  await p.keyboard.press('h')
  await motion(p).check()
  await button(p, 'Hide controls').click()
  expect((await grass()).equals(fixedTime)).toBe(true)

  await p.emulateMedia({ reducedMotion: 'reduce' })
  expect((await grass()).equals(still)).toBe(true)
  await p.keyboard.press('h')
  await expect(motion(p)).toBeDisabled()
  await p.emulateMedia({ reducedMotion: 'no-preference' })
  await expect(motion(p)).toBeChecked()
  await button(p, 'Hide controls').click()
  expect((await grass()).equals(fixedTime)).toBe(true)

  await p.keyboard.press('Space')
  await expect.poll(async () => (await grass()).equals(fixedTime)).toBe(false)
  await visibility(p, true)
  const held = await grass()
  expect((await grass()).equals(held)).toBe(true)
  await visibility(p, false)
  await expect.poll(async () => (await grass()).equals(held)).toBe(false)
})

test.describe('touch landscape settings', () => {
  test.use({ viewport: { width: 390, height: 844 }, hasTouch: true })
  test('motion survives quality and landscape changes without replacing the skyline', async ({
    page: p,
  }) => {
    await openPrairie(p, true)
    const quality = p.getByRole('combobox', { name: 'Landscape quality' })
    const stats = p.getByTestId('landscape-visible')
    const skyArea = await stats.innerText()
    await expect(quality).toHaveAccessibleDescription(/Using Compact/)
    await motion(p).scrollIntoViewIfNeeded()
    await expect(motion(p)).toBeInViewport({ ratio: 1 })
    await motion(p).tap()
    await expect(motion(p)).toBeChecked()
    await quality.selectOption('high')
    await expect(quality).toHaveAccessibleDescription(/Using High/)
    await expect(motion(p)).toBeChecked()
    await expect(stats).toHaveText(skyArea)
    await landscape(p).selectOption('mountain-valley')
    await expect(landscape(p)).toHaveAttribute('aria-busy', 'false')
    await expect(motion(p)).toHaveCount(0)
    await landscape(p).selectOption('open-prairie')
    await expect(landscape(p)).toHaveAttribute('aria-busy', 'false')
    await expect(motion(p)).toBeChecked()
    await expect(stats).toHaveText(skyArea)
    await expect(p.getByLabel('Simulation UTC')).toContainText('08:00:00')
  })
})
