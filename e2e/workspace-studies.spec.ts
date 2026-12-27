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
async function freshSky(page: Page) {
  await page.reload()
  await click(page, 'Pause')
}
async function restore(page: Page, snapshot: Awaited<ReturnType<typeof capture>>) {
  const result = await page.evaluate((work) => window.scenarios.restoreWorkspace(work), snapshot)
  expect(result).toMatchObject({ ok: true })
}

test.use({ viewport: { width: 1280, height: 800 }, reducedMotion: 'reduce' })
test.beforeEach(async ({ page }) => {
  await page.goto('/e2e/fixtures/scenario.html')
  await click(page, 'Pause', 'Explore', 'Inspect a Geminid')
  await expect(page.getByLabel('Flight time', { exact: true })).toHaveAttribute(
    'aria-valuetext',
    '08:01:27.711 UTC',
    {
      timeout: 15000,
    },
  )
  await field(page, 'Playback speed').selectOption('0.05')
  await showFlightGraph(page)
  await field(page, 'Graph quantity').selectOption('velocity')
  await click(page, 'Tools', 'After flight', 'Simulate persistent train')
  await expect(field(page, 'Time after flight')).toHaveAttribute(
    'aria-valuetext',
    '60 seconds after flight end',
  )
  await click(page, 'Still', 'First 30 seconds', '+10s')
  await field(page, 'Time after flight').press('ArrowRight')
  await field(page, 'Train camera').selectOption('fixed')
  await field(page, 'Train speed').selectOption('120')
  await click(page, 'Zoom in on train', 'Original path', 'Loop train')
})

test('a freshly loaded Train restores age, wind, fixed camera, Flight graph and underlying sky', async ({
  page,
}) => {
  test.slow()
  const time = field(page, 'Time after flight')
  const wind = field(page, 'East wind at 95 km')
  await wind.fill('122')
  await wind.press('Enter')
  await expect(wind).toHaveAttribute('aria-invalid', 'true')
  await expect(page.getByTestId('train-drift')).toHaveText('0 m')
  const flux = await page.getByTestId('train-flux').innerText()
  const work = await capture(page)
  await freshSky(page)
  await restore(page, work)
  await expect(button(page, 'Play train')).toBeVisible()
  await expect(time).toHaveAttribute('aria-valuetext', '10.01 seconds after flight end')
  await expect(field(page, 'Train camera')).toHaveValue('fixed')
  await expect(field(page, 'Train speed')).toHaveValue('120')
  await expect(button(page, 'Loop train')).toHaveAttribute('aria-pressed', 'true')
  await expect(page.getByTestId('train-flux')).toHaveText(flux)
  await expect(page.getByTestId('train-drift')).toHaveText('0 m')
  await expect(wind).toHaveValue('122')
  await expect(wind).toHaveAttribute('aria-invalid', 'true')
  expect(await capture(page)).toEqual(work)
  await wind.press('Escape')
  await expect(wind).toHaveValue('0')
  expect((await capture(page)).investigation?.drafts).toEqual([])
  await click(page, 'Back to flight')
  await showFlightGraph(page)
  await expect(field(page, 'Graph quantity')).toHaveValue('velocity')
  await expect(field(page, 'Playback speed')).toHaveValue('0.05')
  await expect(page.getByLabel('Flight time', { exact: true })).toHaveAttribute(
    'aria-valuetext',
    '08:01:27.711 UTC',
  )
  await click(page, 'Back to observation')
  await expect(button(page, 'Play')).toBeVisible()
  expect((await capture(page)).observation).toEqual(work.observation)
})

test('Recovery rejects an absent target intact, then restores the observer, readings and parked Train', async ({
  page,
}) => {
  test.slow()
  const train = (await capture(page)).investigation!.train
  await click(page, 'Back to flight')
  await showFlightGraph(page)
  await field(page, 'Graph quantity').selectOption('mass')
  await click(page, 'Tools', 'After flight', 'Study recovery', 'Observer B', 'Adaptation', '+1s')
  await click(page, 'Gaze')
  await field(page, 'Gaze azimuth').press('ArrowLeft')
  await click(page, 'Target', 'Custom at gaze', 'Mark star')
  await field(page, 'Recovery speed').selectOption('30')
  const timeline = page.getByRole('region', { name: 'Recovery timeline' })
  await expect(timeline).toHaveAttribute('aria-busy', 'false')
  const margin = await page.getByTestId('target-margin').innerText()
  const star = field(page, 'Catalog ID')
  await star.fill('1234567')
  const work = await capture(page)
  if (work.kind !== 'recovery') throw Error('Expected Recovery.')
  await freshSky(page)
  const original = await capture(page)
  const bad = structuredClone(work)
  const missing = { ...bad.investigation.recovery, target: { hip: 999999, magnitude: 6 } }
  const blocked = await page.evaluate((work) => window.scenarios.restoreWorkspace(work), {
    ...bad,
    investigation: { ...bad.investigation, recovery: missing },
  })
  expect(blocked).toMatchObject({ ok: false })
  expect(await capture(page)).toEqual(original)
  await restore(page, work)
  await expect(button(page, 'Play recovery')).toBeVisible()
  await expect(button(page, 'Observer B')).toHaveAttribute('aria-pressed', 'true')
  await expect(button(page, 'Adaptation')).toHaveAttribute('aria-pressed', 'true')
  await expect(field(page, 'Recovery graph')).toHaveValue('margin')
  await expect(field(page, 'Recovery speed')).toHaveValue('30')
  await expect(star).toHaveValue('1234567')
  await expect(page.getByTestId('target-margin')).toHaveText(margin)
  expect(await capture(page)).toEqual(work)
  await click(page, 'Back to flight')
  await showFlightGraph(page)
  await expect(field(page, 'Graph quantity')).toHaveValue('mass')
  await click(page, 'Tools', 'After flight', 'Resume train')
  await expect(button(page, 'Play train')).toBeVisible()
  expect((await capture(page)).investigation?.train).toEqual(train)
  await click(page, 'Emission peak', 'Back to flight')
  await expect(page.getByLabel('Flight time', { exact: true })).toHaveAttribute(
    'aria-valuetext',
    '08:01:27.711 UTC',
  )
})
