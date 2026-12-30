import { expect, test, type Page } from '../tools/release/browser'
import { seekUtc } from '../e2e/observationRoutes'
import { showModels, waitForSurvey } from '../e2e/tools'

const button = (page: Page, name: string) => page.getByRole('button', { name, exact: true })
const clock = (page: Page) => page.getByLabel('Flight time', { exact: true })
async function click(page: Page, ...actions: string[]) {
  for (const action of actions) await button(page, action).click()
}

async function open(page: Page, width: number, height: number, demo = false) {
  await page.setViewportSize({ width, height })
  await page.goto(demo ? './?demo' : './')
  await expect(page).toHaveTitle('Emberwane · Explore the Sky')
  await expect(page).toHaveURL(demo ? './?demo' : './')
  await expect(page.locator('vite-error-overlay, script[src*="/@vite/client"]')).toHaveCount(0)
  await expect(button(page, 'Pause')).toBeVisible({ timeout: 20000 })
  await click(page, 'Pause')
  if (demo) await click(page, 'Rewind 10 seconds')
  else await seekUtc(page, '2026-12-14T08:01:20.000Z')
  const sky = page.getByLabel('Night sky', { exact: true })
  await expect(sky).toBeVisible()
  expect(
    await sky.evaluate((element) => {
      const gl = (element as HTMLCanvasElement).getContext('webgl2')
      return gl && !gl.isContextLost() && gl.drawingBufferWidth > 0 && gl.drawingBufferHeight > 0
    }),
  ).toBe(true)
  if (!demo) await waitForSurvey(page)
}

async function inspect(page: Page, shower: string, empirical: string, thermal: string) {
  await click(page, 'Inspect featured ' + shower)
  await expect(clock(page)).toHaveAttribute('aria-valuetext', empirical, { timeout: 20000 })
  await showModels(page)
  const peak = button(page, 'Jump to thermal emission peak')
  await expect(peak).toBeEnabled({ timeout: 20000 })
  await peak.click()
  await button(page, 'Watch').click()
  await expect(clock(page)).toHaveAttribute('aria-valuetext', thermal)
}

async function capture(page: Page, scene: 'peak' | 'obscured' = 'peak') {
  const info = test.info()
  const path = info.outputPath('workspace.png')
  // The chart can update before the next WebGL frame. Sample the composed
  // image after the draw and the next paint, with no polling or retries.
  await page.evaluate(
    () =>
      new Promise<void>((done) => requestAnimationFrame(() => requestAnimationFrame(() => done()))),
  )
  const ring = page.locator('.head-ring')
  if (scene === 'obscured') await expect(ring).toBeHidden()
  else await expect(ring).toBeInViewport({ ratio: 1 })
  const png = await page.screenshot({ path, scale: 'css' })
  await info.attach('workspace', { path, contentType: 'image/png' })
  if (scene === 'obscured') return

  // Both reference peaks have a white core. Sample inside the 18px ring
  // so its outline and the adjacent annotation cannot satisfy the check.
  const bright = await ring.evaluate(async (el, data) => {
    const r = el.getBoundingClientRect()
    const x = Math.round(r.left + r.width / 2)
    const y = Math.round(r.top + r.height / 2)
    const bytes = Uint8Array.from(atob(data), (c) => c.charCodeAt(0))
    const image = await createImageBitmap(new Blob([bytes], { type: 'image/png' }))
    const ctx = new OffscreenCanvas(10, 10).getContext('2d')!
    ctx.drawImage(image, 5 - x, 5 - y)
    image.close()
    const pixels = ctx.getImageData(0, 0, 10, 10).data
    let count = 0
    for (let i = 0; i < pixels.length; i += 4)
      if (pixels[i]! + pixels[i + 1]! + pixels[i + 2]! > 700) count++
    return count
  }, png.toString('base64'))
  expect(bright, 'The rendered meteor must be inside its marker').toBeGreaterThan(0)
}

test.describe.configure({ timeout: 90000 })
test.use({ reducedMotion: 'reduce' })

test('Geminid workers and studies', async ({ page }) => {
  await open(page, 1280, 800)
  await click(page, 'Geminids activity', 'All sky')
  await expect(page.getByTestId('sightings').locator('dd').first()).toHaveText('1.42', {
    timeout: 20000,
  })
  await inspect(page, 'Geminid', '08:01:27.462 UTC', '08:01:27.711 UTC')
  const readings = page.getByRole('region', { name: 'Chart readings', exact: true })
  await button(page, 'Chart readings').press('Enter')
  await expect(readings).toContainText('1,480 W')
  await capture(page)
  await page.keyboard.press('Escape')
  await expect(readings).toBeHidden()
  await click(page, 'Tools', 'After flight', 'Study recovery')
  await expect(button(page, 'Play recovery')).toBeVisible({ timeout: 20000 })
  await click(page, 'Back to flight', 'Tools', 'After flight', 'Simulate persistent train')
  await expect(button(page, 'Play train')).toBeVisible({ timeout: 20000 })
  await click(page, 'Back to flight', 'Back to observation')
  await expect(button(page, 'Play')).toBeVisible()
})

test('Perseid demo round trip', async ({ page }) => {
  await open(page, 390, 844, true)
  const elapsed = page.getByLabel('Elapsed time')
  await click(page, 'Forward 10 seconds')
  await expect(elapsed).toHaveText('00:00:10')
  await click(page, 'Explore', 'Watch Perseids', 'Pause', 'Perseids activity')
  await waitForSurvey(page)
  await inspect(page, 'Perseid', '08:18:22.000 UTC', '08:18:22.207 UTC')
  await capture(page)
  await click(page, 'More', 'Leave example')
  await expect(elapsed).toHaveText('00:00:10')
  await expect(button(page, 'Play')).toBeVisible()
})

test('Terrain visibility', async ({ page }) => {
  await open(page, 1280, 800)
  await click(page, 'Explore', 'Compare landscapes')
  const instant = '08:03:48.871 UTC'
  const result = page.getByTestId('reference')
  await expect(clock(page)).toHaveAttribute('aria-valuetext', instant, { timeout: 20000 })
  await expect(result).toHaveText('Seen')
  await click(page, 'Mountain Valley')
  await expect(result).toHaveText('Obscured', { timeout: 20000 })
  await expect(page.getByTestId('phase')).toHaveText('Occluded')
  await expect(clock(page)).toHaveAttribute('aria-valuetext', instant)
  await capture(page, 'obscured')
  await click(page, 'Open Prairie')
  await expect(result).toHaveText('Seen', { timeout: 20000 })
  await expect(clock(page)).toHaveAttribute('aria-valuetext', instant)
})

test('Tablet editor continuity', async ({ page }) => {
  await open(page, 768, 1024)
  await click(page, 'Explore', 'Inspect a Geminid')
  await expect(clock(page)).toHaveAttribute('aria-valuetext', '08:01:27.711 UTC', {
    timeout: 20000,
  })
  await click(page, 'Edit experiment')
  const mass = page.getByRole('spinbutton', { name: 'Mass', exact: true })
  await mass.fill('-1')
  await page.setViewportSize({ width: 844, height: 390 })
  await expect(button(page, 'Collapse Experiment')).toBeVisible()
  await expect(mass).toBeFocused()
  await expect(mass).toHaveValue('-1')
  await expect(mass).toHaveAttribute('aria-invalid', 'true')
  await expect(button(page, 'Restore value')).toBeInViewport({ ratio: 1 })
  await capture(page)
  await page.keyboard.press('Escape')
  await expect(mass).toHaveValue('110.7338')
  await expect(mass).toBeFocused()
  await click(page, 'Close panel')
  await expect(clock(page)).toHaveAttribute('aria-valuetext', '08:01:27.711 UTC')
  const total = await clock(page).getAttribute('max')
  await click(page, 'Zoom graph', 'Zoom in', 'Done')
  await expect(clock(page)).not.toHaveAttribute('max', total!)
  const zoomed = await clock(page).getAttribute('max')
  await page.setViewportSize({ width: 768, height: 1024 })
  await expect(clock(page)).toHaveAttribute('max', zoomed!)
  await expect(clock(page)).toHaveAttribute('aria-valuetext', '08:01:27.711 UTC')
})
