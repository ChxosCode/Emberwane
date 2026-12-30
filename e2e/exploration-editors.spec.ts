import { allowFault, expect, test, type Page } from '../tools/release/browser'

const button = (p: Page, name: string) => p.getByRole('button', { name, exact: true })
const dialog = (p: Page) => p.getByRole('dialog')
async function checkViewport(page: Page, width: number, height: number) {
  await page.setViewportSize({ width, height })
  await expect
    .poll(() =>
      dialog(page).evaluate((el) => {
        const box = el.getBoundingClientRect()
        return (
          box.left >= 0 &&
          box.right <= innerWidth + 1 &&
          box.top >= 0 &&
          box.bottom <= innerHeight + 1 &&
          el.scrollWidth <= el.clientWidth + 1
        )
      }),
    )
    .toBe(true)
}

test('local and UTC travel distinguish a missing hour and both repeated hours after rotation', async ({
  page,
}) => {
  await page.goto('/')
  await button(page, 'Pause').click()
  await button(page, 'Change time').click()
  const date = page.getByLabel('Observation date', { exact: true })
  const time = page.getByLabel('Observation time', { exact: true })
  const strip = page.getByRole('slider', { name: 'Time of day' })
  await date.fill('2026-03-08')
  await time.fill('02:30:00')
  await expect(dialog(page)).toContainText('skipped')
  await expect(strip).toHaveAttribute('max', '82799')
  await expect(button(page, 'Keep time')).toBeDisabled()
  await checkViewport(page, 320, 568)
  await dialog(page)
    .getByRole('button', { name: /03:00:00/ })
    .click()
  await expect(time).toHaveValue(/^03:00/)
  await date.fill('2026-11-01')
  await time.fill('01:30:00')
  await expect(button(page, 'Keep time')).toBeDisabled()
  await expect(strip).toHaveAttribute('max', '89999')
  await checkViewport(page, 568, 320)
  await dialog(page)
    .getByRole('button', { name: /Second/ })
    .click()
  await button(page, 'UTC').click()
  await expect(time).toHaveValue(/^07:30/)
  await button(page, 'Local').click()
  await expect(dialog(page).getByRole('button', { name: /Second/ })).toHaveAttribute(
    'aria-pressed',
    'true',
  )
  await page.keyboard.press('Escape')
  await expect(dialog(page)).toHaveCount(0)
  await expect(button(page, 'Play')).toBeVisible()
})

test('the city list loads only on search, retries a failure, and validates numeric sites', async ({
  page,
}) => {
  let attempts = 0
  await page.route('**/*places.bin*', (route) => {
    if (route.request().resourceType() !== 'fetch' || ++attempts > 1) return route.continue()
    allowFault(page, route.request().url())
    return route.fulfill({ status: 503 })
  })
  await page.goto('/')
  await button(page, 'Pause').click()
  await button(page, 'Change location').click()
  expect(attempts).toBe(0)
  await page.getByLabel('Search places').fill('Springfield')
  await button(page, 'Retry').click()
  await dialog(page)
    .getByRole('button', { name: /Springfield.*Illinois/ })
    .first()
    .click()
  expect(attempts).toBe(2)
  await checkViewport(page, 320, 568)
  await page.getByText('Coordinates & elevation').click()
  const latitude = page.getByLabel('Latitude (°)')
  await latitude.fill('91')
  await expect(button(page, 'Keep location')).toBeDisabled()
  await checkViewport(page, 568, 320)
  await expect(latitude).toHaveValue('91')
  await expect(dialog(page)).toContainText('between -90 and 90')
  await latitude.fill('67')
  await page.getByRole('combobox', { name: 'Time zone' }).selectOption('UTC')
  await expect(button(page, 'Keep location')).toBeEnabled()
  await button(page, 'Cancel').click()
  await expect(dialog(page)).toHaveCount(0)
  await expect(button(page, 'Change location')).toContainText('Chicago')
})
