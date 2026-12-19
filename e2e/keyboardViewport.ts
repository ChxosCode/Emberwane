import { expect, type Locator, type Page } from '../tools/release/browser'
import { open, tap } from './safeArea'

// Emulate the visible part of a panned layout. No synthetic focus or
// scrolling. Call without a height to return to the browser's real bounds.
export async function keyboard(page: Page, height?: number, offsetTop = 0) {
  await page.evaluate(
    ({ height, offsetTop }) => {
      const viewport = visualViewport!
      const previous = viewport.height
      for (const [key, value] of Object.entries({ height, offsetTop })) {
        if (height === undefined) Reflect.deleteProperty(viewport, key)
        else Object.defineProperty(viewport, key, { configurable: true, value })
      }
      viewport.dispatchEvent(new Event(viewport.height === previous ? 'scroll' : 'resize'))
    },
    { height, offsetTop },
  )
}

export const tablet = {
  viewport: { width: 768, height: 1024 },
  hasTouch: true,
  isMobile: true,
  reducedMotion: 'reduce',
} as const
export const button = (page: Page, name: string) => page.getByRole('button', { name, exact: true })

// Test both ends against sticky controls and the keyboard, without the
// implicit scrolling that locator.tap() or click() would perform.
export async function exposed(page: Page, ...controls: (string | Locator)[]) {
  for (const control of controls) {
    const el = typeof control === 'string' ? button(page, control) : control
    await expect
      .poll(
        () =>
          el.evaluate((node) => {
            const r = node.getBoundingClientRect()
            const v = visualViewport!
            return (
              r.height > 0 &&
              r.top >= v.offsetTop &&
              r.bottom <= v.offsetTop + v.height &&
              [r.top + 2, r.bottom - 2].every((y) =>
                node.contains(document.elementFromPoint(r.x + r.width / 2, y)),
              )
            )
          }),
        { message: String(el) + ' should clear the keyboard and sticky content' },
      )
      .toBe(true)
  }
}

export async function tapPosition(page: Page, name: string) {
  const r = (await button(page, name).boundingBox())!
  await page.touchscreen.tap(r.x + r.width / 2, r.y + r.height / 2)
}

export async function verifyTabletExperiment(page: Page) {
  await open(page, 'Inspect a Geminid')
  const time = page.getByLabel('Flight time', { exact: true })
  await expect(time).toHaveAttribute('aria-valuetext', '08:01:27.711 UTC')
  await tap(page, 'Tools', 'Edit experiment')
  const field = page.getByRole('spinbutton', { name: 'Efficiency', exact: true })
  await field.fill('-1')
  const cursor = page.locator('.edit-stamp')
  const header = 'View example sky'
  for (const top of [0, 210, 424]) {
    await keyboard(page, 600, top)
    await expect(page.locator('html')).toHaveCSS('--keyboard-top', top + 'px')
    await expect(field).toBeFocused()
    await expect(field).toHaveValue('-1')
    await expect(cursor).toContainText('+1.178 s')
    await exposed(
      page,
      field,
      page.locator('.validation-error'),
      'Restore value',
      header,
      'Back 10 milliseconds',
      'Play',
      'Forward 10 milliseconds',
      cursor,
    )
    // A pan with no resize must move the projected head with the free sky.
    await expect
      .poll(async () => {
        const ring = (await page.locator('.head-ring').boundingBox())!
        const panel = (await page.locator('.workspace .ui-drawer').boundingBox())!
        const deck = (await page.locator('.ui-deck').boundingBox())!
        return ring.x > panel.x + panel.width && ring.y > top + 50 && ring.y + ring.height < deck.y
      })
      .toBe(true)
  }
  await tapPosition(page, 'Restore value')
  await expect(field).toBeFocused()
  await expect(field).toHaveValue('0.7')
  await keyboard(page)
  await expect(time).toBeVisible()
  await expect(time).toHaveAttribute('aria-valuetext', '08:01:27.711 UTC')
  await exposed(page, field, 'Play')
  await tap(page, 'Close panel', 'Forward 10 milliseconds')
  await expect(time).toHaveAttribute('aria-valuetext', '08:01:27.721 UTC')
}
