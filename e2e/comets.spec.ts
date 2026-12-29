import { expect, test, type Page } from '../tools/release/browser'
import { openSubject } from './observationRoutes'
import { observationTitle } from './setupRoutes'

const button = (p: Page, name: string) => p.getByRole('button', { name, exact: true })
const selected = (p: Page) => p.getByRole('region', { name: 'Selected object' })
const time = (p: Page) => p.getByLabel('Simulation UTC')
const settings = (p: Page) => p.getByRole('dialog', { name: 'Observation settings' })
const zoom = (p: Page) => p.getByLabel('Field of view', { exact: true })
async function click(p: Page, ...names: string[]) {
  for (const name of names) await button(p, name).click()
}
async function find(p: Page, query: string) {
  await p.keyboard.press('n')
  const input = p.getByRole('searchbox', { name: 'Search sky' })
  await input.fill(query)
  await input.press('Enter')
  await expect(selected(p)).toBeVisible()
}

test.use({ viewport: { width: 1280, height: 800 }, reducedMotion: 'reduce' })
test.beforeEach(async ({ page }) => {
  await page.goto('/')
  await click(page, 'Pause')
})
test.afterEach(async ({ page }) => {
  await expect(page.locator('vite-error-overlay')).toHaveCount(0)
})

test('the catalog explains dates and a temporary comet visit restores the original observation', async ({
  page: p,
}) => {
  const previous = await time(p).getAttribute('datetime')
  await openSubject(p, 'Stars & planets')
  await click(p, 'Find comets')
  await expect(p.getByRole('searchbox')).toHaveValue('comets')
  for (const name of ['NEOWISE', 'Hale-Bopp', 'McNaught'])
    await expect(button(p, name)).toBeVisible()
  await click(p, 'NEOWISE')
  await expect(selected(p)).toContainText('Outside modeled dates')
  await expect(selected(p)).toContainText('C/2020 F3')
  await expect(button(p, 'Center NEOWISE')).toHaveCount(0)
  await expect(time(p)).toHaveAttribute('datetime', previous!)
  await click(p, 'Visit example')
  await expect(time(p)).toHaveAttribute('datetime', /^2020-07-15T03:30:/)
  await click(p, 'Pause')
  await find(p, 'C/2020 F3')
  await expect(selected(p)).toContainText('Estimated coma')
  await click(p, 'Details')
  for (const label of ['Earth distance', 'Perihelion', 'Received coma', 'JPL Horizons'])
    await expect(selected(p)).toContainText(label)
  await p.keyboard.press('s')
  await expect(p.getByRole('region', { name: 'Current view', exact: true })).toContainText(
    'NEOWISE',
  )
  await click(p, 'Close current view', 'Leave example')
  await expect(time(p)).toHaveAttribute('datetime', previous!)
  await expect(button(p, 'Play')).toBeVisible()
  await expect(zoom(p)).toHaveValue('72')
})

test('a local suggestion is a draft until restart, preserves the site and selects the comet', async ({
  page: p,
}) => {
  const previous = await time(p).getAttribute('datetime')
  await find(p, 'Hale Bopp')
  await click(p, 'Observe from here…')
  const dialog = settings(p)
  await expect(dialog.getByLabel('Latitude (°)', { exact: true })).toHaveValue('41.8781')
  const date = await dialog.getByLabel('Start date (UTC)').inputValue()
  expect(date).toMatch(/^1997-0[1-6]-/)
  await expect(dialog.getByLabel('Center Hale-Bopp at start')).toBeChecked()
  await click(p, 'Cancel observation settings')
  await expect(time(p)).toHaveAttribute('datetime', previous!)
  if (!(await selected(p).isVisible())) await find(p, 'C/1995 O1')
  await click(p, 'Observe from here…', 'Restart observation')
  await expect(dialog).toBeHidden()
  await expect(time(p)).toHaveAttribute('datetime', new RegExp('^' + date))
  await expect(selected(p)).toContainText('Hale-Bopp')
  await expect(zoom(p)).toHaveValue('72')
  await expect(button(p, 'Play')).toBeVisible()
  await click(p, 'Close identification')
  await p.mouse.click(640, 400)
  const crowded = p.getByRole('region', { name: 'Identify object' })
  if (await crowded.isVisible()) await crowded.getByRole('button', { name: 'Hale-Bopp' }).click()
  await expect(selected(p)).toContainText('C/1995 O1')
})

test('after setting, a manually dated Paranal observation can identify and frame the exposed fan', async ({
  page: p,
}) => {
  await observationTitle(p).click()
  const dialog = settings(p)
  for (const [label, value] of [
    ['Latitude (°)', '-24.63'],
    ['Longitude (°)', '-70.4'],
    ['Elevation (m)', '2635'],
    ['Start date (UTC)', '2007-01-18'],
    ['Start time (UTC)', '00:40:00'],
  ] as const) {
    const field = dialog.getByLabel(label, { exact: true })
    await field.fill(value)
    await field.press('Tab')
  }
  await expect(dialog.getByLabel('Center McNaught at start')).toBeDisabled()
  await click(p, 'Restart observation')
  await expect(time(p)).toHaveAttribute('datetime', '2007-01-18T00:40:00.000Z')
  const origin = await p.getByTestId('azimuth').innerText()
  await find(p, 'C/2006 P1')
  await expect(button(p, 'Center McNaught')).toBeDisabled()
  await expect(selected(p)).toContainText('below horizon')
  await click(p, 'Frame tail')
  await expect(selected(p)).toContainText('Tail in view')
  await click(p, 'Return to previous view')
  await expect(p.getByTestId('azimuth')).toHaveText(origin)
  await find(p, 'McNaught')
  await click(p, 'Frame tail', 'Close identification')
  await p.mouse.click(640, 400)
  await expect(selected(p)).toContainText('McNaught')
  await expect(time(p)).toHaveAttribute('datetime', '2007-01-18T00:40:00.000Z')
})

test('a dust worker failure retains the coma, then retry recovers without changing the date', async ({
  page: p,
}) => {
  await p.evaluate(() => {
    const send = Worker.prototype.postMessage
    Worker.prototype.postMessage = new Proxy(send, {
      apply(fn, worker, args) {
        if (args[0]?.request?.id === 'neowise') {
          Worker.prototype.postMessage = send
          throw new Error('Test unavailable')
        }
        return Reflect.apply(fn, worker, args)
      },
    })
  })
  await click(p, 'Explore', 'Watch NEOWISE', 'Pause')
  const origin = await time(p).getAttribute('datetime')
  await expect(button(p, 'Retry tail')).toBeVisible()
  await find(p, 'NEOWISE')
  await expect(selected(p)).toContainText('Tail unavailable')
  await click(p, 'Retry tail')
  await expect(selected(p)).not.toContainText('Tail unavailable')
  await expect(selected(p)).not.toContainText('Preparing tail')
  await expect(time(p)).toHaveAttribute('datetime', origin!)
})

test.describe('compact comet identification', () => {
  test.use({ viewport: { width: 390, height: 844 }, hasTouch: true })
  test('a head tap survives rotation and a canceled change of observing time', async ({
    page: p,
  }) => {
    await button(p, 'Explore').tap()
    await button(p, 'Watch NEOWISE').tap()
    await expect(time(p)).toHaveAttribute('datetime', /^2020-07-15T03:30:/)
    await button(p, 'Pause').tap()
    const origin = await time(p).getAttribute('datetime')
    // Duluth opening at 32°. Tap the image, without a finder or marker.
    await p.touchscreen.tap(141, 482)
    await expect(selected(p)).toContainText('NEOWISE')
    await button(p, 'Details').tap()
    await p.setViewportSize({ width: 568, height: 320 })
    await expect(button(p, 'Center NEOWISE')).toBeInViewport({ ratio: 1 })
    await button(p, 'Observe from here…').tap()
    await expect(settings(p).getByLabel('Latitude (°)', { exact: true })).toHaveValue('46.78')
    await button(p, 'Cancel observation settings').tap()
    await expect(selected(p)).toContainText('NEOWISE')
    await expect(time(p)).toHaveAttribute('datetime', origin!)
  })
})
