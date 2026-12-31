import { expect, test, type Page } from '../tools/release/browser'
import { createScenario } from '../src/scenarios'
import { guideScenario } from './fixtures/guideScenario'
import { waitForSurvey } from './tools'

// Spica is 0.84° from the Moon in this Chicago sky. The real disk has
// a 0.26° radius, Enhanced draws 1.01°, and the selection guard leaves
// about 0.33°. Neither the observer nor the clock moves during the test.
function opening() {
  const base = guideScenario()
  const result = createScenario({
    sky: { ...base.sky, atmosphere: 2, epochUtcMs: Date.UTC(2024, 3, 23, 2, 40) },
    presentation: {
      ...base.presentation,
      entries: false,
      flights: false,
      paths: false,
      grassMotion: false,
      twinkling: false,
    },
    opening: {
      time: { kind: 'relative', offsetMs: 0 },
      view: { azimuth: 137.186895, altitude: 27.043484, fov: 72 },
      rate: 1,
      autoplay: false,
    },
  })
  if (!result.ok) throw Error(JSON.stringify(result.issues))
  return result.scenario
}

const button = (page: Page, name: string) => page.getByRole('button', { name, exact: true })

test.use({
  viewport: { width: 1280, height: 800 },
  screen: { width: 1280, height: 800 },
  reducedMotion: 'no-preference',
})
test('Find reveals Spica beyond the physical limb and restores the enlarged Moon on dismissal', async ({
  page,
}) => {
  test.slow()
  await page.addInitScript(() => localStorage.setItem('emberwane.diskScale', 'enhanced'))
  await page.goto('/e2e/fixtures/scenario.html')
  await button(page, 'Pause').click()
  await waitForSurvey(page)
  const outcome = await page.evaluate((s) => window.scenarios.activateScenario(s), opening())
  expect(outcome.ok).toBe(true)
  const capture = () => page.evaluate(() => window.scenarios.captureScenario())
  const before = await capture()
  expect(before.ok).toBe(true)
  const search = page.getByRole('searchbox', { name: 'Search sky' })
  const spica = button(page, 'Spica')
  const guard = async () => {
    await button(page, 'Find').click()
    await search.fill('Spica')
    await expect(spica).toHaveAccessibleDescription(/Covered by enlarged Moon/)
  }
  await guard()
  // Limit the reference to the disk itself so the Find results, pointer,
  // and selection card cannot affect the comparison.
  const disk = () => page.screenshot({ clip: { x: 628, y: 388, width: 24, height: 24 } })
  const original = await disk()
  await spica.click()
  const card = page.getByRole('region', { name: 'Selected object' })
  await expect(card).toContainText('Spica')
  await expect(button(page, 'Center Spica in the sky')).toBeVisible()
  await expect(card).not.toContainText('Covered by enlarged Moon')
  expect((await disk()).equals(original)).toBe(false)
  await button(page, 'Close identification').click()
  await expect(card).toBeHidden()
  await guard()
  await expect.poll(async () => (await disk()).equals(original)).toBe(true)
  await search.press('Escape')
  await expect(button(page, 'Play')).toBeVisible()
  expect(await capture()).toEqual(before)
  expect(await page.pageErrors()).toEqual([])
})
