import { expect, test, type Page } from '../tools/release/browser'
import { scanAccessibility } from '../tools/release/accessibility'
import { cloudBrowser } from './fixtures/cloudWeather'
import { openSubject } from './observationRoutes'
import { openObservationSettings, setupTab } from './setupRoutes'
import { waitForSurvey } from './tools'
import { defaultAurora } from '../src/simulation/aurora/config'

cloudBrowser()
const button = (p: Page, name: string) => p.getByRole('button', { name, exact: true })
const select = (p: Page, name: string) => p.getByRole('combobox', { name, exact: true })
const slider = (p: Page, name: string) => p.getByRole('slider', { name, exact: true })
async function click(p: Page, ...items: string[]) {
  for (const item of items) await button(p, item).click()
}
async function capture(p: Page) {
  const result = await p.evaluate(() => window.scenarios.captureScenario())
  if (!result.ok) throw Error(result.message)
  return result.scenario
}
test.beforeEach(async ({ page }) => {
  await page.goto('/e2e/fixtures/scenario.html')
  await click(page, 'Pause', 'Rewind 10 seconds')
  await waitForSurvey(page)
})

for (const viewport of [
  { width: 1280, height: 720 },
  { width: 390, height: 844 },
]) {
  test.describe(viewport.width + 'px', () => {
    test.use({ viewport, hasTouch: viewport.width < 760 })
    test('Aurora keeps the physical placement and shows Creative beside the warning without scrolling', async ({
      page: p,
    }) => {
      const original = await capture(p)
      await openSubject(p, 'Atmosphere')
      await click(p, 'Aurora')
      const panel = p.getByRole('group', { name: 'Aurora controls' })
      await expect(panel).toContainText('Applies live')
      expect(await capture(p)).toEqual(original)
      await button(p, 'Aurora').press('Enter')
      const kp = slider(p, 'Simulated Kp')
      await expect(kp).toHaveValue('3')
      const place = button(p, 'Place here · Creative')
      await expect(place).toBeInViewport({ ratio: 1 })
      await expect(kp).toBeInViewport({ ratio: 1 })
      await expect(panel.getByText(/oval is out of sight/)).toBeInViewport({ ratio: 1 })
      expect((await capture(p)).aurora).toEqual({ ...defaultAurora(), enabled: true })
      await scanAccessibility(p, 'Out-of-sight aurora')
      if (viewport.width < 760) await place.tap()
      else await place.press('Enter')
      const creative = button(p, 'Creative')
      await expect(creative).toHaveAttribute('aria-pressed', 'true')
      await expect(creative).toBeFocused()
      await expect(place).toBeHidden()
      const current = (await capture(p)).aurora!
      expect(current.placement.kind).toBe('creative')
      expect({ ...current, placement: { kind: 'oval' } }).toEqual({
        ...defaultAurora(),
        enabled: true,
      })
      await slider(p, 'Brightness').press('End')
      await click(p, 'Back to Atmosphere', 'Aurora')
      await expect(slider(p, 'Brightness')).toHaveValue('2')
      await expect(creative).toHaveAttribute('aria-pressed', 'true')
    })
  })
}

test('Undo weather edit and Restore preset are independent across live layer visits', async ({
  page: p,
}) => {
  test.slow()
  await openSubject(p, 'Atmosphere')
  await click(p, 'Aurora', 'Aurora', 'Place here · Creative')
  await slider(p, 'Brightness').press('End')
  const changed = (await capture(p)).aurora!
  await click(p, 'Back to Atmosphere', 'Edit clouds')
  const editor = p.getByRole('region', { name: 'Cloud controls' })
  await expect(editor).toContainText('Applies live')
  await click(p, 'Clouds')
  await expect(select(p, 'Weather preset')).toHaveValue('scattered', { timeout: 30000 })
  const before = await capture(p)
  await click(p, 'Placements', 'Clear a gap', 'Place')
  await expect(p.getByRole('group', { name: 'Saved placements' })).toContainText('Clearing 1')
  await click(p, 'Back to Atmosphere', 'Edit clouds')
  await expect(editor).toContainText('Clearing 1')
  await click(p, 'Undo weather edit')
  await expect(p.getByRole('group', { name: 'Saved placements' })).toHaveCount(0)
  expect((await capture(p)).clouds).toEqual(before.clouds)
  expect((await capture(p)).aurora).toEqual(changed)
  await click(p, 'Back to Atmosphere', 'Aurora', 'Restore preset')
  await expect(slider(p, 'Brightness')).toHaveValue(String(defaultAurora().brightness))
  expect((await capture(p)).clouds).toEqual(before.clouds)
  expect((await capture(p)).aurora?.placement.kind).toBe('creative')
})

test('Conditions summarize brightness and clarity independently and staged changes wait for restart', async ({
  page: p,
}) => {
  await p.setViewportSize({ width: 390, height: 844 })
  await openSubject(p, 'Observation')
  const sky = button(p, 'Sky conditions')
  await expect(sky).toContainText('Dark rural · Typical')
  await expect(sky).not.toContainText('Open Prairie')
  await sky.click()
  const conditions = p.getByRole('group', { name: 'Sky conditions', exact: true })
  await expect(conditions).toContainText('Applies live')
  const brightness = select(p, 'Sky brightness preset')
  await expect(brightness).toBeInViewport({ ratio: 1 })
  await brightness.selectOption('19')
  await select(p, 'Atmospheric clarity').selectOption('0.45')
  await click(p, 'Reference observer')
  await expect(p.getByRole('checkbox', { name: 'Manual stellar limit' })).toBeFocused()
  await click(p, 'Appearance')
  await expect(select(p, 'Landscape')).toBeFocused()
  await click(p, 'Visibility')
  await expect(brightness).toBeFocused()
  await click(p, 'Done')
  await expect(sky).toContainText('Suburban · Hazy')
  await expect(button(p, 'Landscape')).toContainText('Open Prairie')
  await click(p, 'Close sky controls')
  const before = await capture(p)
  await openObservationSettings(p)
  await setupTab(p, 'Sky & display')
  await p.getByRole('dialog').getByText('Sky conditions', { exact: true }).click()
  await expect(p.getByRole('dialog')).toContainText('On restart')
  await brightness.selectOption('17')
  await click(p, 'Cancel observation settings')
  expect(await capture(p)).toEqual(before)
})

test('Find focuses the selected setting and keeps each disabled layer off', async ({ page: p }) => {
  const before = await capture(p)
  await click(p, 'Find')
  const search = p.getByRole('searchbox', { name: 'Search sky' })
  const choose = async (name: string) => {
    await search.fill(name)
    await p.getByRole('search').getByRole('button', { name, exact: true }).press('Enter')
  }
  for (const [name, field] of [
    ['Landscape', select(p, 'Landscape')],
    ['Sky brightness', select(p, 'Sky brightness preset')],
    ['Atmospheric clarity', select(p, 'Atmospheric clarity')],
    ['Reference observer', p.getByRole('checkbox', { name: 'Manual stellar limit' })],
    ['Observer seed', p.getByRole('spinbutton', { name: 'Observer seed' })],
    ['Aurora seed', button(p, 'Aurora')],
    ['Cloud seed', button(p, 'Clouds')],
  ] as const) {
    await choose(name)
    await expect(field).toBeFocused()
    await expect(field).toBeInViewport({ ratio: 1 })
    await click(p, 'Back to results')
    await expect(search).toHaveValue(name)
  }
  expect(await capture(p)).toEqual(before)
  await choose('Aurora seed')
  await click(p, 'Aurora', 'Back to results')
  await choose('Aurora seed')
  await expect(p.getByRole('spinbutton', { name: 'Aurora seed' })).toBeFocused()
  await click(p, 'Back to results')
  await choose('Cloud seed')
  await click(p, 'Clouds')
  await expect(select(p, 'Weather preset')).toHaveValue('scattered', { timeout: 30000 })
  await click(p, 'Back to results')
  const configured = await capture(p)
  await choose('Cloud seed')
  const weather = p.getByRole('textbox', { name: 'Weather seed' })
  await expect(weather).toBeFocused()
  await expect(weather).toBeInViewport({ ratio: 1 })
  expect(await capture(p)).toEqual(configured)
})
