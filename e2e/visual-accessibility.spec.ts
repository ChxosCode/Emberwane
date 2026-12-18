import { expect, test, type Page } from '../tools/release/browser'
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

// Sample composited backgrounds, including the glass gradient. Mask only
// glyphs so antialiasing and shadows cannot inflate the measured contrast.
async function measure(page: Page, selectors: string[]) {
  const png = await page.screenshot({
    scale: 'css',
    style: `
      canvas { visibility: hidden !important }
      main { background: white !important }
      * { -webkit-text-fill-color: transparent !important; text-shadow: none !important }
    `,
  })
  return page.evaluate(
    async ({ data, selectors }) => {
      const bytes = Uint8Array.from(atob(data), (c) => c.charCodeAt(0))
      const image = await createImageBitmap(new Blob([bytes], { type: 'image/png' }))
      const ctx = new OffscreenCanvas(image.width, image.height).getContext('2d', {
        willReadFrequently: true,
      })!
      ctx.drawImage(image, 0, 0)
      image.close()
      function luminance(x: number, y: number) {
        const pixel = ctx.getImageData(x, y, 1, 1).data
        function linear(channel: number) {
          const value = channel / 255
          return value <= 0.04045 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4
        }
        return 0.2126 * linear(pixel[0]!) + 0.7152 * linear(pixel[1]!) + 0.0722 * linear(pixel[2]!)
      }
      function ratio(a: number, b: number) {
        return (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05)
      }
      const readings = selectors.flatMap((selector) => {
        const elements = [...document.querySelectorAll(selector)]
        if (!elements.length) throw new Error('Missing label ' + selector)
        return elements.map((el) => {
          const box = el.getBoundingClientRect()
          const background = luminance(box.x + box.width / 2, box.y + box.height / 2)
          ctx.fillStyle = getComputedStyle(el).color
          ctx.fillRect(0, 0, 1, 1)
          return { selector, ratio: ratio(background, luminance(0, 0)) }
        })
      })
      // The default FOV knob is near two thirds. Check both sides of the scale.
      const slider = document.querySelector('.fov input')!.getBoundingClientRect()
      const y = slider.y + slider.height / 2
      const tracks = [0.15, 0.92].map((fraction) => {
        const x = slider.left + slider.width * fraction
        return ratio(luminance(x, y), luminance(x, y + 10))
      })
      return { readings, tracks }
    },
    { data: png.toString('base64'), selectors },
  )
}

test('sky labels, transport and field of view remain legible over a white sky', async ({
  page,
}) => {
  await start(page)
  const result = await measure(page, [
    '.bearing span:not(.divider)',
    '.fov span',
    '.transport time',
    '.transport small',
    '.compass b',
    '.launch .action',
    '.hint strong',
  ])
  for (const reading of result.readings)
    expect(reading.ratio, reading.selector).toBeGreaterThanOrEqual(4.5)
  for (const ratio of result.tracks) expect(ratio).toBeGreaterThanOrEqual(3)
})

test('increased contrast keeps the night palette and removes sky bleed-through', async ({
  page,
}) => {
  await start(page)
  const time = page.getByLabel('Simulation UTC')
  const utc = await time.getAttribute('datetime')
  await page.emulateMedia({ contrast: 'more' })
  for (const selector of ['.bearing', '.fov', '.transport.glass', '.panel']) {
    await expect(page.locator(selector).first()).toHaveCSS('background-color', 'rgb(16, 21, 33)')
  }
  await expect(button(page, 'Play')).toHaveCSS('background-color', 'rgb(255, 163, 73)')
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
  await expect(local).toHaveCSS('box-shadow', /3px 0px 0px 0px inset.*0px -2px 0px 0px inset/)
  await local.press('Tab')
  await expect(local).toHaveCSS('box-shadow', /3px 0px 0px 0px inset$/)
  await expect(all).toHaveCSS('box-shadow', /0px -2px 0px 0px inset/)
  await expect(all).toHaveAttribute('aria-pressed', 'false')
})

for (const colorScheme of ['dark', 'light'] as const) {
  test(
    'system colors preserve the slider, layer switches and invalid field in ' + colorScheme,
    async ({ page }) => {
      await page.emulateMedia({ forcedColors: 'active', colorScheme })
      await start(page)
      const { tracks } = await measure(page, [])
      for (const ratio of tracks) expect(ratio).toBeGreaterThanOrEqual(3)
      const fov = page.getByLabel('Field of view', { exact: true })
      await fov.press('ArrowRight')
      await expect(fov).toHaveValue('73')
      await button(page, map).click()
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
      await expect(local).toHaveCSS('text-decoration-line', 'underline')
      await expect(local).toHaveCSS('outline-style', 'dashed')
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
          return box('.launch').bottom <= box('.panel').top && box('.fov').right <= innerWidth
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
  await button(page, map).click()
  await button(page, 'Enhanced').click()
  await expect(button(page, 'Enhanced')).toHaveAttribute('aria-pressed', 'true')
  await page.keyboard.press('Escape')
  await expect(button(page, map)).toBeFocused()
  await expect(page.getByLabel('Field of view', { exact: true })).toBeInViewport({ ratio: 1 })
  await expect(time).toHaveAttribute('datetime', original!)
})
