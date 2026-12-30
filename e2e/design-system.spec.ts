import { openObservationSettings, setupTab } from './setupRoutes'
import { showFlightGraph, showModels, openTool } from './tools'
import { openActivity } from './observationRoutes'
import { expect, test, type Locator, type Page } from '../tools/release/browser'

const button = (p: Page, name: string) => p.getByRole('button', { name, exact: true })
const label = (p: Page, name: string) =>
  p.getByLabel(name, { exact: true }).filter({ visible: true })
async function expectFocusCue(control: Locator) {
  await expect(control).toHaveCSS('outline-style', 'none')
  await expect(control).toHaveCSS('box-shadow', 'none')
  await expect(control).toHaveCSS('background-color', 'rgb(198, 203, 211)')
}
async function enter(p: Page) {
  await p.goto('/')
  await button(p, 'Pause').click()
  await openObservationSettings(p)
  await label(p, 'Start time (UTC)').fill('08:01:26')
  await setupTab(p, 'Meteors')
  await label(p, 'Show Geminid flights').check()
  await label(p, 'Sky model').selectOption('thermal')
}

async function insideViewport(locator: Locator) {
  const issues = await locator.evaluateAll((elements) =>
    elements.flatMap((el) => {
      if (!el.getClientRects().length) return []
      const box = el.getBoundingClientRect()
      if (
        box.left < -1 ||
        box.right > innerWidth + 1 ||
        box.top < -1 ||
        box.bottom > innerHeight + 1 ||
        el.scrollWidth > el.clientWidth + 2
      )
        return [
          [
            el.getAttribute('aria-label') || el.textContent?.slice(0, 30),
            box.x,
            box.y,
            box.width,
            box.height,
            el.scrollWidth,
          ],
        ]
      return []
    }),
  )
  expect(issues).toEqual([])
}

test('shared states protect native focus, invalid drafts and reduced motion', async ({
  page: p,
}) => {
  await p.emulateMedia({ reducedMotion: 'reduce' })
  await enter(p)
  const dialog = p.getByRole('dialog')
  await expect(dialog).toHaveCSS('animation-name', 'none')
  await expect(dialog.locator('.cw-panel')).toHaveCSS('border-radius', '6px')
  await expect(button(p, 'Restart observation')).toHaveCSS('background-color', 'rgb(233, 235, 238)')
  const select = label(p, 'Sky model')
  await select.press('Shift+Tab')
  await p.keyboard.press('Tab')
  await expect(select).toBeFocused()
  await expect(select).toHaveCSS('outline-style', 'none')
  await expectFocusCue(dialog.locator('.choice').filter({ has: select }))
  await button(p, 'Restart observation').click()
  await openActivity(p)
  await expect(button(p, 'Local entries')).toHaveCSS('color', 'rgb(245, 245, 244)')
  await expect(button(p, 'Local entries')).toHaveCSS('font-weight', '600')
  await expect(button(p, 'Inspect flight')).toBeInViewport({ ratio: 1 })
  await button(p, 'Inspect flight').click()
  await showFlightGraph(p)
  const cursor = p.getByLabel('Flight time', { exact: true })
  const plot = p.locator('.flight-plot .plot')
  await cursor.click()
  await expect(plot).toHaveCSS('outline-style', 'none')
  await cursor.press('ArrowRight')
  await expect(cursor).toBeFocused()
  await expect(plot).toHaveCSS('background-color', 'rgb(51, 54, 59)')
  await expect(plot.locator('.cursor-line')).toHaveCSS('stroke-width', '3px')
  await showModels(p)
  await button(p, 'Jump to thermal emission peak').click()
  await button(p, 'Watch').click()
  await button(p, 'Edit experiment').click()
  const panel = p.getByRole('region', { name: 'Experiment', exact: true })
  await expect(panel).toHaveCSS('outline-style', 'none')
  await expect(panel).toHaveCSS('animation-name', 'none')
  await expect(p.locator('.flight-stack')).toHaveCSS('background-color', 'rgb(24, 25, 27)')
  await expect(p.locator('.flight-stack')).toHaveCSS('border-radius', '6px')
  // Use the rendered field width, including native number steppers.
  const speed = label(p, 'Air-relative speed at entry')
  await expect(speed).toHaveValue('35.21899')
  expect(
    await speed.evaluate((input: HTMLInputElement) => input.scrollWidth - input.clientWidth),
  ).toBeLessThanOrEqual(1)
  const mass = label(p, 'Mass')
  await mass.fill('0.009')
  await mass.press('Tab')
  await expect(mass).toHaveCSS('border-top-color', 'rgb(255, 218, 128)')
  const restore = button(p, 'Restore value')
  await expect(restore).toBeFocused()
  await expect(restore).toHaveAccessibleDescription(/Restore Mass/)
  await restore.press('Tab')
  const slider = label(p, 'Mass slider')
  await expect(slider).toBeFocused()
  await expect(slider).toHaveCSS('background-color', 'rgb(198, 203, 211)')
  await expect(button(p, 'Loop experiment')).toBeDisabled()
  await expect(panel.locator('.correction .validation-error')).toBeInViewport()
  await expect(p.locator('.ui-deck .play')).toHaveCSS('transition-duration', '0s')
})

test('scientific controls and measured timelines fit at compact boundaries', async ({
  page: p,
}) => {
  const sizes = [
    [320, 568],
    [390, 844],
    [579, 780],
    [580, 780],
    [581, 780],
    [719, 860],
    [720, 860],
    [721, 860],
    [759, 882],
    [760, 882],
    [761, 882],
    [844, 390],
    [1024, 768],
    [1280, 800],
    [1440, 900],
  ] as const
  const resize = async (width: number, height: number) => {
    await p.setViewportSize({ width, height })
    // Let the timeline resize observer update the camera before checking layout.
    await p.evaluate(
      () =>
        new Promise<void>((resolve) =>
          requestAnimationFrame(() => requestAnimationFrame(() => resolve())),
        ),
    )
  }
  await enter(p)
  await button(p, 'Restart observation').click()
  await openActivity(p)
  await button(p, 'Inspect flight').click()
  await showModels(p)
  await button(p, 'Jump to thermal emission peak').click()
  await button(p, 'Watch').click()
  await openTool(p, 'Illumination')
  await button(p, 'Try 1 kg fireball').click()
  await expect(p.getByTestId('flash-power')).toHaveText('11.44 MW')
  await expect(p.locator('.flight-identity')).toContainText('1 kg')
  await button(p, 'Close panel').click()
  const utc = await p.getByLabel('Flight time', { exact: true }).getAttribute('aria-valuetext')
  for (const [w, h] of sizes) {
    await resize(w, h)
    await insideViewport(
      p.locator(
        '.workspace .bar,.flight-tools,.flight-stack,.hud header .tools,.workspace .plot-head',
      ),
    )
    await expect(p.getByLabel('Flight time', { exact: true })).toHaveAttribute(
      'aria-valuetext',
      utc!,
    )
    await expect(p.locator('.graph text').first()).toHaveCSS('font-size', '12px')
  }
  await p.keyboard.press('o')
  await expect(button(p, 'Play recovery')).toBeVisible()
  for (const [w, h] of sizes) {
    await resize(w, h)
    await insideViewport(
      p.locator(
        '.ui-study .ui-deck, .study-transport, .ui-study .ui-deck button, .study-chart, .study-chart .track input, .study-tabs, .study-flyout .scientific-summary button',
      ),
    )
    // Recovery uses a single, horizontal summary at every breakpoint.
    // Its own measured width determines the title size, including tablet.
    const header = p.locator('.observer-panel .scientific-summary')
    const width = await header.evaluate((el) => el.clientWidth)
    await expect(header.locator('.star-name strong')).toHaveCSS(
      'font-size',
      width <= 380 ? '13px' : '14px',
    )
    await expect(header.locator('.measure')).toHaveCount(2)
    await expect(header.locator('.measure.lead')).toHaveCount(1)
    await expect(header.getByRole('group', { name: 'Observer comparison' })).toBeVisible()
    await expect(header).toHaveClass(/horizontal/)
    await expect(button(p, 'Observer A')).toHaveCount(1)
  }
  await p.keyboard.press('o')
  await openTool(p, 'After flight')
  await button(p, 'Simulate persistent train').click()
  await expect(button(p, 'Play train')).toBeVisible()
  for (const [w, h] of sizes) {
    await resize(w, h)
    await insideViewport(
      p.locator(
        '.ui-study .ui-deck, .study-transport, .ui-study .ui-deck button, .study-chart, .study-chart .track input, .study-tabs, .study-flyout .scientific-summary button',
      ),
    )
  }
  expect(await p.pageErrors()).toEqual([])
})
