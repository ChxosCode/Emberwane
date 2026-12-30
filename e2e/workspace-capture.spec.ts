import { openObservationSettings, setupTab, chooseShower } from './setupRoutes'
import { showFlightGraph } from './tools'
import { expect, test, type Page } from '../tools/release/browser'

const button = (page: Page, name: string) => page.getByRole('button', { name, exact: true })
const field = (page: Page, name: string) =>
  page.getByLabel(name, { exact: true }).filter({ visible: true })
async function click(page: Page, ...names: string[]) {
  for (const name of names) await button(page, name).click()
}
async function capture(page: Page) {
  const result = await page.evaluate(() => window.scenarios.captureWorkspace())
  if (!result.ok) throw Error(result.message)
  return result.snapshot
}
async function flight(page: Page) {
  await click(page, 'Explore', 'Inspect a Geminid')
  await expect(page.getByRole('dialog')).toHaveCount(0, { timeout: 15000 })
  const time = page.getByLabel('Flight time', { exact: true })
  await expect(time).toHaveAttribute('aria-valuetext', '08:01:27.711 UTC')
  return time
}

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
  await page.goto('/e2e/fixtures/scenario.html')
  await click(page, 'Pause', 'Rewind 10 seconds')
})
test.afterEach(async ({ page }) => {
  await expect(page.locator('html')).not.toHaveAttribute('data-database-opened', 'true')
  await expect(page.locator('vite-error-overlay')).toHaveCount(0)
  expect(await page.pageErrors()).toEqual([])
})

test('a framed sky and two staged shower choices survive capture of an invalid latitude', async ({
  page,
}) => {
  await page.getByRole('button', { name: /14 Dec 2026/ }).click()
  await click(page, 'Stars & planets', 'Sky guides', 'Show shower guide', 'Frame shower guide')
  await expect(page.getByRole('region', { name: 'Selected object' })).toContainText('Gemini')
  const base = await capture(page)
  expect(base.kind).toBe('observation')
  expect(base.observation.navigation).toMatchObject({
    framed: true,
    celestial: 'constellation:Gem',
    guides: { shower: true },
    previousView: { azimuth: 349 },
  })
  await openObservationSettings(page)
  const dialog = page.getByRole('dialog', { name: 'Observation settings' })
  await setupTab(page, 'Meteors')
  await dialog.getByLabel('Sky model').selectOption('thermal')
  await chooseShower(page, 'PER')
  await setupTab(page, 'Meteors')
  await dialog.getByText('Advanced shower settings', { exact: true }).click()
  await dialog.getByLabel('Min. mass', { exact: true }).selectOption('0.05')
  await setupTab(page, 'Start')
  const latitude = dialog.getByLabel('Latitude (°)', { exact: true })
  await latitude.fill('43')
  await latitude.press('Enter')
  await latitude.fill('-91')
  await latitude.press('Enter')
  await expect(latitude).toHaveAttribute('aria-invalid', 'true')
  const workspace = await capture(page)
  expect(workspace.scenario).toEqual(base.scenario)
  expect(workspace.observation.navigation).toEqual(base.observation.navigation)
  expect(workspace.observation.drafts).toEqual(
    expect.arrayContaining([
      { editor: 'setup', field: 'latitudeDeg', text: '-91' },
      { editor: 'setup', field: 'committed.latitudeDeg', text: '43' },
      { editor: 'setup', field: 'shower', text: expect.stringMatching(/^PER\./) },
      {
        editor: 'setup',
        field: expect.stringMatching(/^shower\.GEM\..*\.model$/),
        text: 'thermal',
      },
      {
        editor: 'setup',
        field: expect.stringMatching(/^shower\.PER\..*\.minimumMg$/),
        text: '0.05',
      },
    ]),
  )
  await expect(latitude).toBeFocused()
  await expect(latitude).toHaveValue('-91')
  await latitude.press('Escape')
  await expect(latitude).toHaveValue('43')
  await click(page, 'Cancel observation settings')
  expect((await capture(page)).observation.drafts).toEqual([])
})

test('a zoomed Flight and an unapplied physical draft remain untouched and out of the saved sky', async ({
  page,
}) => {
  const time = await flight(page)
  const original = await page.evaluate(() => window.scenarios.captureScenario())
  await showFlightGraph(page)
  await field(page, 'Graph quantity').selectOption('mass')
  const span = async () =>
    Number(await time.getAttribute('max')) - Number(await time.getAttribute('min'))
  const full = await span()
  await time.press('=')
  await expect.poll(span).toBeLessThan(full)
  const from = Number(await time.getAttribute('min'))
  const to = Number(await time.getAttribute('max'))
  const cursor = await time.inputValue()
  await click(page, 'Edit experiment')
  const efficiency = page.getByRole('spinbutton', { name: 'Efficiency', exact: true })
  await efficiency.fill('6')
  await efficiency.press('Enter')
  await expect(efficiency).toHaveAttribute('aria-invalid', 'true')
  const result = await capture(page)
  expect(result.kind).toBe('flight')
  const data = result.investigation!.flight
  expect(data).toMatchObject({
    metric: 'mass',
    panel: 'experiment',
    trial: null,
    graphRange: { fromMs: data.entry.utcMs + from, toMs: data.entry.utcMs + to },
  })
  expect(data.utcMs).toBe(data.entry.utcMs + Number(cursor))
  expect(result.investigation!.drafts).toContainEqual({
    editor: 'experiment',
    field: 'efficiencyPercent',
    text: '6',
  })
  expect(result.observation.drafts).toEqual([])
  expect({ ok: true, scenario: result.scenario }).toEqual(original)
  await expect(efficiency).toBeFocused()
  await expect(efficiency).toHaveValue('6')
  await efficiency.press('Escape')
  await expect(efficiency).toHaveValue('0.7')
  expect((await capture(page)).investigation!.drafts).toEqual([])
})

test('Train and Recovery retain distinct study clocks, a parked Flight and the original observation', async ({
  page,
}) => {
  test.slow()
  const time = await flight(page)
  await showFlightGraph(page)
  await field(page, 'Graph quantity').selectOption('velocity')
  await field(page, 'Playback speed').selectOption('0.05')
  const base = await capture(page)
  const flightAt = base.investigation!.flight.utcMs
  await click(page, 'Tools', 'After flight', 'Simulate persistent train')
  const age = field(page, 'Time after flight')
  await age.press('ArrowRight')
  await field(page, 'Train speed').selectOption('120')
  await expect(age).toHaveAttribute('aria-valuetext', '60.1 seconds after flight end')
  const wind = field(page, 'East wind at 95 km')
  await wind.fill('122')
  await wind.press('Enter')
  await expect(wind).toHaveAttribute('aria-invalid', 'true')
  const train = await capture(page)
  await expect(wind).toBeFocused()
  expect(train.investigation?.drafts).toContainEqual({
    editor: 'train',
    field: 'wind.95.eastMS',
    text: '122',
  })
  expect(train.kind).toBe('train')
  expect(train.observation).toEqual(base.observation)
  expect(train.investigation?.train).toMatchObject({ rate: 120, endOffsetMs: 60100 })
  expect(train.investigation?.flight).toMatchObject({
    metric: 'velocity',
    utcMs: flightAt,
    rate: 0.05,
  })
  await expect(age).toHaveAttribute('aria-valuetext', '60.1 seconds after flight end')
  await click(page, 'Back to flight')
  await expect(time).toHaveAttribute('aria-valuetext', '08:01:27.711 UTC')
  // Park the newly mounted Flight editor with its own quantity. Recovery
  // should read this position, independently of the earlier Train visit.
  await showFlightGraph(page)
  await field(page, 'Graph quantity').selectOption('mass')
  await click(page, 'Tools', 'After flight', 'Study recovery', 'Observer B', '+1s')
  await field(page, 'Recovery graph').selectOption('margin')
  await field(page, 'Recovery speed').selectOption('30')
  const recovery = await capture(page)
  expect(recovery.kind).toBe('recovery')
  expect(recovery.observation).toEqual(base.observation)
  expect(recovery.investigation?.flight).toMatchObject({
    metric: 'mass',
    utcMs: flightAt,
    rate: 0.05,
  })
  expect(recovery.investigation?.recovery).toMatchObject({
    slot: 'B',
    metric: 'margin',
    endOffsetMs: 1000,
    rate: 30,
  })
  expect(recovery.investigation?.train).toEqual(train.investigation?.train)
  expect(recovery.investigation?.drafts).toEqual(train.investigation?.drafts)
  await click(page, 'Target')
  const star = field(page, 'Catalog ID')
  await star.fill('1234567')
  const pending = await capture(page)
  await expect(star).toBeFocused()
  expect(pending.investigation?.recovery?.target).toEqual(recovery.investigation?.recovery?.target)
  expect(pending.investigation?.drafts).toContainEqual({
    editor: 'recovery',
    field: 'hip',
    text: '1234567',
  })
  await expect(button(page, 'Observer B')).toHaveAttribute('aria-pressed', 'true')
  await expect(button(page, 'Play recovery')).toBeVisible()
})

test('captures a camera draft on a compact sky without accepting it or displacing focus', async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 844 })
  await click(page, 'More', 'Camera')
  const field = page
    .getByRole('dialog', { name: 'Camera', exact: true })
    .getByRole('spinbutton', { name: 'Altitude' })
  await field.fill('99')
  await field.press('Enter')
  const result = await capture(page)
  expect(result.observation.drafts).toContainEqual({
    editor: 'camera',
    field: 'altitude',
    text: '99',
  })
  expect(result.observation.view.altitude).toBe(45)
  await expect(field).toBeFocused()
  await expect(field).toHaveValue('99')
  await field.press('Escape')
  expect((await capture(page)).observation.drafts).toEqual([])
})
