import { expect, test, type Page } from '../tools/release/browser'

const button = (p: Page, name: string) => p.getByRole('button', { name, exact: true })
const appearance = (p: Page) => p.getByRole('combobox', { name: 'Sky appearance' })
const milkyWay = (p: Page) => p.getByRole('checkbox', { name: 'Milky Way', exact: true })

async function conditions(p: Page) {
  await p.getByRole('button', { name: /14 Dec 2026/ }).click()
  await button(p, 'Observing conditions').click()
}

// This crop crosses the winter Milky Way to the left of Polaris, clear of the HUD.
async function winterSky(p: Page) {
  await p.evaluate(
    () =>
      new Promise<void>((resolve) =>
        requestAnimationFrame(() => requestAnimationFrame(() => resolve())),
      ),
  )
  return p.screenshot({ clip: { x: 365, y: 160, width: 320, height: 440 } })
}

test.afterEach(async ({ page }) => {
  expect(await page.pageErrors()).toEqual([])
  await expect(page.locator('vite-error-overlay')).toHaveCount(0)
})

test('the Milky Way toggles on the paused sky without changing the scientific readings', async ({
  page: p,
}) => {
  await p.setViewportSize({ width: 1280, height: 800 })
  await p.goto('/')
  await button(p, 'Pause').click()
  await button(p, 'Rewind 10 seconds').click()
  await conditions(p)
  await expect(appearance(p)).toHaveAccessibleDescription(/Natural.*Detailed.*Milky Way/)
  await expect(appearance(p)).toHaveValue('natural')
  await expect(milkyWay(p)).toBeChecked()
  await expect(p.getByText('Loading Milky Way…')).toBeHidden()
  await expect(button(p, 'Retry Milky Way')).toBeHidden()
  const clock = p.getByLabel('Simulation UTC')
  const time = await clock.getAttribute('datetime')
  const readings = async () => {
    await expect(clock).toHaveAttribute('datetime', time!)
    await expect(button(p, 'Play')).toBeVisible()
    await expect(p.getByTestId('zenith-sky')).toHaveText('21.70')
    await expect(p.getByTestId('zenith-limit')).toHaveText('6.52')
  }
  await readings()
  const original = await winterSky(p)
  await milkyWay(p).press('Space')
  await expect(milkyWay(p)).not.toBeChecked()
  await expect(milkyWay(p)).toBeFocused()
  const without = await winterSky(p)
  expect(without.equals(original)).toBe(false)
  await readings()
  await appearance(p).selectOption('detailed')
  await expect(milkyWay(p)).not.toBeChecked()
  const detailed = await winterSky(p)
  expect(detailed.equals(without)).toBe(false)
  await milkyWay(p).check()
  expect((await winterSky(p)).equals(detailed)).toBe(false)
  await readings()
  await appearance(p).selectOption('natural')
  expect((await winterSky(p)).equals(original)).toBe(true)
})

test.describe('compact sky appearance', () => {
  test.use({ viewport: { width: 390, height: 844 }, hasTouch: true })
  test('Milky Way visibility survives reset, rotation and inspection until reload', async ({
    page: p,
  }) => {
    await p.goto('/')
    await button(p, 'Pause').tap()
    await conditions(p)
    await milkyWay(p).tap()
    await button(p, 'Reset conditions').tap()
    await expect(milkyWay(p)).not.toBeChecked()
    await p.setViewportSize({ width: 568, height: 320 })
    await milkyWay(p).scrollIntoViewIfNeeded()
    await expect(milkyWay(p)).toBeInViewport({ ratio: 1 })
    await expect(milkyWay(p)).not.toBeChecked()
    await button(p, 'Done').tap()
    await p.setViewportSize({ width: 390, height: 844 })
    await p.getByRole('button', { name: /14 Dec 2026/ }).tap()
    await button(p, 'Explore').tap()
    await button(p, 'Inspect a Geminid').tap()
    await button(p, 'Observing conditions').tap()
    await expect(milkyWay(p)).not.toBeChecked()
    await p.reload()
    await button(p, 'Pause').tap()
    await conditions(p)
    await expect(milkyWay(p)).toBeChecked()
  })
})
