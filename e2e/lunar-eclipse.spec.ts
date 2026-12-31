import { expect, test, type Page } from '../tools/release/browser'
import { cloudBrowser } from './fixtures/cloudWeather'
import { seekUtc } from './observationRoutes'
import { waitForSurvey } from './tools'
import { sceneAt, scenarioFor, siteFor } from '../tools/visual/lunar/scenes'

cloudBrowser()
const peak = Date.parse('2025-03-14T06:58:48Z')
const button = (p: Page, name: string) => p.getByRole('button', { name, exact: true })
const card = (p: Page) => p.getByRole('region', { name: 'Selected object' })
async function identify(p: Page, query = 'Moon') {
  await button(p, 'Find').click()
  await p.getByRole('searchbox', { name: 'Search sky' }).fill(query)
  await button(p, 'Moon').click()
  await expect(card(p)).toBeVisible()
}

test('ordinary time travel crosses both contacts, reopens the same sky and leaves the observer in control', async ({
  page: p,
}) => {
  test.slow()
  await p.goto('/')
  await button(p, 'Pause').click()
  await waitForSurvey(p)
  await seekUtc(p, '2025-03-14T06:25:59.000Z')
  await identify(p)
  await expect(card(p)).toContainText('Total lunar eclipse · Partiality')
  await expect(card(p)).not.toContainText('100%')
  await button(p, 'Center Moon').click()
  await button(p, 'Forward 10 seconds').click()
  await expect(card(p)).toContainText('Total lunar eclipse')
  await button(p, 'Details').click()
  await card(p).getByText('More measurements').click()
  await expect(card(p)).toContainText('01:26:04 CDT')
  await expect(card(p)).toContainText('02:31:32 CDT')
  await expect(card(p)).toContainText('65 min 28 s')
  await button(p, 'Rewind 10 seconds').click()
  await expect(card(p)).toContainText('Total lunar eclipse · Partiality')
  await button(p, 'Close identification').click()
  await seekUtc(p, new Date(peak).toISOString())
  await identify(p, 'eclipse')
  await expect(card(p)).toContainText('Total lunar eclipse')
  await button(p, 'Close identification').click()
  await p.keyboard.press('s')
  const reading = p.getByRole('region', { name: 'Current view', exact: true })
  await expect(reading).toContainText('Total lunar eclipse')
  await expect(reading).toContainText('100%')
  await expect(reading).not.toContainText('100% lit')
  await button(p, 'Close current view').click()
  await seekUtc(p, '2025-03-14T10:06:00.000Z')
  await identify(p)
  await expect(card(p)).not.toContainText('lunar eclipse')
  await expect(button(p, 'Play')).toBeVisible()
})

test('moving from totality to the uneclipsed sky never leaves stale disk, terrain or weather light', async ({
  page: p,
}) => {
  test.slow()
  await p.goto('/e2e/fixtures/scenario.html')
  await button(p, 'Pause').click()
  await waitForSurvey(p)
  const site = siteFor('Chicago')
  const frame = async (time: number, clouds: 'off' | 'scattered', fov = 72) => {
    const s = scenarioFor(
      sceneAt(
        site,
        time,
        { landscape: 'open-prairie', clouds, skyMag: 21.7, extinction: 0.2 },
        fov,
      ),
    )
    const opened = await p.evaluate((s) => window.scenarios.activateScenario(s), s)
    expect(opened.ok).toBe(true)
    await p.evaluate(
      () =>
        new Promise<void>((resolve) =>
          requestAnimationFrame(() => requestAnimationFrame(() => resolve())),
        ),
    )
    return p.screenshot()
  }
  await p.keyboard.press('h')
  await frame(peak, 'off')
  for (const cover of ['off', 'scattered'] as const) {
    const dark = await frame(peak, cover)
    const partial = await frame(peak - 70 * 60000, cover)
    const clear = await frame(peak - 4 * 3600000, cover)
    expect(dark.equals(partial)).toBe(false)
    expect(clear.equals(dark)).toBe(false)
    expect((await frame(peak, cover)).equals(dark)).toBe(true)
  }
})

test.describe('compact observation', () => {
  test.use({ viewport: { width: 390, height: 844 }, hasTouch: true })
  test('the magnified Moon keeps the eclipse stage visible with its readings folded', async ({
    page: p,
  }) => {
    await p.goto('/e2e/fixtures/scenario.html')
    await button(p, 'Pause').click()
    await waitForSurvey(p)
    const closeUp = scenarioFor(sceneAt(siteFor('Chicago'), peak, undefined, 2))
    expect((await p.evaluate((s) => window.scenarios.activateScenario(s), closeUp)).ok).toBe(true)
    await identify(p, 'eclipse')
    const heading = card(p).getByRole('button', { name: /Moon Total lunar eclipse/ })
    await expect(heading).toHaveAttribute('aria-expanded', 'false')
    await heading.tap()
    await expect(card(p).getByText('Totality left')).toBeVisible()
    await expect(card(p)).toContainText('01:26:04 CDT')
    await heading.tap()
    await expect(heading).toHaveAttribute('aria-expanded', 'false')
  })

  test('keeps global timing as moonlight and sunlight are independently switched and hides a set Moon', async ({
    page: p,
  }) => {
    test.slow()
    await p.goto('/e2e/fixtures/scenario.html')
    await button(p, 'Pause').click()
    await waitForSurvey(p)
    const at = Date.parse('2026-03-03T11:33:46Z')
    const visit = async (name: string) => {
      const result = await p.evaluate(
        (s) => window.scenarios.activateScenario(s),
        scenarioFor(sceneAt(siteFor(name), at)),
      )
      expect(result.ok).toBe(true)
    }
    await visit('Chicago')
    for (const step of ['Sky', 'Environment', 'Sky conditions']) await button(p, step).tap()
    const check = (name: string) => p.getByRole('checkbox', { name, exact: true })
    await check('Moonlight').uncheck()
    await expect(p.getByText('Moonlight disabled', { exact: true })).toBeVisible()
    await check('Moonlight').check()
    await check('Sunlight').uncheck()
    await button(p, 'Close sky controls').click()
    await identify(p)
    await expect(card(p)).toContainText('Total lunar eclipse')
    await p.setViewportSize({ width: 844, height: 390 })
    await expect(button(p, 'Close identification')).toBeInViewport()
    await button(p, 'Close identification').tap()
    await visit('New York')
    await identify(p)
    await expect(card(p)).toContainText(/1\.8° below horizon/i)
    await expect(button(p, 'Center Moon')).toBeDisabled()
    await expect(p.getByLabel('Simulation UTC', { exact: true })).toHaveAttribute(
      'datetime',
      new Date(at).toISOString(),
    )
  })
})
