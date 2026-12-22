import { showFlightGraph, showModels } from './tools'
import { expect, test, type Page } from '../tools/release/browser'

const button = (page: Page, name: string) => page.getByRole('button', { name, exact: true })
const values = (page: Page) => page.getByRole('region', { name: 'Chart readings', exact: true })
const lead = (page: Page) => values(page).locator('.interpretation')
async function guided(page: Page, example: string) {
  await page.goto('/')
  for (const name of ['Pause', 'Explore', example]) await button(page, name).click()
  await expect(page.getByRole('dialog')).toHaveCount(0, { timeout: 15000 })
  if (example.startsWith('Inspect')) await showModels(page)
  else if (example === 'Explore a fireball') await showFlightGraph(page)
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
    /Emitted optical power.*Thermal.*1,480 watts.*Empirical.*Ended.*Classical.*609 watts/,
  )
  const trigger = button(page, 'Chart readings')
  await trigger.press('Enter')
  await expect(values(page)).toContainText('08:01:27.711 UTC')
  await expect(values(page)).toContainText('1,480 W')
  await expect(values(page).locator('dt').first()).toHaveText('Thermal')
  await expect(lead(page)).toHaveText(
    'Thermal emits more optical power than Classical at this instant.',
  )
  await expect(time).not.toHaveAccessibleDescription(/emits more/)
  await expect(
    values(page).locator('[role="status"],[aria-live="polite"],[aria-live="assertive"]'),
  ).toHaveCount(0)
  const description = page.locator('#' + (await time.getAttribute('aria-describedby')))
  await expect(description).toHaveAttribute('aria-live', 'off')
  await time.hover({ position: { x: 4, y: 10 } })
  await expect(page.locator('.plot .preview')).toBeVisible()
  await expect(values(page)).toContainText('1,480 W')
  await expect(time).toHaveValue(initial)
  await time.press('ArrowRight')
  await expect(values(page)).toContainText('08:01:27.712 UTC')
  await expect(time).toBeFocused()
  await expect(time).not.toHaveAccessibleDescription(/emits more/)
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
  await expect(time).toHaveAccessibleDescription(
    /Solid inventory.*sodium.*milligrams.*magnesium.*milligrams.*iron.*milligrams/,
  )
  await button(page, 'Na curve').click()
  await expect(time).not.toHaveAccessibleDescription(/sodium/)
  await quantity.selectOption('surfaceReflected')
  await expect(time).toHaveAccessibleDescription(
    /Added reflected luminance.*microcandelas per square meter/,
  )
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
    /Star margin.*Observer A.*104756.*Effective.*negative 0\.052 magnitudes/,
  )
  await button(page, 'Chart readings').click()
  await expect(values(page)).toContainText('−0.052 mag')
  await expect(lead(page)).toContainText('below the modeled visibility threshold')
  await expect(time).not.toHaveAccessibleDescription(/below the modeled/)
  await page.keyboard.press('b')
  await expect(time).toHaveAccessibleDescription(/Observer B.*positive 0\.064 magnitudes/)
  await expect(values(page)).toContainText('+5.000 s')
  await expect(values(page)).toContainText('+0.064 mag')
  await expect(lead(page)).toContainText('above the modeled visibility threshold')
  await expect(values(page)).not.toContainText('Observer A')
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
    await expect(lead(page)).toHaveText('Persistent light dominates at the source.')
    await expect(time).toHaveAccessibleDescription(
      /Afterglow.*times ten to the power of negative 14.*Persistent.*0\.1999/,
    )
    await expect(time).not.toHaveAccessibleDescription(/dominates/)
    await expect(values(page)).toContainText('+1:00')
    await button(page, 'Close chart readings').tap()
    await button(page, 'Back to flight').tap()
    await showFlightGraph(page)
    await button(page, 'Chart readings').tap()
    await page.getByRole('button', { name: /Open breakup history/ }).tap()
    const events = page.getByRole('button', { name: /^Seek / })
    await expect(events.first()).toBeVisible()
    await events.last().tap()
    await button(page, 'Close panel').tap()
    await expect(page.getByRole('slider', { name: 'Flight time' })).toBeVisible()
  })
  test('the final comparison row is reachable on a short screen without moving the Flight cursor', async ({
    page,
  }) => {
    await guided(page, 'Inspect a Geminid')
    const time = page.getByRole('slider', { name: 'Flight time' })
    const cursor = await time.inputValue()
    await button(page, 'Compare').tap()
    await page.setViewportSize({ width: 568, height: 320 })
    const trigger = button(page, 'Chart readings')
    await trigger.press('Enter')
    const close = button(page, 'Close chart readings')
    await expect(close).toBeInViewport({ ratio: 1 })
    await close.press('PageDown')
    await close.press('End')
    await expect(values(page).locator('dd').last()).toBeInViewport({ ratio: 1 })
    await expect(close).toBeInViewport({ ratio: 1 })
    await page.keyboard.press('Escape')
    await expect(values(page)).toBeHidden()
    await expect(trigger).toBeFocused()
    await trigger.tap()
    await values(page).locator('dd').last().scrollIntoViewIfNeeded()
    await close.tap()
    await expect(values(page)).toBeHidden()
    await expect(time).toHaveValue(cursor)
  })
})
