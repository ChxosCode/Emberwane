import { openSubject, openConditions } from './observationRoutes'
import { expect, test, type Page } from '../tools/release/browser'

const button = (p: Page, name: string) => p.getByRole('button', { name, exact: true })
const date = (p: Page) => p.getByRole('button', { name: /14 Dec 202[46]/ })
const field = (p: Page) => p.getByRole('slider', { name: 'Field of view', exact: true })
const planets = (p: Page) => p.getByRole('checkbox', { name: 'Planets', exact: true })

async function click(p: Page, ...names: string[]) {
  for (const name of names) await button(p, name).click()
}

test.afterEach(async ({ page }) => {
  expect(await page.pageErrors()).toEqual([])
  await expect(page.locator('vite-error-overlay')).toHaveCount(0)
})

test('planet bearings remain available with the display hidden and no change of UTC', async ({
  page: p,
}) => {
  await p.goto('/')
  await click(p, 'Pause', 'Rewind 10 seconds')
  await openSubject(p, 'Observation')
  await p.locator('summary').filter({ hasText: 'Astronomical details' }).press('Space')
  const readings = p.getByRole('region', { name: 'Planets above the horizon' })
  await expect(readings.getByRole('row')).toHaveCount(3)
  await expect(readings.getByRole('row', { name: /Mars/ })).toHaveText('Mars115.7°41.7°')
  await expect(readings.getByRole('row', { name: /Jupiter/ })).toHaveText('Jupiter124.2°49.1°')
  await click(p, 'Sky conditions')
  await expect(planets(p)).toBeChecked()
  await planets(p).press('Space')
  await click(p, 'Reset conditions')
  await expect(planets(p)).not.toBeChecked()
  await expect(p.getByLabel('Moonlight', { exact: true })).toBeChecked()
  await expect(button(p, 'Center Moon')).toBeDisabled()
  await click(p, 'Done')
  await expect(readings).toContainText('Planets are hidden')
  await expect(p.getByLabel('Simulation UTC')).toHaveAttribute(
    'datetime',
    '2026-12-14T08:01:20.000Z',
  )
  await p.reload()
  await click(p, 'Pause')
  await openConditions(p)
  await expect(planets(p)).toBeChecked()
})

test('sky, demo and inspection keep their own zoom limits and restore the zoomed sky', async ({
  page: p,
}) => {
  await p.goto('/')
  await click(p, 'Pause')
  const fov = field(p)
  await fov.press('Home')
  await expect(fov).toHaveValue('2')
  await button(p, 'Play').focus()
  await p.keyboard.press('-')
  await expect(fov).toHaveAttribute('aria-valuetext', '2.2 degrees')
  await p.keyboard.press('=')
  await expect(fov).toHaveValue('2')
  await p.mouse.move(640, 360)
  await p.mouse.wheel(0, -120)
  await expect(fov).toHaveValue('2')
  await click(p, 'Explore', 'Fictional demo')
  await expect(button(p, 'Leave example')).toBeVisible()
  await click(p, 'Pause')
  await expect(fov).toHaveAttribute('min', '30')
  await fov.press('Home')
  await expect(fov).toHaveValue('30')
  await click(p, 'Explore', 'Inspect a Geminid', 'Tools', 'Appearance')
  await p.locator('#inspect-fov').press('Home')
  await expect(p.getByTestId('inspection-fov')).toHaveText('1°')
  await click(p, 'Other exits', 'Leave example')
  await expect(fov).toHaveValue('2')
  await click(p, 'Reset view')
  await expect(fov).toHaveValue('72')
})

test.describe('compact lunar view', () => {
  test.use({ viewport: { width: 390, height: 844 }, hasTouch: true })
  test('centering the Moon reveals the sky and preserves details when reopening in landscape', async ({
    page: p,
  }) => {
    await p.goto('/')
    await click(p, 'Pause', 'Explore', 'Moonlit Geminids', 'Pause', 'Rewind 10 seconds')
    await date(p).tap()
    await button(p, 'Atmosphere').tap()
    await button(p, 'Sky conditions').tap()
    const details = p.locator('.moon-details:visible')
    await details.locator('summary').tap()
    await expect(details).toContainText('Waxing gibbous')
    await expect(details).toContainText('98.3% lit')
    await expect(details).toContainText('0.549°')
    await expect(details).toContainText('362,818 km')
    await button(p, 'Center Moon').tap()
    await expect(date(p)).toHaveAttribute('aria-expanded', 'false')
    await expect(button(p, 'Sky conditions')).toBeFocused()
    await expect(p.getByTestId('azimuth')).toHaveText('266°')
    await expect(p.getByTestId('altitude')).toHaveText('45°')
    await field(p).press('Home')
    await p.setViewportSize({ width: 568, height: 320 })
    await button(p, 'Sky conditions').tap()
    await expect(details.locator('dl')).toBeVisible()
    await expect(details).toContainText('Waxing gibbous')
    await button(p, 'Center Moon').tap()
    await expect(date(p)).toHaveAttribute('aria-expanded', 'false')
    await expect(field(p)).toHaveValue('2')
  })
})
