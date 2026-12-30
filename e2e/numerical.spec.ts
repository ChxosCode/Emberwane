import { openObservationSettings, setupTab } from './setupRoutes'
import { showModels, expectFlightModel } from './tools'
import { openActivity, openSubject, openConditions } from './observationRoutes'
import { expect, test, type Page } from '../tools/release/browser'

const button = (page: Page, name: string) => page.getByRole('button', { name, exact: true })
const model = (page: Page) => page.getByRole('combobox', { name: 'Sky model' })
const flight = (page: Page) => page.getByLabel('Flight time')
const ready = async (page: Page) => {
  // The visual indicator is delayed, but the busy state is immediate.
  await expect(page.locator('canvas')).toHaveAttribute('aria-busy', 'false', {
    timeout: 15000,
  })
  await expect(page.getByText(/calculation interrupted/)).toHaveCount(0)
}
async function open(page: Page, time = '08:00:00') {
  await page.goto('/')
  await button(page, 'Pause').click()
  await openObservationSettings(page)
  await page.getByLabel('Start time (UTC)').fill(time)
  await setupTab(page, 'Meteors')
  await page.getByLabel('Show Geminid flights').check()
  await model(page).selectOption('thermal')
  await button(page, 'Restart observation').click()
  await openActivity(page)
}
test.afterEach(async ({ page }) => {
  expect(await page.pageErrors()).toEqual([])
  expect(
    (await page.consoleMessages()).filter((m) => m.type() === 'error').map((m) => m.text()),
  ).toEqual([])
})
test('the whole-sky thermal report selects the reference sighting after empirical extinction', async ({
  page,
}) => {
  test.setTimeout(70000)
  await open(page)
  const click = (name: string) => button(page, name).click()
  await click('All sky')
  await expect(page.getByTestId('sightings').locator('dd')).toHaveText(['1.36', '0'], {
    timeout: 30000,
  })
  await click('Next reference sighting')
  await expect(page.getByText(/Searching nearby minutes/)).toBeVisible()
  await click('Forward 10 seconds')
  await expect(page.getByText(/Searching nearby minutes/)).toHaveCount(0)
  await click('Rewind 10 seconds')
  await click('Next reference sighting')
  await expect(flight(page)).toHaveAttribute('aria-valuetext', /^08:01:27\.715/, { timeout: 30000 })
  await expectFlightModel(page, 'thermal')
  await expect(page.getByTestId('reference')).toHaveText('Seen')
  await showModels(page)
  await expect(button(page, 'Empirical')).toContainText('Ended')
  await click('Classical')
  await expect(flight(page)).toHaveAttribute('aria-valuetext', /^08:01:27\.715/)
  await click('Jump to thermal emission peak')
  await click('Watch')
  await expect(flight(page)).toHaveAttribute('aria-valuetext', /^08:01:27\.711/)
  await expect(page.getByTestId('received-mag')).toHaveText('+0.37')
  await click('Back to observation')
  await expect(page.getByLabel('Simulation UTC')).toContainText('08:00:00')
  await expect(model(page)).toHaveValue('thermal')
  await expect(page.getByTestId('sightings').locator('dd')).toHaveText(['1.36', '0'])
  await model(page).selectOption('empirical')
  await expect(page.getByTestId('sightings').locator('dd')).toHaveText(['1.28', '0'])
})

test('a paused numerical head survives turning, replay, a model switch and recent recall', async ({
  page,
}) => {
  await open(page, '08:01:26')
  const click = (name: string) => button(page, name).click()
  await openSubject(page, 'Meteors')
  await click('Enhanced')
  await click('Inspect flight')
  await showModels(page)
  await expect(button(page, 'Thermal')).toContainText('1,480 W')
  await expect(flight(page)).toHaveAttribute('aria-valuetext', /^08:01:27\.711/)
  await click('Continue from here')
  const last = page.getByRole('button', { name: /Inspect last meteor/ })
  await expect(last).toBeEnabled({ timeout: 12000 })
  const az = await page.getByTestId('azimuth').innerText()
  const pixels = async () => page.screenshot({ clip: { x: 570, y: 295, width: 140, height: 130 } })
  const first = await pixels()
  await model(page).selectOption('empirical')
  await expect(last).toBeDisabled()
  await expect(page.getByTestId('azimuth')).toHaveText(az)
  expect((await pixels()).equals(first)).toBe(false)
  await model(page).focus()
  await model(page).selectOption('thermal')
  await expect(model(page)).toBeFocused()
  await model(page).press('Shift+Tab')
  await expect(last).toBeEnabled({ timeout: 12000 })
  expect((await pixels()).equals(first)).toBe(true)
  for (let n = 0; n < 12; n++) await page.keyboard.press('Shift+ArrowRight')
  await click('Forward 10 seconds')
  await click('Rewind 10 seconds')
  await ready(page)
  for (let n = 0; n < 12; n++) await page.keyboard.press('Shift+ArrowLeft')
  await expect(last).toBeEnabled({ timeout: 12000 })
  expect((await pixels()).equals(first)).toBe(true)
  await page.keyboard.press('i')
  await expect(flight(page)).toHaveAttribute('aria-valuetext', /^08:01:27\.711/)
  await expectFlightModel(page, 'thermal')
})

test('navigation suspends light and the latest request wins across report, model and seed changes', async ({
  page,
}) => {
  await open(page)
  const click = (name: string) => button(page, name).click()
  await click('All sky')
  await expect(page.getByText(/Calculating sightings/)).toBeVisible()
  await model(page).selectOption('classical')
  await page.getByLabel('Min. mass').selectOption('100')
  await page.getByLabel('Simulation seed').fill('827')
  await page.getByLabel('Simulation seed').press('Enter')
  await page.getByLabel('Simulation seed').fill('837294')
  await page.getByLabel('Simulation seed').press('Enter')
  await expect(page.getByText(/Ticks mark Classical emission peaks/)).toBeVisible({
    timeout: 10000,
  })
  const before = await page.getByTestId('sightings').innerText()
  await page.getByLabel('Playback speed').selectOption('60')
  await click('Play')
  await expect(page.getByText(/Time navigation/)).toBeVisible()
  await expect(page.getByTestId('sightings')).toHaveCount(0)
  await click('Pause')
  await ready(page)
  await expect(page.getByText(/Time navigation/)).toHaveCount(0)
  await expect(page.getByTestId('sightings')).toBeVisible()
  if ((await page.getByLabel('Simulation UTC').innerText()).startsWith('08:00:'))
    expect(await page.getByTestId('sightings').innerText()).toEqual(before)
  await click('Local entries')
  await page.getByLabel('Min. mass').selectOption('0.2')
  await click('Brightest geometric peak')
  await expectFlightModel(page, 'classical')
})

test('collapsing All sky cancels hidden work and leaves layers, selection, time and camera intact', async ({
  page,
}) => {
  test.setTimeout(70000)
  await open(page)
  await openSubject(page, 'Meteors')
  await button(page, 'Entry markers').click()
  const az = await page.getByTestId('azimuth').innerText()
  await button(page, 'All sky').click()
  await expect(page.getByText(/Calculating sightings/)).toBeVisible()
  await button(page, 'Collapse Geminids panel').click()
  await expect(button(page, 'Geminids activity')).toBeFocused()
  await expect(button(page, 'Geminids activity')).toHaveAttribute('aria-expanded', 'false')
  await expect(button(page, 'Geminid flights')).toHaveAttribute('aria-pressed', 'true')
  await expect(button(page, 'Entry markers')).toHaveAttribute('aria-pressed', 'true')
  await expect(page.getByText(/Calculating sightings/)).toHaveCount(0)
  await button(page, 'Geminids activity').click()
  await expect(button(page, 'All sky')).toHaveAttribute('aria-pressed', 'true')
  await expect(page.getByTestId('sightings').locator('dd')).toHaveText(['1.36', '0'], {
    timeout: 30000,
  })
  await expect(button(page, 'Brightest received')).toBeEnabled()
  await button(page, 'Next reference sighting').click()
  await expect(page.getByText(/Searching nearby minutes/)).toBeVisible()
  await button(page, 'Collapse Geminids panel').click()
  await expect(page.getByText(/Searching nearby minutes/)).toHaveCount(0)
  await expect(flight(page)).toHaveCount(0)
  await expect(page.getByTestId('azimuth')).toHaveText(az)
  await expect(page.getByLabel('Simulation UTC')).toContainText('08:00:00')
  await button(page, 'Geminid flights').click()
  await button(page, 'Geminids activity').click()
  await expect(button(page, 'Inspect entry')).toBeEnabled()
})

test('simulation and observer seeds validate integer drafts without applying invalid edits', async ({
  page,
}) => {
  await open(page)
  const seed = page.getByLabel('Simulation seed')
  await seed.fill('1.5')
  await seed.press('Tab')
  await expect(seed).toHaveValue('1.5')
  await expect(seed).toHaveAccessibleDescription(
    /whole number from 0 to 4294967295.*Last applied 837294/,
  )
  await expect(page.getByText('21 entries · 150 km radius')).toBeVisible()
  await seed.press('Escape')
  await expect(seed).toHaveValue('837294')
  await expect(page.getByRole('alert')).toHaveCount(0)
  await openConditions(page)
  const observer = page.getByLabel('Observer seed')
  await observer.fill('436')
  await observer.press('Enter')
  await observer.fill('4294967296')
  await observer.press('Tab')
  await expect(observer).toHaveAttribute('aria-invalid', 'true')
  await expect(observer).toHaveAccessibleDescription(/Last applied 436/)
  await observer.press('Escape')
  await expect(observer).toHaveValue('436')
  await expect(page.getByRole('alert')).toHaveCount(0)
  await observer.fill('-1')
  await observer.press('Enter')
  await button(page, 'Reset conditions').click()
  await expect(observer).toHaveValue('1')
  await expect(page.getByRole('alert')).toHaveCount(0)
})
test.describe('narrow sky controls', () => {
  test.use({ viewport: { width: 390, height: 844 }, hasTouch: true })
  test('selects a different sky without changing UTC or physical entry counts', async ({
    page,
  }) => {
    await open(page)
    await expect(page.getByText('21 entries · 150 km radius')).toBeVisible()
    await model(page).selectOption('classical')
    await expect(button(page, 'Brightest geometric peak')).toBeEnabled({ timeout: 10000 })
    await expect(page.getByText('21 entries · 150 km radius')).toBeVisible()
    await expect(page.getByLabel('Simulation UTC')).toContainText('08:00:00')
    await button(page, 'Brightest geometric peak').tap()
    await expectFlightModel(page, 'classical')
    await expect(page.getByTestId('phase')).toHaveText('Emission peak')
    await button(page, 'Back to observation').tap()
    await expect(model(page)).toHaveValue('classical')
  })
})
