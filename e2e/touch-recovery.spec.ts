import { openObservationSettings } from './setupRoutes'
import { expect, test, type Locator, type Page } from '../tools/release/browser'

const button = (p: Page, name: string) => p.getByRole('button', { name, exact: true })

test.use({
  viewport: { width: 390, height: 844 },
  hasTouch: true,
  isMobile: true,
  reducedMotion: 'reduce',
})
test.beforeEach(async ({ page }) => {
  await page.goto('/')
  await button(page, 'Pause').tap()
})

// Emulate a software keyboard covering the lower part of the layout viewport.
async function keyboard(p: Page, height?: number) {
  await p.evaluate((height) => {
    const viewport = visualViewport!
    if (height) Object.defineProperty(viewport, 'height', { value: height, configurable: true })
    else Reflect.deleteProperty(viewport, 'height')
    viewport.dispatchEvent(new Event('resize'))
  }, height)
  await expect(p.locator('html')).toHaveCSS(
    '--keyboard-inset',
    (height ? p.viewportSize()!.height - height : 0) + 'px',
  )
}

// Check both edges against sticky controls as well as the keyboard.
function exposed(control: Locator) {
  return control.evaluate((el) => {
    const box = el.getBoundingClientRect()
    return (
      box.bottom <= visualViewport!.height &&
      [box.top + 2, box.bottom - 2].every((y) =>
        el.contains(document.elementFromPoint(box.left + box.width / 2, y)),
      )
    )
  })
}

// Swipe to the correction, then tap its actual position. Locator.tap would
// scroll the button a second time, masking a jump between press and release.
async function restore(p: Page, field: Locator, container: Locator, error: string) {
  await expect(field).toHaveAttribute('aria-invalid', 'true')
  const message = container.locator('.validation-error')
  await expect(message).toHaveText(error)
  await expect.poll(() => exposed(field)).toBe(true)
  const touch = await p.context().newCDPSession(p)
  const initialScroll = await container.evaluate((el) => el.scrollTop)
  const bounds = (await container.boundingBox())!
  const x = bounds.x + bounds.width / 4
  const y = bounds.y + bounds.height - 18
  // A slow drag with a stationary release avoids momentum scrolling.
  const start = Date.now() / 1000 - 1
  await touch.send('Input.dispatchTouchEvent', {
    type: 'touchStart',
    timestamp: start,
    touchPoints: [{ x, y }],
  })
  for (let step = 1; step <= 5; step++)
    await touch.send('Input.dispatchTouchEvent', {
      type: 'touchMove',
      timestamp: start + step / 10,
      touchPoints: [{ x, y: y - step * 11 }],
    })
  await touch.send('Input.dispatchTouchEvent', {
    type: 'touchEnd',
    timestamp: start + 0.85,
    touchPoints: [],
  })
  await touch.detach()
  await expect.poll(() => container.evaluate((el) => el.scrollTop)).toBeGreaterThan(initialScroll)
  await expect.poll(() => exposed(message)).toBe(true)
  const action = button(p, 'Restore value')
  await expect.poll(() => exposed(action)).toBe(true)
  const box = (await action.boundingBox())!
  await p.touchscreen.tap(box.x + box.width / 2, box.y + box.height / 2)
  await expect(field).toHaveAttribute('aria-invalid', 'false')
  await expect(field).toBeFocused()
  await expect.poll(() => exposed(field)).toBe(true)
  await expect(action).toHaveCount(0)
  await keyboard(p)
}

async function prepend(p: Page, field: Locator, height: number, prefix: string) {
  await field.tap({ position: { x: 5, y: 16 } })
  await expect(field).toBeFocused()
  await keyboard(p, height)
  // Insert text at the tapped caret without keyboard shortcuts or synthetic focus.
  await p.keyboard.insertText(prefix)
}

test('a single tap restores mass after scrolling the error above the keyboard', async ({
  page: p,
}) => {
  await button(p, 'Explore').tap()
  await button(p, 'Inspect a Geminid').tap()
  await expect(p.getByRole('dialog')).toHaveCount(0, { timeout: 15000 })
  const time = p.getByLabel('Flight time', { exact: true })
  await expect(time).toHaveAttribute('aria-valuetext', '08:01:27.711 UTC')
  await button(p, 'Edit experiment').tap()
  const mass = p.getByLabel('Mass', { exact: true })
  await prepend(p, mass, 390, '9999')
  await expect(button(p, 'Loop experiment')).toBeDisabled()
  await restore(
    p,
    mass,
    p.getByRole('region', { name: 'Experiment', exact: true }),
    'Enter 0.01–1,000,000 mg. Last applied 110.7338 mg.',
  )
  await expect(mass).toHaveValue('110.7338')
  await button(p, 'Close panel').tap()
  await expect(time).toHaveAttribute('aria-valuetext', '08:01:27.711 UTC')
})

test('camera restoration survives scrolling and returns to the same view', async ({ page: p }) => {
  await button(p, 'More').tap()
  await button(p, 'Camera').tap()
  const azimuth = p.getByRole('spinbutton', { name: 'Azimuth', exact: true })
  await prepend(p, azimuth, 202, '99')
  await restore(
    p,
    azimuth,
    p.getByRole('dialog').locator('.controls'),
    'Enter 0–360 °. Last applied 349 °.',
  )
  await expect(azimuth).toHaveValue('349')
  await button(p, 'Close camera').tap()
  await expect(p.getByTestId('azimuth')).toHaveText('349°')
})

test('short landscape settings expose the latitude remedy above the pinned action', async ({
  page: p,
}) => {
  await p.setViewportSize({ width: 568, height: 320 })
  await openObservationSettings(p, 'tap')
  const latitude = p.getByLabel('Latitude (°)', { exact: true })
  await prepend(p, latitude, 226, '99')
  await expect(latitude).toHaveAccessibleDescription(/Last committed 41\.8781 degrees/)
  await restore(p, latitude, p.locator('.settings-body'), 'Latitude must be between −90° and 90°.')
  await expect(latitude).toHaveValue('41.8781')
  await button(p, 'Restart observation').tap()
  await expect(p.getByRole('dialog')).toHaveCount(0)
  await expect(button(p, 'Play')).toBeVisible()
})
