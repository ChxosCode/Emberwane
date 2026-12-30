import { openObservationSettings, setupTab } from './setupRoutes'
import { flightPreview, expectFlightModel, waitForSurvey } from './tools'
import { openSubject, openConditions, openActivity } from './observationRoutes'
import { allowFault, expect, test, type Page } from '../tools/release/browser'
const button = (p: Page, name: string) => p.getByRole('button', { name, exact: true })
const choice = (p: Page) => p.getByRole('combobox', { name: 'Landscape', exact: true })
const prairie = 'open-prairie'
const valley = 'mountain-valley'
const cursor = (p: Page) => p.getByLabel('Flight time', { exact: true })
const prairieImage = /open-prairie-(?:4096|8192)[^/]*\.webp/
const valleyImage = /mountain-valley-(?:4096|8192)[^/]*\.webp/
async function click(p: Page, ...names: string[]) {
  for (const name of names) await button(p, name).click()
}
async function openValley(p: Page) {
  await p.goto('/')
  await click(p, 'Pause')
  await openObservationSettings(p)
  await p.getByLabel('Start time (UTC)').fill('08:03:00')
  await setupTab(p, 'Sky & display')
  await choice(p).selectOption(valley)
  await click(p, 'Restart observation')
  await openSubject(p, 'Observation')
  // In Observation, only Landscape names the installed terrain. Sky conditions reports visibility.
  await expect(button(p, 'Landscape')).toContainText('Mountain Valley')
}
async function enter(p: Page) {
  await p.goto('/')
  await click(p, 'Pause', 'Explore', 'Compare landscapes')
  await expect(cursor(p)).toHaveAttribute('aria-valuetext', '08:03:48.871 UTC', { timeout: 15000 })
  await expect(button(p, 'Open Prairie')).toHaveAttribute('aria-pressed', 'true')
  await expect(p.getByTestId('reference')).toHaveText('Seen')
}
async function swap(p: Page, id: string, close: string) {
  await click(p, 'Observing conditions')
  await choice(p).selectOption(id)
  await expect(choice(p)).toHaveAttribute('aria-busy', 'false')
  await expect(choice(p)).toHaveValue(id)
  await click(p, close)
}
async function picture(p: Page) {
  // The same frame can first be presented with the fallback background.
  // Compare only after the survey is installed and the launch dialog is gone.
  await waitForSurvey(p)
  await expect(p.getByRole('dialog')).toHaveCount(0)
  await p.evaluate(
    () =>
      new Promise<void>((resolve) =>
        requestAnimationFrame(() => requestAnimationFrame(() => resolve())),
      ),
  )
  // Chromium can rasterize the rounded edge of the HTML timestamp differently
  // after context loss. Compare the sky underneath it, including the meteor.
  const { x, y } = await flightPreview(p)
  return p.screenshot({
    clip: { x: x - 170, y: y - 137, width: 340, height: 275 },
    style: '.peak-guide { visibility: hidden !important }',
  })
}
test.afterEach(async ({ page: p }) => {
  expect(await p.pageErrors()).toEqual([])
  await expect(p.locator('vite-error-overlay')).toHaveCount(0)
})
test('the same selected southern Geminid is hidden by the trees and returns with the same sky pixels', async ({
  page: p,
}) => {
  await enter(p)
  await expect(p.getByTestId('detect')).toHaveText('96.92%')
  await expect(p.getByTestId('received-mag')).toHaveText('−0.92')
  const first = await picture(p)
  const before = await cursor(p).inputValue()
  await expect(p.locator('.head-ring')).toBeVisible()
  await click(p, 'Mountain Valley')
  await expect(p.getByTestId('reference')).toHaveText('Obscured')
  await expect(p.getByTestId('detect')).toHaveText('0.00%')
  await expect(p.getByTestId('phase')).toHaveText('Occluded')
  await expect(p.locator('.head-ring')).toHaveCount(0)
  await expect(cursor(p)).toHaveValue(before)
  expect((await picture(p)).equals(first)).toBe(false)
  await click(p, 'Open Prairie')
  await expect(p.getByTestId('reference')).toHaveText('Seen')
  await expect(cursor(p)).toHaveValue(before)
  expect((await picture(p)).equals(first)).toBe(true)
  await click(p, 'Mountain Valley')
  await expect(p.getByTestId('reference')).toHaveText('Obscured')
  await click(p, 'View example sky')
  await openSubject(p, 'Observation')
  await expect(button(p, 'Landscape')).toContainText('Open Prairie')
  await click(p, 'Leave visit')
  await expect(button(p, 'Geminids activity')).toBeVisible()
  await expect(button(p, 'Play')).toBeVisible()
})
test('a paused study recomputes historical exposure and the visible train under the new mask', async ({
  page: p,
}) => {
  await enter(p)
  await click(
    p,
    'Models',
    'Jump to thermal emission peak',
    'Watch',
    'Tools',
    'After flight',
    'Study recovery',
    '+5s',
    'Gaze',
  )
  const dose = p.getByTestId('eye-dose'),
    target = p.getByTestId('eye-margin'),
    stars = p.getByTestId('eye-count')
  const summary = p.getByRole('region', { name: 'Flyout summary' })
  await expect(target).toHaveText('−0.637 mag')
  const initialDose = await dose.innerText()
  const initialMargin = await target.innerText()
  await click(p, 'Data')
  const initialCount = await stars.innerText()
  await swap(p, valley, 'Close observer panel')
  await expect(p.getByTestId('recovery-age')).toHaveText('+5.000 s')
  await expect(summary).toContainText('Obscured')
  await expect(target).toHaveText('—')
  await expect(stars).not.toHaveText(initialCount)
  await click(p, 'Gaze')
  await expect(dose).not.toHaveText(initialDose)
  await swap(p, prairie, 'Close observer panel')
  await expect(dose).toHaveText(initialDose)
  await expect(target).toHaveText(initialMargin)
  await click(p, 'Data')
  await expect(stars).toHaveText(initialCount)
  await click(p, 'Back to flight', 'Tools', 'After flight', 'Simulate persistent train')
  const flux = p.getByTestId('train-flux')
  await expect(flux).toBeVisible()
  const original = await flux.innerText()
  expect(original).not.toBe('0')
  const source = await p
    .getByLabel('Time after flight', { exact: true })
    .getAttribute('aria-valuetext')
  await swap(p, valley, 'Close train panel')
  // At this age the southern canopy covers the entire visible train.
  // Its source and the selected flight still exist behind the trees.
  await expect(flux).toHaveText('0')
  expect(Number(await flux.innerText())).toBeLessThan(Number(original))
  await expect(p.getByTestId('train-age')).toHaveText('+1:00')
  await swap(p, prairie, 'Close train panel')
  await expect(flux).toHaveText(original)
  await expect(p.getByLabel('Time after flight', { exact: true })).toHaveAttribute(
    'aria-valuetext',
    source!,
  )
})
test('the worker refreshes All sky in place, and saved work reopens under the current landscape', async ({
  page: p,
}) => {
  await openValley(p)
  await openActivity(p)
  await click(p, 'All sky', 'Sky conditions')
  const candidates = p.getByLabel('Candidate by best contrast UTC', { exact: true })
  const meteor = candidates.locator('option').filter({ hasText: '08:03:48.871' })
  await expect(candidates).toBeVisible()
  await expect(meteor).toHaveCount(0)
  await choice(p).selectOption(prairie)
  await expect(meteor).toHaveCount(1)
  await choice(p).selectOption(valley)
  await expect(meteor).toHaveCount(0)
  await choice(p).selectOption(prairie)
  await expect(meteor).toHaveCount(1)
  await candidates.selectOption((await meteor.getAttribute('value'))!)
  await click(p, 'Inspect chosen candidate', 'Edit experiment')
  const mass = p.getByLabel('Mass', { exact: true })
  await mass.fill('7500')
  await mass.press('Enter')
  await expect(button(p, 'Loop experiment')).toBeEnabled()
  await click(p, 'Back to observation')
  await choice(p).selectOption(valley)
  await expect(choice(p)).toHaveAttribute('aria-busy', 'false')
  await click(p, 'Restore last experiment')
  await expectFlightModel(p, 'experiment')
  await click(p, 'Edit experiment')
  await expect(mass).toHaveValue('7500')
  await click(p, 'Observing conditions')
  await expect(choice(p)).toHaveValue(valley)
  await choice(p).selectOption(prairie)
  await expect(choice(p)).toHaveAttribute('aria-busy', 'false')
  await click(p, 'Continue from here')
  await expect(choice(p)).toHaveValue(prairie)
})
test('a broken mask, cancelled retry and later success do not reset the held flight', async ({
  page: p,
}) => {
  await enter(p)
  const before = await cursor(p).inputValue()
  let attempts = 0
  let release!: () => void
  const wait = new Promise<void>((done) => {
    release = done
  })
  await p.route(/mountain-valley-mask[^/]*\.png/, async (route) => {
    attempts++
    if (attempts === 1) {
      allowFault(p, route.request().url())
      return route.fulfill({ status: 200, body: 'not an image' })
    }
    if (attempts === 2) await wait
    await route.continue()
  })
  await click(p, 'Mountain Valley')
  await expect(button(p, 'Retry landscape')).toBeVisible()
  await expect(button(p, 'Open Prairie')).toHaveAttribute('aria-pressed', 'true')
  await click(p, 'Retry landscape')
  await expect.poll(() => attempts).toBe(2)
  await click(p, 'Cancel landscape change')
  release()
  await p.unrouteAll({ behavior: 'wait' })
  await expect(cursor(p)).toHaveValue(before)
  await expect(p.getByTestId('reference')).toHaveText('Seen')
  await click(p, 'Mountain Valley')
  await expect(p.getByTestId('reference')).toHaveText('Obscured')
  await expect(cursor(p)).toHaveValue(before)
})
test('a failed guided launch keeps the old observation and the download can be retried', async ({
  page: p,
}) => {
  await openValley(p)
  let fail = true
  await p.route(prairieImage, (route) => {
    if (fail) allowFault(p, route.request().url())
    return fail ? route.fulfill({ status: 503, body: 'unavailable' }) : route.continue()
  })
  const clock = p.getByLabel('Simulation UTC')
  await click(p, 'Forward 10 seconds')
  await expect(clock).toContainText('08:03:10')
  await click(p, 'Explore', 'Compare landscapes')
  const dialog = p.getByRole('dialog', { name: 'Landscape change' })
  await expect(dialog).toContainText('Could not load Open Prairie')
  await click(p, 'Cancel landscape change')
  await expect(clock).toContainText('08:03:10')
  await click(p, 'Explore', 'Compare landscapes')
  await expect(dialog).toContainText('Could not load Open Prairie')
  fail = false
  await click(p, 'Retry landscape')
  await expect(p.getByTestId('detect')).toHaveText('96.92%')
  await click(p, 'Other exits', 'Leave example')
  await expect(clock).toContainText('08:03:10')
  await openSubject(p, 'Observation')
  await expect(button(p, 'Landscape')).toContainText('Mountain Valley')
})
test('a failed guided change holds the 10× sky until cancel or retry and return', async ({
  page: p,
}) => {
  const epoch = new Date('2026-01-01T00:00:00Z')
  await p.clock.install({ time: epoch })
  await p.clock.pauseAt(new Date(epoch.getTime() + 1000))
  await openValley(p)
  const utc = p.getByLabel('Simulation UTC')
  const speed = p.getByLabel('Playback speed')
  const dialog = p.getByRole('dialog', { name: 'Landscape change' })
  await p.route(
    prairieImage,
    (route) => {
      allowFault(p, route.request().url())
      return route.fulfill({ status: 503 })
    },
    { times: 2 },
  )
  await speed.selectOption('10')
  await click(p, 'Play')
  async function failAt(instant: string) {
    await p.clock.fastForward(1000)
    await expect(utc).toHaveAttribute('datetime', instant)
    await click(p, 'Explore', 'Watch Perseids')
    await expect(dialog).toContainText('Could not load Open Prairie')
    await p.clock.fastForward(2000)
    await expect(utc).toHaveAttribute('datetime', instant)
  }
  await failAt('2026-12-14T08:03:10.000Z')
  await click(p, 'Cancel landscape change')
  await expect(speed).toHaveValue('10')
  await failAt('2026-12-14T08:03:20.000Z')
  await click(p, 'Retry landscape')
  await expect(dialog).toBeHidden()
  await p.clock.fastForward(16)
  await expect(button(p, 'Change location')).toContainText('Watch Perseids')
  await expect(utc).toHaveAttribute('datetime', '2026-08-13T08:18:15.000Z')
  await click(p, 'Leave visit')
  await expect(utc).toHaveAttribute('datetime', '2026-12-14T08:03:20.000Z')
  await expect(speed).toHaveValue('10')
  await openSubject(p, 'Observation')
  await expect(button(p, 'Landscape')).toContainText('Mountain Valley')
  await p.clock.fastForward(1000)
  await expect(utc).toHaveAttribute('datetime', '2026-12-14T08:03:30.000Z')
})
test('graphics recovery uses the currently installed prairie and releases the previous texture', async ({
  page: p,
}) => {
  await openValley(p)
  await click(p, 'Explore', 'Compare landscapes')
  await expect(p.getByTestId('reference')).toHaveText('Seen')
  const peak = p.locator('.peak-guide')
  await expect(peak).toBeVisible()
  // "Seen" can be ready before the Flight deck has taken its place.
  // Measure both labels after the same two-frame draw as the pixel check.
  await expect(p.getByRole('dialog')).toHaveCount(0)
  await p.evaluate(() => document.fonts.ready.then(() => undefined))
  const original = await picture(p)
  const label = await peak.innerText()
  const position = await peak.boundingBox()
  await p.evaluate(() => {
    const gl = document.querySelector('canvas')!.getContext('webgl2')!
    const extension = gl.getExtension('WEBGL_lose_context')!
    window.addEventListener('test-restore', () => extension.restoreContext(), { once: true })
    extension.loseContext()
  })
  await expect(p.getByText('Graphics interrupted')).toBeVisible()
  await p.evaluate(() => window.dispatchEvent(new Event('test-restore')))
  await expect(p.getByText('Graphics interrupted')).toBeHidden()
  await expect(p.getByTestId('reference')).toHaveText('Seen')
  await expect(peak).toBeVisible()
  await expect(peak).toHaveText(label)
  const recovered = await picture(p)
  expect(await peak.boundingBox()).toEqual(position)
  expect(recovered.equals(original)).toBe(true)
})

test('a live switch holds running playback until publication and restores the parked landscape when leaving an example', async ({
  page: p,
}) => {
  await p.goto('/?demo')
  await click(p, 'Pause')
  await openObservationSettings(p)
  await click(p, 'Start observation')
  await openConditions(p)
  let resolve!: () => void
  const wait = new Promise<void>((done) => {
    resolve = done
  })
  await p.route(valleyImage, async (route) => {
    await wait
    await route.continue()
  })
  await click(p, 'Play')
  await choice(p).selectOption(valley)
  await expect(button(p, 'Cancel landscape change')).toBeVisible()
  const clock = p.getByLabel('Simulation UTC')
  const frozen = await clock.getAttribute('datetime')
  await p.waitForTimeout(1100)
  await expect(clock).toHaveAttribute('datetime', frozen!)
  resolve()
  await expect(choice(p)).toHaveAttribute('aria-busy', 'false')
  await expect(clock).not.toHaveAttribute('datetime', frozen!)
  await click(p, 'Pause', 'Done', 'Explore', 'Inspect a Geminid')
  await expect(cursor(p)).toHaveAttribute('aria-valuetext', '08:01:27.711 UTC')
  await click(p, 'Observing conditions')
  await expect(choice(p)).toHaveValue(prairie)
  await click(p, 'Other exits', 'Leave example')
  await expect(button(p, 'Play')).toBeVisible()
  await expect(clock).toBeVisible()
  await openSubject(p, 'Observation')
  await expect(button(p, 'Landscape')).toContainText('Mountain Valley')
  await click(p, 'Return to demo', 'Discard and continue')
  await expect(button(p, 'Explore')).toContainText('Demo shower')
})

test('interrupted prairie preparation cannot commit behind graphics recovery', async ({
  page: p,
}) => {
  await enter(p)
  await click(p, 'Mountain Valley')
  await expect(p.getByTestId('reference')).toHaveText('Obscured')
  let release!: () => void
  const gate = new Promise<void>((r) => {
    release = r
  })
  await p.route(prairieImage, async (route) => {
    await gate
    await route.continue()
  })
  await click(p, 'Open Prairie')
  await expect(button(p, 'Cancel landscape change')).toBeVisible()
  await p.evaluate(() => {
    const context = document.querySelector('canvas')!.getContext('webgl2')!
    const extension = context.getExtension('WEBGL_lose_context')!
    window.addEventListener('resume-graphics', () => extension.restoreContext(), { once: true })
    extension.loseContext()
  })
  await expect(p.getByText('Graphics interrupted')).toBeVisible()
  release()
  await p.unrouteAll({ behavior: 'wait' })
  await p.evaluate(() => window.dispatchEvent(new Event('resume-graphics')))
  await expect(button(p, 'Retry landscape')).toBeVisible()
  await expect(button(p, 'Mountain Valley')).toHaveAttribute('aria-pressed', 'true')
  await expect(p.getByTestId('detect')).toHaveText('0.00%')
  await click(p, 'Retry landscape')
  await expect(p.getByTestId('detect')).toHaveText('96.92%')
  await expect(cursor(p)).toHaveAttribute('aria-valuetext', '08:03:48.871 UTC')
})
