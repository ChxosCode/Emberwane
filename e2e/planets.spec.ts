import { expect, test } from '../tools/release/browser'
import { waitForSurvey } from './tools'

test.use({ viewport: { width: 1280, height: 800 } })

test('the opening sky shows Mars and Jupiter at the predicted directions on an independent layer', async ({
  page,
}) => {
  const button = (name: string) => page.getByRole('button', { name, exact: true })
  await page.goto('/')
  await button('Pause').click()
  await button('Rewind 10 seconds').click()
  for (let i = 0; i < 9; i++) await page.keyboard.press('Shift+ArrowRight')
  await expect(page.getByTestId('azimuth')).toHaveText('124°')
  await page.getByRole('button', { name: /14 Dec 2026/ }).click()
  await button('Observing conditions').click()
  const planets = page.getByRole('checkbox', { name: 'Planets', exact: true })
  await expect(planets).toBeChecked()
  async function sky() {
    await page.evaluate(
      () =>
        new Promise<void>((done) =>
          requestAnimationFrame(() => requestAnimationFrame(() => done())),
        ),
    )
    // Independent Horizons predictions projected at 124°/45°, vertical FOV 72°.
    const crop = (x: number, y: number) =>
      page.screenshot({ clip: { x: x - 10, y: y - 10, width: 20, height: 20 } })
    return {
      mars: await crop(580, 429),
      jupiter: await crop(641, 361),
      control: await crop(715, 417),
    }
  }
  await waitForSurvey(page)
  const visible = await sky()
  await planets.uncheck()
  const hidden = await sky()
  expect(visible.mars.equals(hidden.mars)).toBe(false)
  expect(visible.jupiter.equals(hidden.jupiter)).toBe(false)
  expect(visible.control.equals(hidden.control)).toBe(true)
  await planets.check()
  expect(await sky()).toEqual(visible)
  await expect(page.getByLabel('Simulation UTC')).toHaveAttribute(
    'datetime',
    '2026-12-14T08:01:20.000Z',
  )
  await expect(page.getByTestId('zenith-limit')).toHaveText('6.52')
  await expect(page.locator('vite-error-overlay')).toHaveCount(0)
  expect(await page.pageErrors()).toEqual([])
})
