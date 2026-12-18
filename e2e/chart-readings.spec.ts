import { expect, test, type Page } from '../tools/release/browser'

const button = (page: Page, name: string) => page.getByRole('button', { name, exact: true })
const values = (page: Page) => page.getByRole('region', { name: 'Chart readings', exact: true })
async function guided(page: Page, example: string) {
  await page.goto('/')
  for (const name of ['Pause', 'Explore', example]) await button(page, name).click()
  await expect(page.getByRole('dialog')).toHaveCount(0, { timeout: 15000 })
  await expect(button(page, 'Chart readings')).toBeVisible()
}
test.afterEach(async ({ page }) => {
  expect(await page.pageErrors()).toEqual([])
  await expect(page.locator('vite-error-overlay')).toHaveCount(0)
})

test('Flight cursor values follow the playhead independently of hover, chart zoom and page zoom', async ({
  page,
}) => {
  await guided(page, 'Inspect a Geminid')
  const time = page.getByRole('slider', { name: 'Flight time' })
  await expect(time).toHaveAttribute('aria-valuetext', '08:01:27.711 UTC')
  const initial = await time.inputValue()
  const max = await time.getAttribute('max')
  const quantity = page.getByLabel('Graph quantity')
  await button(page, 'Compare').click()
  await expect(time).toHaveAccessibleDescription(
    /Emitted optical power.*Empirical.*Ended.*Classical.*609 W.*Thermal.*1,480 W/,
  )
  const trigger = button(page, 'Chart readings')
  await trigger.press('Enter')
  await expect(values(page)).toContainText('08:01:27.711 UTC')
  await expect(values(page)).toContainText('1,480 W')
  await time.hover({ position: { x: 4, y: 10 } })
  await expect(page.locator('.plot .preview')).toBeVisible()
  await expect(values(page)).toContainText('1,480 W')
  await expect(time).toHaveValue(initial)
  await time.press('ArrowRight')
  await expect(values(page)).toContainText('08:01:27.712 UTC')
  await page.keyboard.press('Escape')
  await expect(values(page)).toBeHidden()
  await expect(button(page, 'Play')).toBeVisible()
  await time.press('ArrowLeft')
  await expect(time).toHaveValue(initial)
  const allowed = await time.evaluate((el) =>
    ['ctrlKey', 'metaKey'].map((key) =>
      el.dispatchEvent(
        new WheelEvent('wheel', { [key]: true, bubbles: true, cancelable: true, deltaY: -150 }),
      ),
    ),
  )
  expect(allowed).toEqual([true, true])
  await expect(time).toHaveAttribute('max', max!)
  await quantity.selectOption('solid')
  await expect(time).toHaveAccessibleDescription(/Solid inventory.*Na.*mg.*Mg.*mg.*Fe.*mg/)
  await button(page, 'Na curve').click()
  await expect(time).not.toHaveAccessibleDescription(/Na/)
  await quantity.selectOption('surfaceReflected')
  await expect(time).toHaveAccessibleDescription(/Added reflected luminance.*µcd\/m²/)
  await expect(time).toHaveValue(initial)
})

test('Recovery cursor reading follows the selected observer and star', async ({ page }) => {
  await guided(page, 'Explore a fireball')
  await expect(page.getByLabel('Flight time')).toHaveAttribute('aria-valuetext', '08:01:28.297 UTC')
  await page.keyboard.press('o')
  const time = page.getByRole('slider', { name: 'Recovery time' })
  await page.getByLabel('Recovery graph').selectOption('margin')
  await button(page, '+5s').click()
  await expect(time).toHaveAccessibleDescription(
    /Star margin.*Observer A.*104756.*Effective.*−0.052 mag/,
  )
  await button(page, 'Chart readings').click()
  await expect(values(page)).toContainText('−0.052 mag')
  await page.keyboard.press('b')
  await expect(time).toHaveAccessibleDescription(/Observer B.*\+0.064 mag/)
  await expect(values(page)).toContainText('+5.000 s')
  await expect(values(page)).toContainText('+0.064 mag')
})

test.describe('Touch chart inspection', () => {
  test.use({ viewport: { width: 320, height: 568 }, hasTouch: true })
  test('the source-light legend and precise breakup history are available without hover', async ({
    page,
  }) => {
    await guided(page, 'Follow a persistent train')
    await expect(page.getByTestId('train-age')).toHaveText('+1:00')
    const time = page.getByRole('slider', { name: 'Time after flight' })
    await expect(time).toHaveAccessibleDescription(/Source light.*relative.*Afterglow.*Persistent/)
    await expect(page.locator('polyline[stroke-dasharray]')).toHaveCount(1)
    await button(page, 'Chart readings').tap()
    await expect(values(page)).toBeInViewport({ ratio: 1 })
    await expect(values(page)).toContainText('+1:00')
    await button(page, 'Close chart readings').tap()
    await button(page, 'Back to flight').tap()
    await button(page, 'Chart readings').tap()
    await page.getByRole('button', { name: /Open breakup history/ }).tap()
    const events = page.getByRole('button', { name: /^Seek / })
    await expect(events.first()).toBeVisible()
    await events.last().tap()
    await button(page, 'Close panel').tap()
    await expect(page.getByRole('slider', { name: 'Flight time' })).toBeVisible()
  })
})
