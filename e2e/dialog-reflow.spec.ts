import { setupTab } from './setupRoutes'
import { expect, test, type Locator, type Page } from '../tools/release/browser'
import { applyTextSpacing } from './textSpacing'

const button = (page: Page, name: string) => page.getByRole('button', { name, exact: true })
const narrow = { width: 320, height: 256 }
const wide = { width: 640, height: 400 }

async function focused(control: Locator) {
  await expect(control).toBeFocused()
  await expect(control).toBeInViewport({ ratio: 0.99 })
  // Intersection alone cannot detect a sticky heading covering the control.
  await expect
    .poll(() =>
      control.evaluate((el) => {
        const r = el.getBoundingClientRect()
        return [r.top + 2, r.bottom - 2].every((y) =>
          el.contains(document.elementFromPoint(r.left + r.width / 2, y)),
        )
      }),
    )
    .toBe(true)
}

async function fitsDialog(page: Page, dialog = page.getByRole('dialog')) {
  await expect(dialog).toBeInViewport({ ratio: 0.99 })
  expect(
    await dialog.evaluate((el) =>
      [el, ...el.querySelectorAll('form, section, [role="region"], [role="group"]')]
        .filter((node) => node.scrollWidth > node.clientWidth + 1)
        .map((node) => node.getAttribute('aria-label') ?? node.tagName),
    ),
  ).toEqual([])
}

test.use({ reducedMotion: 'reduce', viewport: wide })
test.beforeEach(async ({ page }) => {
  await page.goto('/')
  await button(page, 'Pause').click()
  await applyTextSpacing(page)
})

test('a narrow settings form reveals invalid edits and the full preview without losing the draft', async ({
  page,
}) => {
  await button(page, 'Observation settings').click()
  const latitude = page.getByLabel('Latitude (°)', { exact: true })
  const submit = button(page, 'Restart observation')
  await latitude.fill('91')
  await page.setViewportSize(narrow)
  await focused(latitude)
  await submit.click()
  await focused(latitude)
  await expect(latitude).toHaveValue('91')
  await latitude.press('Tab')
  const restore = button(page, 'Restore value')
  await focused(restore)
  await restore.press('Enter')
  await focused(latitude)
  await expect(latitude).toHaveValue('41.8781')
  await setupTab(page, 'Meteors')
  await page.getByLabel('Show Geminid flights').uncheck()
  await button(page, 'Preview details').click()
  await page.keyboard.press('Tab')
  const details = page.getByRole('group', { name: 'Preview details' })
  await expect(details).toBeFocused()
  await expect(details).toContainText('of peak')
  await fitsDialog(page)
  await page.keyboard.press('Tab')
  await focused(button(page, 'Start'))
  await button(page, 'Cancel observation settings').press('Tab')
  await focused(submit)
  await page.setViewportSize(wide)
  await focused(submit)
  await expect(button(page, 'Enable flights')).toBeInViewport({ ratio: 1 })
  await fitsDialog(page)
  await page.keyboard.press('Escape')
  await focused(button(page, 'Keep editing'))
  await button(page, 'Discard edit').click()
  await focused(button(page, 'Observation settings'))
  await expect(button(page, 'Geminids activity')).toBeVisible()
})

test('Explore keeps the focused choice and both exits visible as zoom changes', async ({
  page,
}) => {
  const launch = button(page, 'Explore')
  await launch.click()
  await button(page, 'Watch Perseids').click()
  await button(page, 'Pause').click()
  await launch.click()
  const last = button(page, 'Inspect grain lag')
  await last.focus()
  for (const size of [narrow, wide]) {
    await page.setViewportSize(size)
    await focused(last)
    await expect(button(page, 'Leave example')).toBeInViewport({ ratio: 1 })
    await expect(button(page, 'Close Explore')).toBeInViewport({ ratio: 1 })
    await fitsDialog(page)
  }
  await page.keyboard.press('Escape')
  await focused(launch)
})

test('autofocusing Cancel keeps the beginning of a long warning readable', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 800 })
  await button(page, 'Explore').click()
  await button(page, 'Inspect a Geminid').click()
  await button(page, 'Edit experiment').click()
  const mass = page.getByRole('spinbutton', { name: 'Mass', exact: true })
  await mass.fill('316')
  await mass.press('Enter')
  await expect(button(page, 'Loop experiment')).toBeEnabled()
  await button(page, 'View example sky').click()
  await page.setViewportSize(narrow)
  await button(page, 'Explore').click()
  const choice = button(page, 'Inspect grain lag')
  await choice.click()
  const cancel = button(page, 'Cancel')
  await focused(cancel)
  const warning = page.getByRole('group', { name: /Switch to .*Inspect grain lag/ })
  await expect(warning.getByRole('heading')).toBeInViewport({ ratio: 1 })
  await cancel.press('Shift+Tab')
  await focused(warning)
  await warning.press('End')
  await expect.poll(() => warning.evaluate((el) => el.scrollTop)).toBeGreaterThan(0)
  await expect(cancel).toBeInViewport({ ratio: 1 })
  await expect(button(page, 'Discard edits and switch')).toBeInViewport({ ratio: 1 })
  await page.keyboard.press('Escape')
  await focused(choice)
})

test('More, Current view, Camera and sky search remain usable with wider text', async ({
  page,
}) => {
  await page.setViewportSize(narrow)
  const more = button(page, 'More')
  await more.click()
  await fitsDialog(page)
  await button(page, 'Current view').click()
  const refresh = button(page, 'Refresh')
  await page.keyboard.press('Tab')
  await focused(refresh)
  await refresh.press('Enter')
  await expect(page.getByRole('region', { name: 'Current view' })).toContainText('Updated')
  await fitsDialog(page, page.getByRole('region', { name: 'Current view' }))
  await page.keyboard.press('Escape')
  await focused(more)
  await more.click()
  await button(page, 'Camera').click()
  await button(page, 'Increase azimuth').click()
  await expect(page.getByRole('spinbutton', { name: 'Azimuth' })).toHaveValue('354')
  await fitsDialog(page)
  await page.keyboard.press('Escape')
  await focused(more)
  await page.keyboard.press('n')
  const search = page.getByRole('searchbox', { name: 'Search sky' })
  await search.fill('HIP 36850')
  await search.press('ArrowDown')
  await focused(button(page, 'Castor'))
  await fitsDialog(page, page.getByRole('search', { name: 'Find in sky' }))
  await page.keyboard.press('Enter')
  await expect(page.getByRole('region', { name: 'Selected object' })).toContainText('HIP 36850')
})
