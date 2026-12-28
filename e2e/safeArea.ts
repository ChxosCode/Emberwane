import { expect, type Locator, type Page } from '../tools/release/browser'

export const phone = {
  viewport: { width: 844, height: 390 },
  hasTouch: true,
  isMobile: true,
  reducedMotion: 'reduce',
} as const
export const portrait = {
  width: 390,
  height: 844,
  insets: { left: 0, right: 0, top: 59, bottom: 34 },
}
export const landscape = {
  width: 844,
  height: 390,
  insets: { left: 47, right: 47, top: 0, bottom: 21 },
}
const button = (page: Page, name: string) => page.getByRole('button', { name, exact: true })

export async function tap(page: Page, ...actions: string[]) {
  for (const name of actions) await button(page, name).tap()
}

export async function open(page: Page, example?: string) {
  await page.goto('/')
  await tap(page, 'Pause')
  if (example) {
    await tap(page, 'Explore', example)
    await expect(page.getByRole('dialog')).toHaveCount(0, { timeout: 15000 })
  }
}

export async function emulateScreen(page: Page) {
  const session = await page.context().newCDPSession(page)
  return async (
    { width, height, insets }: typeof landscape,
    update: 'viewport-first' | 'insets-first' | 'insets-only' = 'viewport-first',
  ) => {
    if (update === 'viewport-first') await page.setViewportSize({ width, height })
    await session.send('Emulation.setSafeAreaInsetsOverride', { insets })
    if (update === 'insets-first') await page.setViewportSize({ width, height })
    if (update === 'insets-only') expect(page.viewportSize()).toEqual({ width, height })

    // A cutout won't affect elementFromPoint in emulation. Check both the
    // full bounds and the actual tap target, including after the edge changes.
    async function check(el: Locator, interactive: boolean) {
      await expect(el).toBeInViewport({ ratio: 1 })
      const message = `${el} at ${width} × ${height}, insets ${JSON.stringify(insets)}`
      const obstruction = () =>
        el.evaluate(
          (node, { insets, interactive }) => {
            const r = node.getBoundingClientRect()
            if (
              r.top < insets.top ||
              r.left < insets.left ||
              r.right > innerWidth - insets.right ||
              r.bottom > innerHeight - insets.bottom
            )
              return { outside: r.toJSON() }
            const hit = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2)
            if (interactive && !node.contains(hit))
              return { coveredBy: hit?.outerHTML.slice(0, 120) }
            return null
          },
          { insets, interactive },
        )
      await expect.poll(obstruction, { message }).toBeNull()
    }
    return {
      reading: (el: Locator) => check(el, false),
      async controls(...controls: (string | Locator)[]) {
        for (const el of controls) await check(typeof el === 'string' ? button(page, el) : el, true)
      },
    }
  }
}

export async function verifyFlightInsets(page: Page) {
  await open(page, 'Inspect a Perseid')
  const screen = await emulateScreen(page)
  const field = page.getByRole('group', { name: 'Whole flight visibility' })
  const time = page.getByLabel('Flight time', { exact: true })
  const steps = ['Back 10 milliseconds', 'Play', 'Forward 10 milliseconds']
  for (const layout of [
    landscape,
    { ...landscape, height: 320, insets: { ...landscape.insets, left: 0, right: 59 } },
    { ...landscape, insets: { ...landscape.insets, left: 59, right: 0 } },
  ]) {
    const safe = await screen(layout)
    await safe.controls('View example sky', 'More', 'Emission peak', 'Graph', ...steps)
    await safe.reading(field)
    await expect(field).toContainText('Reference field')
    await expect
      .poll(async () => {
        const r = (await field.boundingBox())!
        // The rail and transport sit side by side in Flight.
        return (await button(page, 'Back 10 milliseconds').boundingBox())!.x - r.x - r.width
      })
      .toBeGreaterThanOrEqual(0)
    await tap(page, 'More')
    await button(page, 'Frame flight').scrollIntoViewIfNeeded()
    await safe.controls('Frame flight')
    await page.keyboard.press('Escape')
    await tap(page, 'Graph')
    await safe.controls(time)
    await tap(page, 'Graph')
    await expect(time).toHaveAttribute('aria-valuetext', '08:18:22.000 UTC')
  }
  await tap(page, 'Edit experiment')
  // The time may wrap onto a second line alongside the narrower editor.
  for (const layout of [landscape, { ...landscape, width: 568, height: 320 }]) {
    const rail = await screen(layout)
    await rail.controls('Collapse Experiment', 'Close panel', ...steps)
    await rail.reading(page.locator('.edit-stamp'))
  }
  await tap(page, 'Close panel', 'Forward 10 milliseconds')
  await expect(time).toHaveAttribute('aria-valuetext', '08:18:22.010 UTC')
}
