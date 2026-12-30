import { openObservationSettings, setupTab } from './setupRoutes'
import { openActivity } from './observationRoutes'
import { test, expect, type Page } from '../tools/release/browser'
import { showModels, expectFlightModel, openTool } from './tools'

const button = (page: Page, name: string) => page.getByRole('button', { name, exact: true })
const profile = (page: Page) => page.getByRole('combobox', { name: 'Material profile' })
const model = (page: Page) => page.getByRole('combobox', { name: 'Sky model' })
const flightTime = (page: Page) => page.getByLabel('Flight time')
const assigned = (page: Page) => page.getByTestId('assigned-density')
const density = (page: Page) => page.getByRole('spinbutton', { name: 'Bulk density', exact: true })
async function open(page: Page) {
  await page.goto('/')
  await button(page, 'Pause').click()
  await openObservationSettings(page)
  await page.getByLabel('Start time (UTC)').fill('08:01:26')
  await setupTab(page, 'Meteors')
  await page.getByLabel('Show Geminid flights').check()
  await expect(profile(page)).toHaveCount(0)
  await model(page).selectOption('thermal')
  await expect(profile(page)).toHaveValue('reference')
  await profile(page).selectOption('mixture')
  await button(page, 'Restart observation').click()
  await openActivity(page)
}
test.afterEach(async ({ page }) => {
  expect(await page.pageErrors()).toEqual([])
  expect(
    (await page.consoleMessages()).filter((m) => m.type() === 'error').map((m) => m.text()),
  ).toEqual([])
})
test('the same ID retains its assigned body through inspection, a trial, reset and recall', async ({
  page,
}) => {
  await open(page)
  const click = (name: string) => button(page, name).click()
  await expect(profile(page)).toHaveValue('mixture')
  await click('Inspect flight')
  await expect(flightTime(page)).toHaveAttribute('aria-valuetext', '08:01:27.750 UTC')
  await showModels(page)
  await expect(button(page, 'Thermal')).toContainText('1,466 W')
  await openTool(page, 'Edit experiment')
  await click('Material')
  await expect(assigned(page)).toHaveText('2,805.1 kg/m³')
  await expect(page.getByRole('heading', { name: 'Compact particle' })).toBeVisible()
  await expect(page.getByText('6.5%', { exact: true })).toBeVisible()
  await page.getByText('Physical and thermal properties').click()
  await expect(page.getByText('3,000 kg/m³', { exact: true }).last()).toBeVisible()
  await expect(page.getByText('6 MJ/kg', { exact: true })).toBeVisible()
  await click('Experiment with material')
  const original = await density(page).inputValue()
  expect(Number(original)).toBeCloseTo(2805.1016, 2)
  await density(page).fill('1650')
  await density(page).press('Enter')
  await expectFlightModel(page, 'experiment')
  await page.getByRole('button', { name: / · Show original material$/ }).click()
  await expect(page.getByTestId('trial-density')).toContainText('1,650 kg/m³')
  await expect(assigned(page)).toHaveText('2,805.1 kg/m³')
  await click('Edit experiment with material')
  await click('Reset entire experiment')
  await click('Reset experiment')
  await expect(density(page)).toHaveValue(original)
  await expectFlightModel(page, 'thermal')
  await click('Close panel')
  await click('Continue from here')
  await expect(page.getByRole('button', { name: /Inspect last meteor/ })).toBeEnabled({
    timeout: 12000,
  })
  await page.keyboard.press('i')
  await expect(flightTime(page)).toHaveAttribute('aria-valuetext', '08:01:27.750 UTC')
  await openTool(page, 'Overview')
  await click('Entry details')
  await page.getByText('Event identifier', { exact: true }).click()
  await expect(page.getByText('GEM.1.v1.837294.stream.2z03k8.1.11.0')).toBeVisible()
  await openTool(page, 'Edit experiment')
  await click('Material')
  await expect(assigned(page)).toHaveText('2,805.1 kg/m³')
  await expect(page.getByTestId('trial-density')).toHaveCount(0)
})

test('changing the material replaces pending sky reports and inspector cache entries at the same UTC', async ({
  page,
}) => {
  await open(page)
  const click = (name: string) => button(page, name).click()
  const azimuth = await page.getByTestId('azimuth').innerText()
  await click('All sky')
  await expect(page.getByText(/Calculating sightings/)).toBeVisible()
  await profile(page).selectOption('reference')
  await page.getByRole('combobox', { name: 'Min. mass' }).selectOption('100')
  for (const [id, time, bulk] of [
    ['variable', '727', '2,307.7'],
    ['reference', '711', '2,000'],
    ['mixture', '750', '2,805.1'],
    ['variable', '727', '2,307.7'],
  ] as const) {
    await profile(page).selectOption(id)
    await expect(page.getByTestId('azimuth')).toHaveText(azimuth)
    await expect(page.getByLabel('Simulation UTC')).toContainText('08:01:26')
    await expect(page.getByTestId('sightings')).toBeVisible({ timeout: 12000 })
    await click('Next reference sighting')
    await showModels(page)
    await click('Jump to thermal emission peak')
    await button(page, 'Watch').click()
    await expect(flightTime(page)).toHaveAttribute('aria-valuetext', '08:01:27.' + time + ' UTC')
    await openTool(page, 'Edit experiment')
    await click('Material')
    await expect(assigned(page)).toHaveText(bulk + ' kg/m³')
    await click('Back to observation')
    await expect(profile(page)).toHaveValue(id)
  }
  await model(page).selectOption('empirical')
  await expect(profile(page)).toHaveCount(0)
  await model(page).selectOption('classical')
  await expect(profile(page)).toHaveValue('variable')
  await click('Local entries')
  await click('Brightest geometric peak')
  await expectFlightModel(page, 'classical')
  await openTool(page, 'Edit experiment')
  await click('Material')
  await expect(assigned(page)).toHaveText('2,307.7 kg/m³')
})

test.describe('phone material inspector', () => {
  test.use({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true })
  test('opens the material distribution and restores its density from a touch trial', async ({
    page,
  }) => {
    await open(page)
    const tap = (name: string) => button(page, name).tap()
    await profile(page).selectOption('variable')
    await tap('Inspect flight')
    await expect(flightTime(page)).toHaveAttribute('aria-valuetext', '08:01:27.727 UTC')
    await openTool(page, 'Edit experiment')
    await tap('Material')
    await expect(button(page, 'Material')).toHaveAttribute('aria-pressed', 'true')
    await expect(assigned(page)).toHaveText('2,307.7 kg/m³')
    await expect(page.getByRole('img', { name: /Bulk density distribution/ })).toBeVisible()
    await tap('Experiment with material')
    const initial = await density(page).inputValue()
    await page.getByLabel('Bulk density slider').tap()
    await expect(density(page)).not.toHaveValue(initial)
    await tap('Reset entire experiment')
    await tap('Reset experiment')
    await expect(density(page)).toHaveValue(initial)
    await tap('Close panel')
    await tap('Back to observation')
    await expect(profile(page)).toHaveValue('variable')
  })
})
