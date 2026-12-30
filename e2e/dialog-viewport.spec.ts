import { openObservationSettings } from './setupRoutes'
import { expect, test, type Page } from '../tools/release/browser'
import { keyboard } from './keyboardViewport'
import { emulateScreen, landscape, open, phone, tap } from './safeArea'

test.use(phone)

const tablet = { width: 768, height: 1024, insets: { top: 24, bottom: 20, left: 0, right: 0 } }
const short = { ...landscape, width: 568, height: 320 }
const button = (page: Page, name: string) => page.getByRole('button', { name, exact: true })

// The emulated keyboard does not intercept pointer events. Check the dialog
// itself against both edges of the visible strip before tapping its controls.
async function pan(page: Page, height: number, offsetTop: number) {
  await keyboard(page, height, offsetTop)
  await expect
    .poll(() =>
      page
        .getByRole('dialog')
        .or(page.getByRole('search'))
        .evaluate((el) => {
          const { top, bottom } = el.getBoundingClientRect()
          const viewport = visualViewport!
          return top >= viewport.offsetTop && bottom <= viewport.offsetTop + viewport.height
        }),
    )
    .toBe(true)
}

test('tablet Camera and settings keep the draft, explanation and remedy together as the keyboard pans', async ({
  page,
}) => {
  await open(page)
  const screen = await emulateScreen(page)
  const safe = await screen(tablet)
  const field = page.getByRole('spinbutton', { name: 'Field of view' })
  await tap(page, 'Camera')
  await field.fill('1')
  await pan(page, 380, 230)
  await safe.controls('Close camera', field, 'Restore value')
  await expect(field).toBeFocused()
  await tap(page, 'Restore value')
  await expect(field).toHaveValue('72')
  await keyboard(page)
  await tap(page, 'Close camera')
  await openObservationSettings(page, 'tap')
  const latitude = page.getByLabel('Latitude (°)', { exact: true })
  await latitude.fill('95')
  for (const offsetTop of [230, 390]) {
    await pan(page, 380, offsetTop)
    await expect(latitude).toBeFocused()
    await expect(latitude).toHaveValue('95')
    await safe.controls(
      'Close observation settings',
      latitude,
      'Restore value',
      'Restart observation',
    )
    await safe.reading(page.getByText('Latitude must be between −90° and 90°.'))
  }
  await tap(page, 'Restore value')
  await expect(latitude).toHaveValue('41.8781')
  await keyboard(page)
  await tap(page, 'Close observation settings')
  await expect(button(page, 'Play')).toBeVisible()
})

test('the settings field stays in view when a cutout changes the scrollable area', async ({
  page,
}) => {
  await open(page)
  const screen = await emulateScreen(page)
  const safe = await screen(short)
  await openObservationSettings(page, 'tap')
  const latitude = page.getByLabel('Latitude (°)', { exact: true })
  await latitude.fill('95')
  await pan(page, 150, 80)
  await safe.controls(
    'Close observation settings',
    latitude,
    'Restore value',
    'Restart observation',
  )
  const narrow = await screen({ ...short, insets: { ...short.insets, left: 59, right: 59 } })
  await narrow.controls('Close observation settings', latitude, 'Restore value')
  await expect(latitude).toBeFocused()
  await expect(latitude).toHaveValue('95')
  await tap(page, 'Restore value')
  await expect(latitude).toHaveValue('41.8781')
  await keyboard(page)
  await tap(page, 'Close observation settings')
})

test('a short landscape keyboard leaves room to search and select a star by touch', async ({
  page,
}) => {
  await open(page)
  const screen = await emulateScreen(page)
  const safe = await screen(short)
  await page.getByRole('button', { name: /14 Dec 2026/ }).tap()
  await tap(page, 'Find objects and controls')
  const query = page.getByRole('searchbox', { name: 'Search sky' })
  await query.tap()
  await expect(query).toBeFocused()
  await pan(page, 150, 80)
  await page.keyboard.insertText('HIP 36850')
  await expect(page.getByRole('search')).toHaveAccessibleName('Find in sky')
  await safe.controls(query, 'Close Find in sky', 'Castor', 'Center Castor')
  await tap(page, 'Castor')
  await keyboard(page)
  await expect(page.getByRole('region', { name: 'Selected object' })).toContainText('HIP 36850')
})

test('short safe areas keep dialog exits accessible after scrolling to the final action', async ({
  page,
}) => {
  await open(page)
  const screen = await emulateScreen(page)
  const safe = await screen(short)
  const dialog = page.getByRole('dialog')
  await tap(page, 'More')
  await safe.reading(dialog)
  await safe.controls('Close more actions', 'Help')
  await tap(page, 'Help')
  await safe.reading(dialog)
  await safe.controls('Close help', 'Keyboard shortcuts')
  await tap(page, 'Close help', 'Explore')
  // Carbon's transparent native dialog covers the sky. Its two visible
  // surfaces must stay inside the cutouts independently.
  await safe.reading(dialog.getByRole('navigation', { name: 'Workspace destinations' }))
  await safe.reading(dialog.locator('.cw-panel'))
  await button(page, 'Inspect grain lag').scrollIntoViewIfNeeded()
  await safe.controls('Close Explore', 'Inspect grain lag')
  await tap(page, 'Inspect a Geminid')
  await expect(dialog).toHaveCount(0, { timeout: 15000 })
  await tap(page, 'Tools')
  await safe.reading(dialog)
  await button(page, 'After flight').scrollIntoViewIfNeeded()
  await safe.controls('Close tools', 'After flight')
  await tap(page, 'Close tools')
  await expect(button(page, 'Tools')).toBeFocused()
})
