import { expect, test, type Page } from '../tools/release/browser'
import { waitForSurvey } from './tools'

const button = (page: Page, name: string) => page.getByRole('button', { name, exact: true })
const choice = (page: Page, name: string) =>
  page.getByRole('group', { name: 'Sun and Moon scale' }).getByRole('button', { name })

test('Find focuses the active scale without editing the paused observation or creating a saved setting', async ({
  page,
}) => {
  await page.goto('/e2e/fixtures/scenario.html')
  await button(page, 'Pause').click()
  await waitForSurvey(page)
  const capture = () => page.evaluate(() => window.scenarios.captureScenario())
  const before = await capture()
  expect(before.ok).toBe(true)
  await button(page, 'Find').click()
  const search = page.getByRole('searchbox', { name: 'Search sky' })
  await search.fill('moon size')
  await search.press('Enter')
  const original = choice(page, 'Astronomical')
  const enhanced = choice(page, 'Enhanced')
  await expect(enhanced).toBeFocused()
  await expect(enhanced).toHaveAttribute('aria-pressed', 'true')
  await expect(enhanced).toHaveAccessibleDescription(/wide views/)
  await page.keyboard.press('Shift+Tab')
  await expect(original).toBeFocused()
  await page.keyboard.press('Enter')
  await expect(original).toHaveAttribute('aria-pressed', 'true')
  expect(await capture()).toEqual(before)
  await button(page, 'Back to results').click()
  await expect(search).toHaveValue('moon size')
  const result = button(page, 'Sun and Moon scale')
  await expect(result).toBeFocused()
  await result.click()
  await expect(original).toBeFocused()
  await page.reload()
  await button(page, 'Sky').click()
  for (const label of ['View all', 'Stars & planets', 'Sky display'])
    await button(page, label).click()
  await expect(original).toHaveAttribute('aria-pressed', 'true')
})

test.describe('Sun and Moon scale on a phone', () => {
  test.use({ viewport: { width: 390, height: 844 }, hasTouch: true })

  test('keeps the control reachable across rotation and explains a blocked local write', async ({
    page,
  }) => {
    await page.addInitScript(() => {
      const write = Storage.prototype.setItem
      Storage.prototype.setItem = function (key: string, value: string) {
        if (key === 'emberwane.diskScale') throw new DOMException('Blocked', 'SecurityError')
        write.call(this, key, value)
      }
    })
    await page.goto('/')
    for (const label of ['Pause', 'Sky', 'View all', 'Stars & planets', 'Sky display'])
      await button(page, label).tap()
    const enhanced = choice(page, 'Enhanced')
    const original = choice(page, 'Astronomical')
    await expect(enhanced).toHaveAttribute('aria-pressed', 'true')
    await original.tap()
    await expect(original).toHaveAttribute('aria-pressed', 'true')
    await expect(
      page.getByText('Storage unavailable. This choice applies in this tab.'),
    ).toBeVisible()
    await page.setViewportSize({ width: 844, height: 390 })
    await expect(original).toHaveAttribute('aria-pressed', 'true')
    await enhanced.tap()
    await expect(enhanced).toHaveAttribute('aria-pressed', 'true')
    await expect(enhanced).toBeInViewport()
  })
})
