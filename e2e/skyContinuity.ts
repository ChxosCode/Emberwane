import { expect, type Page } from '../tools/release/browser'
import { waitForSurvey } from './tools'

const portrait = { width: 390, height: 844 }
const landscape = { width: 844, height: 390 }
const button = (page: Page, name: string) => page.getByRole('button', { name, exact: true })
const sky = (page: Page) => page.getByLabel('Night sky', { exact: true })

async function open(page: Page, example: string) {
  await page.goto('/')
  for (const name of ['Pause', 'Explore', example]) await button(page, name).tap()
  await expect(page.getByRole('dialog')).toHaveCount(0, { timeout: 15000 })
  await waitForSurvey(page)
}

async function settle(page: Page) {
  await page.evaluate(
    () =>
      new Promise<void>((done) => requestAnimationFrame(() => requestAnimationFrame(() => done()))),
  )
}

// Use the actual, unobstructed sky at this size as the reference for a
// later rotation. No checked-in pixels or assumptions about screen density.
async function headReference(page: Page) {
  await settle(page)
  const ring = page.locator('.head-ring')
  await expect(ring).toBeInViewport({ ratio: 1 })
  const box = (await ring.boundingBox())!
  const clip = {
    x: Math.round(box.x + box.width / 2) - 32,
    y: Math.round(box.y + box.height / 2) - 32,
    width: 64,
    height: 64,
  }
  await page.keyboard.press('h')
  await expect(sky(page)).toBeFocused()
  const pixels = () => page.screenshot({ clip, scale: 'css' })
  const reference = await pixels()
  // Reject a blank or displaced reference. The Perseid at its empirical
  // peak has a white core, unlike the nearby stars on this patch of sky.
  const lit = await page.evaluate(async (data) => {
    const bytes = Uint8Array.from(atob(data), (c) => c.charCodeAt(0))
    const bitmap = await createImageBitmap(new Blob([bytes], { type: 'image/png' }))
    const ctx = new OffscreenCanvas(bitmap.width, bitmap.height).getContext('2d')!
    ctx.drawImage(bitmap, 0, 0)
    bitmap.close()
    const rgba = ctx.getImageData(24, 24, 16, 16).data
    let count = 0
    for (let i = 0; i < rgba.length; i += 4) {
      if (rgba[i]! + rgba[i + 1]! + rgba[i + 2]! > 700) count++
    }
    return count
  }, reference.toString('base64'))
  expect(lit, 'The reference clip must contain the bright Perseid head').toBeGreaterThan(0)
  return async () => {
    await expect(sky(page)).toBeFocused()
    await expect
      .poll(async () => (await pixels()).equals(reference), {
        message: `The hidden Perseid should match its destination framing at (${clip.x + 32}, ${clip.y + 32})`,
      })
      .toBe(true)
  }
}

export async function verifyHiddenPerseid(page: Page) {
  await page.setViewportSize(portrait)
  await open(page, 'Inspect a Perseid')
  const time = page.getByLabel('Flight time', { exact: true })
  const follow = button(page, 'Follow')
  await expect(time).toHaveAttribute('aria-valuetext', '08:18:22.000 UTC')
  await button(page, 'More').tap()
  await follow.tap()
  await page.keyboard.press('Escape')
  const upright = await headReference(page)
  await page.keyboard.press('Escape')
  await page.setViewportSize(landscape)
  const wide = await headReference(page)

  // Stay hidden throughout, including the return trip. Showing controls
  // before reading pixels would allow the deck to repair a stale projection.
  await page.setViewportSize(portrait)
  await upright()
  await page.setViewportSize(landscape)
  await wide()
  await page.setViewportSize(portrait)
  await page.keyboard.press('Escape')
  await button(page, 'More').tap()
  await expect(follow).toHaveAttribute('aria-pressed', 'true')
  await page.keyboard.press('Escape')
  await expect(time).toHaveAttribute('aria-valuetext', '08:18:22.000 UTC')
  await expect(button(page, 'Play')).toBeVisible()
  await page.keyboard.press('s')
  await expect(page.getByRole('region', { name: 'Current view' })).toContainText(
    'PER.1.v1.837294.stream.2ydbn2.-38.-4.1',
  )
}

// Capture the actual camera readings separately from projected positions.
async function camera(page: Page) {
  await page.keyboard.press('s')
  const view = page.getByRole('region', { name: 'Current view' })
  await expect(view).toBeVisible()
  const readings = await view
    .locator('dt')
    .filter({ hasText: /^(Azimuth|Altitude|Field of view)$/ })
    .evaluateAll((fields) => fields.map((field) => field.nextElementSibling!.textContent))
  await page.keyboard.press('Escape')
  expect(readings).toHaveLength(3)
  return readings
}

export async function verifyHiddenTrain(page: Page) {
  await page.setViewportSize(landscape)
  await open(page, 'Follow a persistent train')
  const time = page.getByLabel('Time after flight', { exact: true })
  await expect(time).toHaveAttribute('aria-valuetext', '60 seconds after flight end')
  const initial = await camera(page)
  await page.keyboard.press('h')
  await page.keyboard.press('ArrowRight')
  await page.keyboard.press('=')
  const aimed = await camera(page)
  expect(aimed[0]).not.toBe(initial[0])
  expect(aimed[2]).not.toBe(initial[2])
  await page.setViewportSize(portrait)
  await settle(page)
  await expect(sky(page)).toBeFocused()
  const pixels = () =>
    page.screenshot({ clip: { x: 80, y: 205, width: 230, height: 200 }, scale: 'css' })
  const rotated = await pixels()
  await page.keyboard.press('Escape')
  await expect(button(page, 'Play train')).toBeVisible()
  await expect(time).toHaveAttribute('aria-valuetext', '60 seconds after flight end')
  expect(await camera(page)).toEqual(aimed)
  await page.keyboard.press('h')
  await expect(sky(page)).toBeFocused()
  expect((await pixels()).equals(rotated), 'Revealing Train must not change the rotated sky').toBe(
    true,
  )
}
