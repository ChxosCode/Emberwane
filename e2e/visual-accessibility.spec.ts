import { expect, test, type Page } from '../tools/release/browser'
import { openSubject } from './observationRoutes'
import { measure } from '../tools/release/contrast'
import { applyTextSpacing } from './textSpacing'

const button = (page: Page, name: string) => page.getByRole('button', { name, exact: true })
const map = 'Sky map 14 Dec 2026'

test.use({ reducedMotion: 'reduce', viewport: { width: 1280, height: 800 } })

async function start(page: Page) {
  await page.goto('/')
  await button(page, 'Pause').click()
  await page.mouse.move(0, 0)
  await page.evaluate(() => document.fonts.ready)
}

test('sky labels, transport and field of view remain legible over a white sky', async ({
  page,
}) => {
  await start(page)
  const result = await measure(page, [
    '.bearing .angle span',
    '.bearing output',
    '.fov output',
    '.fov span',
    '.transport time',
    '.transport small',
    '.compass b',
    '.launch .action',
    '.hint strong',
  ])
  for (const reading of result.readings)
    expect(reading.ratio, reading.selector).toBeGreaterThanOrEqual(4.5)
  expect(result.tracks).toHaveLength(2)
  for (const ratio of result.tracks) expect(ratio).toBeGreaterThanOrEqual(3)
})

test('increased contrast keeps the night palette and removes sky bleed-through', async ({
  page,
}) => {
  await start(page)
  const time = page.getByLabel('Simulation UTC')
  const utc = await time.getAttribute('datetime')
  await page.emulateMedia({ contrast: 'more' })
  for (const selector of [
    '.bearing',
    '.fov',
    '.transport',
    '.observation-title',
    '.observation-actions',
  ]) {
    await expect(page.locator(selector).first()).toHaveCSS('background-color', 'rgb(19, 20, 22)')
  }
  await expect(button(page, 'Play')).toHaveCSS('background-color', 'rgb(255, 255, 255)')
  await button(page, map).click()
  await expect(page.locator('.carbon-sky')).toHaveCSS('background-color', 'rgb(13, 14, 16)')
  await expect(time).toHaveAttribute('datetime', utc!)
})

test('selection and keyboard focus have independent marks without changing the timeline', async ({
  page,
}) => {
  await start(page)
  await button(page, 'Geminids activity').click()
  const local = button(page, 'Local entries')
  const all = button(page, 'All sky')
  await all.press('Shift+Tab')
  await expect(local).toBeFocused()
  const mark = () => local.evaluate((el) => getComputedStyle(el, '::before').clipPath)
  await expect(local).toHaveAttribute('aria-pressed', 'true')
  await expect(local).toHaveCSS('background-color', 'rgb(198, 203, 211)')
  await expect(local).toHaveCSS('color', 'rgb(20, 21, 23)')
  await expect(local).toHaveCSS('box-shadow', 'none')
  await expect(local).toHaveCSS('outline-style', 'none')
  expect(await mark()).toContain('polygon')
  await local.press('Tab')
  await expect(local).toHaveCSS('background-color', 'rgb(51, 54, 59)')
  expect(await mark()).toContain('polygon')
  await expect(all).toBeFocused()
  await expect(all).toHaveCSS('background-color', 'rgb(198, 203, 211)')
  await expect(all).toHaveCSS('box-shadow', 'none')
  await expect(all).toHaveAttribute('aria-pressed', 'false')
})

for (const colorScheme of ['dark', 'light'] as const) {
  test(
    'system colors preserve the slider, layer switches and invalid field in ' + colorScheme,
    async ({ page }) => {
      await page.emulateMedia({ forcedColors: 'active', colorScheme })
      await start(page)
      const { tracks } = await measure(page, [])
      expect(tracks).toHaveLength(2)
      for (const ratio of tracks) expect(ratio).toBeGreaterThanOrEqual(3)
      const fov = page.getByLabel('Field of view', { exact: true })
      await fov.press('ArrowRight')
      await expect(fov).toHaveValue('73')
      await openSubject(page, 'Meteors')
      const paths = button(page, 'Flight paths')
      const knob = () =>
        paths.locator('i').evaluate((el) => {
          const thumb = getComputedStyle(el, '::after')
          return {
            ink: thumb.backgroundColor,
            fill: getComputedStyle(el).backgroundColor,
            position: thumb.transform,
          }
        })
      const before = await knob()
      expect(before.ink).not.toBe(before.fill)
      await paths.click()
      const after = await knob()
      expect(after.ink).not.toBe(after.fill)
      expect(after.position).not.toBe(before.position)
      await button(page, 'Geminids activity').click()
      const local = button(page, 'Local entries')
      await button(page, 'All sky').press('Shift+Tab')
      await expect(local).toBeFocused()
      await expect(local).toHaveCSS('outline-style', 'none')
      await expect(local).toHaveCSS('text-decoration-line', 'none')
      const focusFill = await local.evaluate((el) => getComputedStyle(el).backgroundColor)
      await local.press('Tab')
      await expect(button(page, 'All sky')).toHaveCSS('background-color', focusFill)
      await expect(local).not.toHaveCSS('background-color', focusFill)
      await expect(local).toHaveAttribute('aria-pressed', 'true')
      const seed = page.getByLabel('Simulation seed', { exact: true })
      await seed.fill('-1')
      await seed.press('Tab')
      await expect(seed).toHaveCSS('border-top-style', 'dashed')
      await expect(button(page, 'Restore value')).toBeFocused()
      await page.keyboard.press('Enter')
      await expect(seed).toHaveValue('837294')
    },
  )
}

test('the timed replay prompt waits for keyboard zoom to finish on a short screen', async ({
  page,
}) => {
  const start = new Date('2026-01-01T00:00:00Z')
  await page.clock.install({ time: start })
  await page.clock.pauseAt(new Date(+start + 1000))
  await page.setViewportSize({ width: 320, height: 200 })
  await page.goto('/')
  await expect(button(page, 'Pause')).toBeVisible()
  await page.clock.fastForward(6000)
  const fov = page.getByLabel('Field of view', { exact: true })
  await fov.press('ArrowLeft')
  await page.clock.fastForward(3000)
  await expect(fov).toBeFocused()
  await page.keyboard.press('ArrowLeft')
  await expect(fov).toHaveValue('70')
  const replay = button(page, 'Watch again')
  await expect(replay).toBeHidden()
  await page.keyboard.press('Shift+Tab')
  await expect(button(page, 'Geminids activity')).toBeFocused()
  await page.keyboard.press('Shift+Tab')
  await expect(page.getByLabel('Playback speed')).toBeFocused()
  await expect(replay).toBeVisible()
})

test('observation reflows around the open panel with text spacing and a magnified viewport', async ({
  page,
}) => {
  await start(page)
  const time = page.getByLabel('Simulation UTC')
  const original = await time.getAttribute('datetime')
  await applyTextSpacing(page)
  await page.getByLabel('Playback speed').selectOption('3600')
  for (const [width, height] of [
    [640, 400],
    [320, 256],
    [320, 200],
    [761, 601],
    [760, 600],
    [861, 601],
    [390, 844],
  ] as const) {
    await page.setViewportSize({ width, height })
    await expect
      .poll(() =>
        page.evaluate(() => {
          const box = (s: string) => document.querySelector(s)!.getBoundingClientRect()
          return box('.launch').bottom <= box('.hint').top && box('.fov').right <= innerWidth
        }),
      )
      .toBe(true)
    const dismiss = button(page, 'Dismiss navigation hint')
    await expect(dismiss).toBeInViewport({ ratio: 1 })
    await dismiss.click({ trial: true })
    await button(page, 'Geminids activity').click()
    const inspect = button(page, 'Inspect featured Geminid')
    await inspect.click({ trial: true })
    const panel = page.locator('#entry-details')
    expect(await panel.evaluate((el) => el.scrollWidth - el.clientWidth)).toBeLessThanOrEqual(1)
    await button(page, 'Play').click({ trial: true })
    await button(page, 'Collapse Geminids panel').click()
    await expect(time).toHaveAttribute('datetime', original!)
  }
  await page.setViewportSize({ width: 320, height: 256 })
  await openSubject(page, 'Meteors')
  await button(page, 'Enhanced').click()
  await expect(button(page, 'Enhanced')).toHaveAttribute('aria-pressed', 'true')
  await page.keyboard.press('Escape')
  await expect(button(page, 'Meteors')).toBeFocused()
  await page.keyboard.press('Escape')
  await expect(button(page, map)).toBeFocused()
  await expect(page.getByLabel('Field of view', { exact: true })).toBeInViewport({ ratio: 1 })
  await expect(time).toHaveAttribute('datetime', original!)
})
