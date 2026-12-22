import { openSubject } from './observationRoutes'
import { allowFault, test, expect, type Page } from '../tools/release/browser'
import type { WorkingSnapshot } from '../src/persistence/workspace'

const button = (page: Page, name: string) => page.getByRole('button', { name, exact: true })
const fixture = '/e2e/fixtures/scenario.html'
async function capture(page: Page) {
  const result = await page.evaluate(() => window.scenarios.captureWorkspace())
  if (!result.ok) throw Error(result.message)
  return result.snapshot
}
const restore = (page: Page, source: WorkingSnapshot) =>
  page.evaluate((input) => window.scenarios.restoreWorkspace(input), source)

test.use({ viewport: { width: 1280, height: 800 }, reducedMotion: 'reduce' })
test.beforeEach(async ({ page }) => {
  await page.addInitScript(() => {
    IDBFactory.prototype.open = new Proxy(IDBFactory.prototype.open, {
      apply(open, factory, args) {
        document.documentElement.dataset.databaseOpened = 'true'
        return Reflect.apply(open, factory, args)
      },
    })
  })
})
test.afterEach(async ({ page }) => {
  await expect(page.locator('html')).not.toHaveAttribute('data-database-opened', 'true')
  expect(await page.pageErrors()).toEqual([])
})

test('rebuilds the witnessed instant for I and Last meteor separately from featured peak', async ({
  page,
}) => {
  const time = new Date('2026-01-01T00:00:00Z')
  await page.clock.install({ time })
  await page.clock.pauseAt(new Date(time.getTime() + 1000))
  await page.goto(fixture)
  await expect(page.getByLabel('Simulation UTC')).toHaveAttribute(
    'datetime',
    '2026-12-14T08:01:20.000Z',
  )
  await page.clock.fastForward(7462)
  await page.clock.fastForward(375)
  await page.clock.fastForward(63)
  await page.clock.fastForward(1100)
  await button(page, 'Pause').click()
  const snapshot = await capture(page)
  const nav = snapshot.observation.navigation!
  expect(nav.sighting?.instant).toBe(Date.parse('2026-12-14T08:01:27.837Z'))
  expect(nav.recent?.id).not.toBe(nav.featured?.id)
  await page.clock.resume()
  await page.reload()
  await button(page, 'Pause').click()
  expect(await restore(page, snapshot)).toMatchObject({ ok: true })
  expect(await capture(page)).toEqual(snapshot)
  await page.keyboard.press('i')
  const clock = page.getByLabel('Flight time', { exact: true })
  await expect(clock).toHaveAttribute('aria-valuetext', '08:01:27.837 UTC')
  await expect(page.getByTestId('received-mag')).toHaveText('+6.93')
  for (const label of ['Back to observation', 'Geminids activity', 'Inspect last meteor'])
    await button(page, label).click()
  await expect(clock).toHaveAttribute('aria-valuetext', '08:01:27.837 UTC')
  await button(page, 'Back to observation').click()
  await button(page, 'Inspect featured Geminid').click()
  await expect(clock).toHaveAttribute('aria-valuetext', '08:01:27.462 UTC')
})

test('restores a framed sky, guides and original opening on a different screen', async ({
  page,
}) => {
  await page.goto(fixture)
  await button(page, 'Pause').click()
  await page.getByRole('button', { name: /14 Dec 2026/ }).click()
  for (const name of ['Stars & planets', 'Sky guides', 'Show shower guide', 'Frame shower guide'])
    await button(page, name).click()
  const saved = await capture(page)
  expect(saved.observation.navigation?.celestial).toBe('constellation:Gem')
  await page.setViewportSize({ width: 390, height: 844 })
  await page.reload()
  await button(page, 'Pause').click()
  expect(await restore(page, saved)).toMatchObject({ ok: true })
  await expect(page.getByRole('region', { name: 'Selected object' })).toContainText('Gemini')
  const again = await capture(page)
  expect(again.scenario).toEqual(saved.scenario)
  expect(again.observation.navigation).toMatchObject({
    celestial: 'constellation:Gem',
    framed: true,
    guides: { shower: true },
    previousView: saved.observation.navigation?.previousView,
  })
  expect(again.observation.view).toEqual(saved.observation.view)
})

test('a failed Flight import keeps the old observation and its playback position', async ({
  page,
}) => {
  await page.goto(fixture)
  await button(page, 'Explore').click()
  await button(page, 'Inspect a Geminid').click()
  await expect(page.getByLabel('Flight time', { exact: true })).toHaveAttribute(
    'aria-valuetext',
    '08:01:27.711 UTC',
    { timeout: 15000 },
  )
  await expect(page.getByRole('dialog')).toHaveCount(0, { timeout: 15000 })
  const saved = await capture(page)
  await page.route('**/FlightInspector.vue*', (route) => {
    allowFault(page, route.request().url())
    return route.abort()
  })
  await page.reload()
  await button(page, 'Pause').click()
  const before = await capture(page)
  expect(await restore(page, saved)).toMatchObject({ ok: false, reason: 'failed' })
  expect(await capture(page)).toEqual(before)
  await expect(button(page, 'Play')).toBeEnabled()
})

test('an inspection in the valley keeps its own mask above a prairie observation', async ({
  page,
}) => {
  await page.goto(fixture)
  for (const name of ['Pause', 'Explore', 'Compare landscapes']) await button(page, name).click()
  await expect(button(page, 'Open Prairie')).toHaveAttribute('aria-pressed', 'true', {
    timeout: 15000,
  })
  await button(page, 'Mountain Valley').click()
  await expect(page.getByTestId('reference')).toHaveText('Obscured')
  const input = await capture(page)
  expect(input.scenario.sky.landscapeId).toBe('open-prairie')
  expect(input.investigation?.flight.landscapeId).toBe('mountain-valley')
  await page.reload()
  await button(page, 'Pause').click()
  expect(await restore(page, input)).toMatchObject({ ok: true })
  await expect(page.getByTestId('reference')).toHaveText('Obscured')
  expect(await capture(page)).toEqual(input)
  await button(page, 'Back to observation').click()
  await expect(page.getByLabel('Simulation UTC')).toBeVisible()
  await page.getByRole('button', { name: /14 Dec 2026/ }).click()
  await openSubject(page, 'Atmosphere')
  await expect(button(page, 'Sky conditions')).toContainText('Open Prairie')
})
