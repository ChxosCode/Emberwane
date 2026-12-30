import { openObservationSettings, setupTab } from './setupRoutes'
import { openSubject, openConditions } from './observationRoutes'
import { expect, test, type Page } from '../tools/release/browser'
import { landscapes, type LandscapeId } from '../src/landscapes/registry'

const button = (p: Page, name: string) => p.getByRole('button', { name, exact: true })
const land = (p: Page) => p.getByRole('combobox', { name: 'Landscape', exact: true })
const dialog = (p: Page) => p.getByRole('dialog', { name: 'Observation settings', exact: true })
const sky = (p: Page) => p.getByRole('complementary', { name: 'Sky map details' })
const clock = (p: Page) => p.getByLabel('Simulation UTC')
const brightness = (p: Page) => p.getByRole('combobox', { name: 'Sky brightness preset' })
const openSky = (p: Page) => sky(p).getByTestId('landscape-visible')
const action = (p: Page) => button(p, 'Restart observation')
const valley = /mountain-valley-(?:8192|4096)[^/]*\.webp/
const landscapeNames = ['Open Sky', 'Mountain Valley', 'Open Prairie']
const visible = (id: LandscapeId) => landscapes[id].previewVisiblePercent.toFixed(1) + '%'
const highest = (id: LandscapeId) => landscapes[id].previewHighestDeg.toFixed(2) + '°'
const description = (id: LandscapeId) =>
  `${landscapes[id].description} Visible sky ${visible(id)} Highest obstruction ${highest(id)}`

test.beforeEach(async ({ page: p }) => {
  await p.goto('/')
  await button(p, 'Pause').click()
  await openObservationSettings(p)
  await p.getByLabel('Start time (UTC)').fill('08:00:00')
})
test.afterEach(async ({ page: p }) => {
  expect(await p.pageErrors()).toEqual([])
  await expect(p.locator('vite-error-overlay')).toHaveCount(0)
})

test('setup stages the panorama without changing the active sky until submit', async ({
  page: p,
}) => {
  const images: string[] = []
  p.on('request', (request) => {
    if (valley.test(request.url())) images.push(request.url())
  })
  await setupTab(p, 'Sky & display')
  await expect(land(p).locator('option')).toHaveText(landscapeNames)
  await expect(land(p)).toHaveValue('open-sky')
  await expect(land(p)).toHaveAccessibleDescription(description('open-sky'))
  const preview = dialog(p).locator('.thumbnail img')
  await expect(preview).toHaveCount(0)
  await land(p).selectOption('open-prairie')
  await expect(land(p)).toHaveAccessibleDescription(description('open-prairie'))
  await expect(preview).toHaveAttribute('src', /prairie-preview/)
  await land(p).selectOption('mountain-valley')
  await expect(preview).toHaveAttribute('src', /valley-preview/)
  await expect(land(p)).toHaveAccessibleDescription(description('mountain-valley'))
  await button(p, 'Cancel observation settings').click()
  await openObservationSettings(p)
  await setupTab(p, 'Sky & display')
  await expect(land(p)).toHaveValue('open-sky')
  expect(images).toHaveLength(0)
  await land(p).selectOption('mountain-valley')
  await action(p).click()
  await expect(dialog(p)).toBeHidden()
  expect(images).toHaveLength(1)
  await openSubject(p, 'Atmosphere')
  const pane = button(p, 'Sky conditions')
  await expect(pane).toContainText('Mountain Valley')
  await openObservationSettings(p)
  await setupTab(p, 'Sky & display')
  await expect(land(p)).toHaveValue('mountain-valley')
  await action(p).click()
  await expect(dialog(p)).toBeHidden()
  await openSubject(p, 'Atmosphere')
  await expect(pane).toContainText('Mountain Valley')
  expect(images).toHaveLength(1)
})

test('a cancelled landscape request preserves the current map and the next setup remains editable', async ({
  page: p,
}) => {
  await action(p).click()
  await expect(clock(p)).toHaveAttribute('datetime', /T08:00:00/)
  await openObservationSettings(p)
  let release!: () => void
  const delayed = new Promise<void>((resolve) => (release = resolve))
  await p.route(valley, async (route) => {
    await delayed
    await route.continue()
  })
  await dialog(p).getByLabel('Start time (UTC)').fill('15:56:10')
  await setupTab(p, 'Sky & display')
  await land(p).selectOption('mountain-valley')
  await action(p).click()
  await button(p, 'Discard and continue').click()
  await expect(button(p, 'Cancel landscape change')).toBeVisible()
  await p.keyboard.press('Escape')
  await expect(action(p)).toBeFocused()
  await expect(land(p)).toHaveValue('mountain-valley')
  await expect(dialog(p).getByLabel('Start time (UTC)')).toHaveValue('15:56:10')
  await land(p).selectOption('open-prairie')
  await button(p, 'Cancel observation settings').click()
  release()
  await p.unrouteAll({ behavior: 'wait' })
  await expect(clock(p)).toHaveAttribute('datetime', /T08:00:00/)
  await openSubject(p, 'Atmosphere')
  await expect(button(p, 'Sky conditions')).toContainText('Open Sky')
})

test('live selection updates the skyline independently of observer conditions or camera', async ({
  page: p,
}) => {
  await action(p).click()
  await openConditions(p)
  await expect(land(p).locator('option')).toHaveText(landscapeNames)
  await expect(openSky(p)).toContainText(visible('open-sky'))
  await land(p).selectOption('open-prairie')
  await expect(openSky(p)).toContainText(visible('open-prairie'))
  const detail = sky(p).getByText('Landscape details', { exact: true })
  await detail.click()
  await expect(sky(p)).toContainText(highest('open-prairie'))
  const bearing = p.getByRole('slider', { name: 'Horizon bearing' })
  const altitude = await p.getByTestId('altitude').textContent()
  const azimuth = await p.getByTestId('azimuth').textContent()
  await brightness(p).selectOption({ label: 'Urban' })
  await land(p).selectOption('mountain-valley')
  await expect(land(p)).toHaveAttribute('aria-busy', 'false')
  await expect(openSky(p)).toContainText(visible('mountain-valley'))
  await expect(sky(p)).toContainText(highest('mountain-valley'))
  await expect(brightness(p)).toHaveValue('17')
  await expect(p.getByTestId('azimuth')).toHaveText(azimuth!)
  await expect(bearing).toBeVisible()
  await bearing.press('Home')
  await bearing.press('ArrowRight')
  await expect(bearing).toHaveAccessibleName('Horizon bearing')
  await expect(bearing).toHaveAttribute('aria-valuetext', /^1 degrees azimuth, highest obstruction/)
  await expect(p.getByTestId('azimuth')).toHaveText('001°')
  await expect(p.getByTestId('altitude')).toHaveText(altitude!)
  await button(p, 'Reset conditions').click()
  await expect(brightness(p)).toHaveValue('21.7')
  await expect(land(p)).toHaveValue('mountain-valley')
  await expect(clock(p)).toHaveAttribute('datetime', /T08:00:00/)
})

test.describe('compact landscape controls', () => {
  test.use({ viewport: { width: 320, height: 568 }, hasTouch: true })
  test('the setup and horizon controls remain usable on rotation', async ({ page: p }) => {
    await setupTab(p, 'Sky & display')
    await land(p).scrollIntoViewIfNeeded()
    await expect(land(p)).toBeInViewport({ ratio: 1 })
    await expect(action(p)).toBeInViewport({ ratio: 1 })
    await land(p).selectOption('open-prairie')
    await action(p).tap()
    await button(p, 'Sky').tap()
    await button(p, 'Atmosphere').tap()
    await button(p, 'Sky conditions').tap()
    await button(p, 'Appearance').tap()
    await expect(land(p)).toBeFocused()
    await expect(land(p)).toBeInViewport({ ratio: 1 })
    await sky(p).getByText('Landscape details', { exact: true }).tap()
    const bearing = p.getByRole('slider', { name: 'Horizon bearing' })
    await bearing.scrollIntoViewIfNeeded()
    await expect(bearing).toBeInViewport({ ratio: 1 })
    await bearing.tap()
    await expect.poll(async () => Number(await bearing.inputValue())).toBeCloseTo(180, -1)
    await p.setViewportSize({ width: 568, height: 320 })
    await bearing.scrollIntoViewIfNeeded()
    await expect(bearing).toBeInViewport({ ratio: 1 })
    await expect(land(p)).toHaveValue('open-prairie')
    await button(p, 'Done').tap()
    await expect(button(p, 'Sky conditions')).toBeVisible()
  })
})
