import { observationTitle, openObservationSettings, setupTab } from './setupRoutes'
import { openSubject, openConditions } from './observationRoutes'
import { expect, test, type Page } from '../tools/release/browser'
import { expectFlightModel, waitForSurvey } from './tools'

const button = (p: Page, name: string) => p.getByRole('button', { name, exact: true })
const utc = (p: Page) => p.getByLabel('Simulation UTC')
const date = (p: Page) => p.getByRole('button', { name: /14 Dec 2026/ })
const appearance = (p: Page) => p.getByRole('combobox', { name: 'Sky appearance' })
const twinkle = (p: Page) => p.getByRole('checkbox', { name: 'Twinkling' })
const opening = '2026-12-14T08:01:20.000Z'
async function freeze(p: Page) {
  const epoch = new Date('2026-01-01T00:00:00Z')
  await p.clock.install({ time: epoch })
  await p.clock.pauseAt(new Date(epoch.getTime() + 1000))
}
async function click(p: Page, ...choices: string[]) {
  for (const name of choices) await button(p, name).click()
}

async function frame(p: Page) {
  await p.evaluate(
    () =>
      new Promise<void>((resolve) =>
        requestAnimationFrame(() => requestAnimationFrame(() => resolve())),
      ),
  )
  return p.screenshot({ clip: { x: 450, y: 105, width: 390, height: 530 } })
}

test.afterEach(async ({ page }) => {
  await expect(page.locator('vite-error-overlay')).toHaveCount(0)
  expect(await page.pageErrors()).toEqual([])
  expect(
    (await page.consoleMessages()).filter((m) => m.type() === 'error').map((m) => m.text()),
  ).toEqual([])
})

for (const [width, height] of [
  [1280, 800],
  [390, 844],
] as const) {
  test(
    'the opening Geminid can be selected directly at its predicted position on a ' +
      width +
      ' px sky',
    async ({ page: p }) => {
      await p.setViewportSize({ width, height })
      // Wait at the very first displayed frame, then advance the simulation
      // clock once. Slow machines should see the same crossing as fast ones.
      await freeze(p)
      await p.goto('/')
      await expect(p).toHaveTitle(/Emberwane/)
      await expect(utc(p)).toHaveAttribute('datetime', opening)
      await expect(button(p, 'Pause')).toBeVisible()
      await expect(button(p, 'Explore')).toContainText('Geminids')
      await expect(observationTitle(p)).toBeVisible()
      await expect(button(p, 'Leave example')).toHaveCount(0)
      await expect(date(p)).toHaveAttribute('aria-expanded', 'false')
      await expect(button(p, 'Geminids activity')).toHaveAttribute('aria-expanded', 'false')
      await expect(p.getByLabel('Playback speed')).toHaveValue('1')
      await expect(p.getByTestId('azimuth')).toHaveText('349°')
      await expect(p.getByTestId('altitude')).toHaveText('45°')
      await expect(p.getByLabel('Field of view', { exact: true })).toHaveValue('72')
      await expect(button(p, 'Dismiss navigation hint')).toBeVisible()
      await p.clock.fastForward(7000)
      await expect(button(p, 'Dismiss navigation hint')).toHaveCount(0)
      await p.clock.fastForward(462)
      // At +7.462 s the head projects near Polaris at 50%, 48% on both screens.
      await p.mouse.click(width / 2, height * 0.48)
      await p.clock.resume()
      const time = p.getByLabel('Flight time', { exact: true })
      await expect(time).toHaveAttribute('aria-valuetext', '08:01:27.462 UTC')
      await expectFlightModel(p, 'empirical')
    },
  )
}

test('the opening is editable and both sky-only and demo visits restore the actual observation', async ({
  page: p,
}) => {
  await p.goto('/')
  await click(p, 'Pause')
  await openObservationSettings(p)
  const dialog = p.getByRole('dialog', { name: 'Observation settings', exact: true })
  await expect(dialog.getByLabel('Start time (UTC)')).toHaveValue('08:01:20')
  await setupTab(p, 'Meteors')
  await expect(dialog.getByLabel('Show Geminid flights')).toBeChecked()
  await expect(dialog.getByLabel('Show entry markers')).not.toBeChecked()
  await expect(dialog.getByLabel('Sky model')).toHaveValue('empirical')
  await click(p, 'Close observation settings', 'Forward 10 seconds')
  await p.keyboard.press('ArrowRight')
  const parked = await utc(p).getAttribute('datetime')
  await openSubject(p, 'Meteors')
  await expect(button(p, 'Natural')).toHaveAttribute('aria-pressed', 'true')
  await expect(button(p, 'Flight paths')).toHaveAttribute('aria-pressed', 'false')
  await click(p, 'Explore', 'Explore the night sky')
  await expect(p.getByRole('dialog')).toHaveCount(0)
  await expect(button(p, 'Leave example')).toBeVisible()
  await expect(button(p, 'Explore')).toContainText('Sky map')
  await expect(button(p, 'Geminids activity')).toHaveCount(0)
  await p.keyboard.press('ArrowDown')
  await expect(p.getByTestId('altitude')).toHaveText('40°')
  await click(p, 'Reset view')
  await expect(p.getByTestId('altitude')).toHaveText('45°')
  await openSubject(p, 'Meteors')
  for (const layer of ['Geminid flights', 'Entry markers'])
    await expect(button(p, layer)).toHaveAttribute('aria-pressed', 'false')
  await openConditions(p)
  await expect(appearance(p)).toHaveValue('natural')
  await click(p, 'Explore', 'Fictional demo')
  await expect(p.getByRole('dialog')).toHaveCount(0)
  await expect(p.getByLabel('Elapsed time')).toBeVisible()
  await expect(button(p, 'Explore')).toContainText('Demo shower')
  await click(p, 'Leave example')
  await expect(utc(p)).toHaveAttribute('datetime', parked!)
  await expect(p.getByTestId('azimuth')).toHaveText('354°')
  await expect(button(p, 'Geminids activity')).toHaveAttribute('aria-expanded', 'false')
  await expect(date(p)).toHaveAttribute('aria-expanded', 'true')
  await expect(button(p, 'Play')).toBeVisible()
  await click(p, 'Reset view')
  await expect(p.getByTestId('azimuth')).toHaveText('349°')
})

test('catalog stars rotate at fractional UTC with both meteor layers off and no opening demo frame', async ({
  page: p,
}) => {
  await freeze(p)
  await p.addInitScript(() => {
    const proto = WebGL2RenderingContext.prototype
    const draw = proto.drawArrays
    const frames: { count: number; rotation: number[]; phase: number }[] = []
    Object.assign(window, { starFrames: frames })
    proto.drawArrays = function (...args) {
      // The five planets are a separate draw, independent of the HIP catalog.
      if (args[0] === this.POINTS && args[2] !== 5) {
        const program = this.getParameter(this.CURRENT_PROGRAM)
        const read = (name: string) => {
          const location = this.getUniformLocation(program, name)
          return location ? this.getUniform(program, location) : null
        }
        frames.push({
          count: args[2],
          rotation: Array.from(read('celestialToWorld') ?? []),
          phase: read('phaseTime'),
        })
      }
      draw.apply(this, args)
    }
  })
  await p.goto('/')
  await expect(utc(p)).toHaveAttribute('datetime', opening)
  await p.keyboard.press('v')
  await expect(button(p, 'Geminids activity')).toHaveCount(0)
  await expect(button(p, 'Explore')).toContainText('Sky map')
  const frames = () =>
    p.evaluate(
      () =>
        (
          window as Window &
            typeof globalThis & {
              starFrames: { count: number; rotation: number[]; phase: number }[]
            }
        ).starFrames,
    )
  for (let i = 0; i < 3; i++) await p.clock.fastForward(250)
  await expect(utc(p)).toHaveAttribute('datetime', opening)
  const samples = await frames()
  expect(samples.length).toBeGreaterThanOrEqual(4)
  expect(samples.every((f) => f.count === 8870 && f.rotation.length === 9)).toBe(true)
  const [first, second, third] = samples.slice(-3)
  expect(second!.rotation).not.toEqual(first!.rotation)
  expect(third!.rotation).not.toEqual(second!.rotation)
  expect(second!.phase).not.toEqual(first!.phase)
  await p.keyboard.press('Space')
  await p.clock.fastForward(20)
  // A paused clock may still finish the survey fade. Advance the browser
  // until that frame has been submitted, then assert complete inactivity.
  await expect
    .poll(async () => {
      await p.clock.fastForward(650)
      return p.getByLabel('Night sky', { exact: true }).getAttribute('data-milky-way')
    })
    .toBe('ready')
  const paused = await frames()
  await p.clock.fastForward(5000)
  expect(await frames()).toEqual(paused)
})

test('star presentation changes the paused sky independently of meteor and observer settings', async ({
  page: p,
}) => {
  await p.goto('/')
  await click(p, 'Pause', 'Rewind 10 seconds')
  await openConditions(p)
  await expect(appearance(p)).toHaveValue('natural')
  await expect(twinkle(p)).toBeChecked()
  await expect(p.getByTestId('zenith-limit')).toHaveText('6.52')
  await waitForSurvey(p)
  const natural = await frame(p)
  await appearance(p).selectOption('detailed')
  const detailed = await frame(p)
  expect(detailed.equals(natural)).toBe(false)
  await twinkle(p).uncheck()
  const steady = await frame(p)
  expect(steady.equals(detailed)).toBe(false)
  await click(p, 'Reset conditions')
  await expect(appearance(p)).toHaveValue('detailed')
  await expect(twinkle(p)).not.toBeChecked()
  await expect(utc(p)).toHaveAttribute('datetime', opening)
  await expect(p.getByTestId('zenith-limit')).toHaveText('6.52')
  await p.getByLabel('Sky brightness preset').selectOption({ label: 'Urban' })
  expect((await frame(p)).equals(steady)).toBe(false)
  await click(p, 'Reset conditions')
  await twinkle(p).check()
  await appearance(p).selectOption('natural')
  expect((await frame(p)).equals(natural)).toBe(true)
  await click(p, 'Forward 10 seconds')
  expect((await frame(p)).equals(natural)).toBe(false)
  await click(p, 'Rewind 10 seconds')
  expect((await frame(p)).equals(natural)).toBe(true)
  await click(p, 'Done')
  await openSubject(p, 'Meteors')
  await expect(button(p, 'Natural')).toHaveAttribute('aria-pressed', 'true')
})

test.describe('compact sky settings', () => {
  test.use({ viewport: { width: 390, height: 844 }, hasTouch: true, reducedMotion: 'reduce' })
  test('twinkling respects reduced motion, an explicit choice and restoration across tools', async ({
    page: p,
  }) => {
    await p.goto('/')
    await button(p, 'Pause').tap()
    await date(p).tap()
    await button(p, 'Atmosphere').tap()
    await button(p, 'Sky conditions').tap()
    await expect(twinkle(p)).not.toBeChecked()
    await p.emulateMedia({ reducedMotion: 'no-preference' })
    await expect(twinkle(p)).toBeChecked()
    await p.emulateMedia({ reducedMotion: 'reduce' })
    await expect(twinkle(p)).not.toBeChecked()
    await twinkle(p).tap()
    await appearance(p).selectOption('detailed')
    await p.setViewportSize({ width: 568, height: 320 })
    await appearance(p).scrollIntoViewIfNeeded()
    await expect(appearance(p)).toBeInViewport({ ratio: 1 })
    await expect(twinkle(p)).toBeChecked()
    await button(p, 'Done').tap()
    await button(p, 'Close sky controls').tap()
    await click(p, 'Explore', 'Inspect a Geminid')
    await click(p, 'Observing conditions')
    await expect(appearance(p)).toHaveValue('detailed')
    await expect(twinkle(p)).toBeChecked()
    await expect(p.getByLabel('Flight time')).toHaveAttribute('aria-valuetext', '08:01:27.711 UTC')
  })
})
