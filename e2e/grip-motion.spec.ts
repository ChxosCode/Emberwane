import { expect, test, type Locator, type Page } from '../tools/release/browser'
import { openTool } from './tools'

const button = (p: Page, name: string) => p.getByRole('button', { name, exact: true })
const cue = 'data-grip-direction'

async function startDrag(p: Page, el: Locator) {
  await el.hover()
  const box = (await el.boundingBox())!
  await p.mouse.down()
  return (dx: number, dy: number) =>
    p.mouse.move(box.x + box.width / 2 + dx, box.y + box.height / 2 + dy)
}

test.describe('compact grips', () => {
  test.use({
    viewport: { width: 390, height: 844 },
    hasTouch: true,
    reducedMotion: 'no-preference',
  })
  test.beforeEach(async ({ page }) => {
    await page.goto('/')
    for (const name of ['Pause', 'Explore', 'Inspect a Geminid']) await button(page, name).tap()
    await expect(page.getByLabel('Flight time', { exact: true })).toHaveAttribute(
      'aria-valuetext',
      '08:01:27.711 UTC',
    )
  })

  test('Watch and Experiment preview the same threshold, ignore short drags and commit once', async ({
    page: p,
  }) => {
    for (const editor of [false, true]) {
      if (editor) await openTool(p, 'Edit experiment')
      const grip = p.locator(
        '.flight-tools .handle-grip:visible, [data-testid=summary-reopen]:visible',
      )
      const idle = await grip.evaluate((el) => getComputedStyle(el).backgroundColor)
      let move = await startDrag(p, grip)
      await move(0, 18)
      await p.mouse.up()
      await expect(grip).toHaveAttribute('aria-expanded', 'true')

      move = await startDrag(p, grip)
      await move(0, 28)
      await expect(grip).toHaveAttribute(cue, 'down')
      await expect(grip).not.toHaveCSS('background-color', idle)
      await expect(grip).toHaveAttribute('aria-expanded', 'true')
      await move(0, 1)
      await p.mouse.up()
      await expect(grip).not.toHaveAttribute(cue)
      await expect(grip).toHaveAttribute('aria-expanded', 'true')

      move = await startDrag(p, grip)
      await move(0, 35)
      await p.mouse.up()
      await expect(grip).toHaveAttribute('aria-expanded', 'false')
      await grip.press('Space')
      await expect(grip).toHaveAttribute('aria-expanded', 'true')
      await grip.tap()
      await expect(grip).toHaveAttribute('aria-expanded', 'false')
      await grip.press('Enter')
      await expect(grip).toHaveAttribute('aria-expanded', 'true')

      move = await startDrag(p, grip)
      await move(0, 35)
      await expect(grip).toHaveAttribute(cue, 'down')
      await p.evaluate(() => window.dispatchEvent(new Event('blur')))
      await p.mouse.up()
      await expect(grip).not.toHaveAttribute(cue)
      await expect(grip).toHaveAttribute('aria-expanded', 'true')
    }
    await button(p, 'Close panel').tap()
    await expect(p.getByLabel('Flight time', { exact: true })).toHaveAttribute(
      'aria-valuetext',
      '08:01:27.711 UTC',
    )
  })
  test('hiding controls cancels a grip before the release can fold the workspace', async ({
    page,
  }) => {
    await openTool(page, 'Edit experiment')
    const grip = button(page, 'Collapse Experiment')
    const move = await startDrag(page, grip)
    await move(0, 35)
    await expect(grip).toHaveAttribute(cue, 'down')
    await page.keyboard.press('h')
    await expect(page.getByLabel('Night sky', { exact: true })).toBeFocused()
    await page.keyboard.press('Escape')
    await expect(grip).toBeFocused()
    await expect(grip).not.toHaveAttribute(cue)
    await page.mouse.up()
    await expect(grip).toHaveAttribute('aria-expanded', 'true')
  })

  test('capture loss, rotation and canceled touch drop pending snaps without losing the draft', async ({
    page: p,
  }) => {
    await openTool(p, 'Edit experiment')
    const mass = p.getByRole('spinbutton', { name: 'Mass', exact: true })
    const grip = button(p, 'Collapse Experiment')
    await mass.fill('0.009')
    const point = (await grip.boundingBox())!
    const touch = await p.context().newCDPSession(p)
    const contact = { id: 1, x: point.x + point.width / 2, y: point.y + point.height / 2 }
    await touch.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [contact] })
    await touch.send('Input.dispatchTouchEvent', {
      type: 'touchMove',
      touchPoints: [{ ...contact, y: contact.y - 40 }],
    })
    await expect(grip).toHaveAttribute(cue, 'up')
    await touch.send('Input.dispatchTouchEvent', { type: 'touchCancel', touchPoints: [] })
    await expect(grip).not.toHaveAttribute(cue)
    await expect(button(p, 'Expand editor')).toBeVisible()

    let move = await startDrag(p, grip)
    await move(0, 36)
    await expect(grip).toHaveAttribute(cue, 'down')
    await p.setViewportSize({ width: 844, height: 390 })
    await expect(grip).not.toHaveAttribute(cue)
    await p.mouse.up()
    await expect(mass).toHaveValue('0.009')

    move = await startDrag(p, grip)
    await grip.evaluate((el) =>
      el.addEventListener(
        'pointermove',
        (event) => {
          if (event instanceof PointerEvent && el.hasPointerCapture(event.pointerId))
            el.releasePointerCapture(event.pointerId)
        },
        { once: true },
      ),
    )
    await move(-40, 0)
    await move(-50, 0)
    await p.mouse.up()
    await expect(grip).not.toHaveAttribute(cue)
    await expect(mass).toBeVisible()
    move = await startDrag(p, grip)
    await move(-40, 0)
    await expect(grip).toHaveAttribute(cue, 'left')
    await p.mouse.up()
    await button(p, 'Reopen Experiment').tap()
    await expect(mass).toHaveValue('0.009')
  })
})

test('control feedback follows reduced motion and releases focus immediately', async ({
  page: p,
}) => {
  await p.emulateMedia({ reducedMotion: 'no-preference' })
  await p.goto('/')
  await button(p, 'Pause').click()
  const disclosure = p.locator('button[aria-label^="Sky map"] svg.carat')
  await expect(disclosure).toHaveCSS('transition-duration', '0.14s')
  const fov = p.getByLabel('Field of view', { exact: true })
  await fov.hover()
  await expect(fov).toHaveCSS('--thumb-ring', '3px')
  await p.mouse.down()
  await expect(fov).toHaveCSS('--thumb-ring', '5px')
  await p.mouse.up()
  await button(p, 'Help').click()
  const help = p.getByRole('dialog', { name: 'Help' })
  // The shared shelf keeps a stationary dialog and animates its visible frame.
  const frame = help.locator('.utility-frame')
  await expect(help).toHaveCSS('animation-name', 'none')
  await expect(frame).toHaveCSS('animation-name', 'ui-enter')
  await expect(frame).toHaveCSS('animation-duration', '0.2s')
  const summary = help.locator('summary').first()
  await expect(summary).toHaveCSS('transition-duration', '0.14s')
  await p.emulateMedia({ reducedMotion: 'reduce' })
  await expect(help).toHaveCSS('animation-name', 'none')
  await expect(frame).toHaveCSS('animation-duration', '0s')
  await expect(summary).toHaveCSS('transition-duration', '0s')
  await expect(disclosure).toHaveCSS('transition-duration', '0s')
  await p.keyboard.press('Escape')
  await expect(help).toBeHidden()
  await expect(button(p, 'Help')).toBeFocused()
})
