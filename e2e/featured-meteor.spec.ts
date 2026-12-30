import { openObservationSettings } from './setupRoutes'
import { expectFlightModel } from './tools'
import { openActivity } from './observationRoutes'
import { expect, test, type Page } from '../tools/release/browser'

const button = (page: Page, name: string) => page.getByRole('button', { name, exact: true })
const featured = (page: Page) => page.getByRole('group', { name: 'Featured meteor', exact: true })
const utc = (page: Page) => page.getByLabel('Simulation UTC')
const clock = (page: Page) => page.getByLabel('Flight time', { exact: true })
const geminid = 'Inspect featured Geminid'
const opening = '2026-12-14T08:01:20.000Z'
test.use({ viewport: { width: 1280, height: 800 }, reducedMotion: 'reduce' })

async function start(page: Page) {
  const epoch = new Date('2026-01-01T00:00:00Z')
  await page.clock.install({ time: epoch })
  await page.clock.pauseAt(new Date(epoch.getTime() + 1000))
  await page.goto('/')
  await expect(utc(page)).toHaveAttribute('datetime', opening)
}

async function click(page: Page, ...names: string[]) {
  for (const name of names) await button(page, name).click()
}

test('the introduction waits for the sky, clears the crossing and teaches navigation once', async ({
  page,
}) => {
  await start(page)
  const intro = page.getByRole('status').filter({ hasText: 'Chicago' })
  const navigation = page.getByRole('status').filter({ hasText: /drag/i })
  await expect(intro).toContainText(/Geminid/)
  await click(page, 'Pause')
  await page.clock.fastForward(12000)
  await expect(intro).toBeVisible()
  await click(page, 'Play')
  await page.clock.fastForward(4000)
  await page.evaluate(() => window.dispatchEvent(new PageTransitionEvent('pagehide')))
  await page.clock.fastForward(12000)
  await page.evaluate(() => window.dispatchEvent(new PageTransitionEvent('pageshow')))
  await page.clock.fastForward(16)
  await expect(utc(page)).toHaveText(/08:01:24/)
  await expect(intro).toBeVisible()
  await page.clock.fastForward(2000)
  await expect(intro).toHaveCount(0)
  await expect(navigation).toHaveCount(0)
  await page.clock.fastForward(1600)
  await expect(featured(page)).toHaveCount(0)
  await page.clock.fastForward(1400)
  await expect(featured(page)).toBeVisible()
  await page.clock.fastForward(8000)
  await expect(featured(page)).toHaveCount(0)
  await expect(navigation).toBeVisible()
  await page.clock.fastForward(4000)
  await expect(navigation).toHaveCount(0)
  await click(page, 'Rewind 10 seconds', 'Rewind 10 seconds')
  await page.clock.fastForward(16)
  await expect(utc(page)).toHaveText(/08:01:21/)
  await expect(intro).toHaveCount(0)
})

test('Last meteor and I recall a faint neighbor while Featured meteor retains the bright entry', async ({
  page,
}) => {
  await start(page)
  // A single jump to +9 s would skip sampling both meteors in the camera.
  await page.clock.fastForward(7462)
  await page.clock.fastForward(375)
  await page.clock.fastForward(63)
  await page.clock.fastForward(1100)
  await expect(featured(page)).toBeVisible()
  await click(page, 'Pause')
  await page.keyboard.press('i')
  await page.clock.resume()
  await expect(clock(page)).toHaveAttribute('aria-valuetext', '08:01:27.837 UTC')
  await expect(page.getByTestId('received-mag')).toHaveText('+6.93')
  await click(page, 'Back to observation', 'Geminids activity', 'Inspect last meteor')
  await expect(clock(page)).toHaveAttribute('aria-valuetext', '08:01:27.837 UTC')
  await click(page, 'Back to observation', 'All sky', geminid)
  await expect(clock(page)).toHaveAttribute('aria-valuetext', '08:01:27.462 UTC')
  await expect(page.getByTestId('received-mag')).toHaveText('+0.82')
  await expectFlightModel(page, 'empirical')
  await click(page, 'Back to observation')
  await expect(utc(page)).toHaveAttribute('datetime', '2026-12-14T08:01:29.000Z')
  await expect(button(page, 'Play')).toBeVisible()
  await expect(button(page, 'All sky')).toHaveAttribute('aria-pressed', 'true')
  await expect(featured(page)).toBeVisible()
})

test('late replay restores framing and speed without replacing an edited experiment', async ({
  page,
}) => {
  await start(page)
  await click(page, 'Dismiss navigation hint')
  await page.clock.fastForward(9000)
  await expect(featured(page)).toHaveCount(0)
  await page.clock.fastForward(60000)
  await click(page, 'Pause')
  await page.keyboard.press('ArrowRight')
  const fov = page.getByLabel('Field of view', { exact: true })
  const rate = page.getByLabel('Playback speed', { exact: true })
  await fov.press('Home')
  await rate.selectOption('60')
  await click(page, 'Geminids activity', geminid)
  await page.clock.resume()
  await expect(clock(page)).toHaveAttribute('aria-valuetext', '08:01:27.462 UTC')
  await click(page, 'Edit experiment')
  const mass = page.getByRole('spinbutton', { name: 'Mass', exact: true })
  await mass.fill('316')
  await mass.press('Enter')
  await expect(button(page, 'Loop experiment')).toBeEnabled()
  await click(page, 'Back to observation')
  await expect(utc(page)).toHaveAttribute('datetime', '2026-12-14T08:02:29.000Z')
  await expect(button(page, 'Play')).toBeVisible()
  await expect(page.getByTestId('azimuth')).toHaveText('354°')
  await expect(fov).toHaveValue('2')
  await expect(rate).toHaveValue('60')
  await expect(button(page, 'Restore last experiment')).toBeVisible()
  await click(page, 'Watch again', 'Pause')
  await expect(button(page, 'Geminids activity')).toHaveAttribute('aria-expanded', 'false')
  await expect(button(page, 'Leave example')).toHaveCount(0)
  await expect(page.getByTestId('azimuth')).toHaveText('349°')
  await expect(page.getByTestId('altitude')).toHaveText('45°')
  await expect(fov).toHaveValue('72')
  await expect(rate).toHaveValue('1')
  await click(page, 'Geminids activity', 'Restore last experiment', 'Edit experiment')
  await expect(mass).toHaveValue('316')
  await expect(button(page, 'Loop experiment')).toBeEnabled()
})

test('featured actions follow compatible settings and never attach to a matching custom sky', async ({
  page,
}) => {
  await page.goto('/')
  await click(page, 'Pause', 'Geminids activity')
  await expect(featured(page)).toBeVisible()
  await page.keyboard.press('h')
  await expect(featured(page)).toHaveCount(0)
  await page.keyboard.press('Escape')
  await expect(featured(page)).toBeVisible()
  for (const [field, changed, original] of [
    ['Min. mass', '1000', '0.2'],
    ['Sky model', 'classical', 'empirical'],
  ] as const) {
    const select = page.getByRole('combobox', { name: field })
    await select.selectOption(changed)
    await expect(featured(page)).toHaveCount(0)
    await select.selectOption(original)
    await expect(featured(page)).toBeVisible()
  }
  const seed = page.getByRole('spinbutton', { name: 'Simulation seed' })
  await seed.fill('37')
  await seed.press('Enter')
  await expect(featured(page)).toHaveCount(0)
  await seed.fill('837294')
  await seed.press('Enter')
  await expect(featured(page)).toBeVisible()
  const speed = page.getByLabel('Playback speed', { exact: true })
  const zoom = page.getByLabel('Field of view', { exact: true })
  await speed.selectOption('10')
  await zoom.press('ArrowLeft')
  const previousZoom = await zoom.inputValue()
  await click(page, 'Forward 10 seconds')
  await openObservationSettings(page)
  const restart = button(page, 'Restart observation')
  await expect(restart).toHaveAccessibleDescription(/08:01:20 UTC/)
  await expect(restart).toHaveAccessibleDescription(/Paused.*1×/)
  await expect(restart).toHaveAccessibleDescription(/Clears featured replay/i)
  await click(page, 'Close observation settings')
  await expect(featured(page)).toBeVisible()
  await expect(speed).toHaveValue('10')
  await expect(utc(page)).not.toHaveAttribute('datetime', '2026-12-14T08:01:20.000Z')
  await openObservationSettings(page)
  await restart.press('Enter')
  await expect(utc(page)).toHaveAttribute('datetime', '2026-12-14T08:01:20.000Z')
  await expect(speed).toHaveValue('1')
  await expect(button(page, 'Play')).toBeVisible()
  await expect(zoom).toHaveValue(previousZoom)
  await expect(page.getByTestId('azimuth')).toHaveText('189°')
  await expect(button(page, 'Geminids activity')).toHaveAttribute('aria-expanded', 'false')
  await openActivity(page)
  await expect(featured(page)).toHaveCount(0)
})

test('hover and keyboard focus keep replay operable beyond its automatic timeout', async ({
  page,
}) => {
  await start(page)
  await page.clock.fastForward(9000)
  const replay = button(page, 'Watch again')
  await replay.hover()
  await page.clock.fastForward(8000)
  await expect(replay).toBeVisible()
  await replay.focus()
  await page.mouse.move(1, 1)
  await page.clock.fastForward(5000)
  await expect(replay).toBeFocused()
  await page.keyboard.press('Enter')
  await page.clock.fastForward(16)
  await expect(utc(page)).toHaveAttribute('datetime', '2026-12-14T08:01:24.000Z')
  await expect(button(page, 'Dismiss navigation hint')).toHaveCount(0)
  await expect(button(page, 'Pause')).toBeVisible()
  await page.keyboard.press('Space')
  await expect(button(page, 'Play')).toBeVisible()
  await expect(page.getByRole('dialog')).toHaveCount(0)
})

test('turning retires pointing tips while hidden controls and dialogs keep the sky clear', async ({
  page,
}) => {
  await start(page)
  const dismiss = button(page, 'Dismiss navigation hint')
  await expect(dismiss).toBeVisible()
  await page.keyboard.press('ArrowLeft')
  await expect(dismiss).toHaveCount(0)
  await page.keyboard.press('h')
  await page.clock.fastForward(9000)
  await expect(featured(page)).toHaveCount(0)
  await page.keyboard.press('Escape')
  await expect(featured(page)).toBeVisible()
  await click(page, 'Help')
  await expect(page.locator('.hint')).toBeHidden()
  await click(page, 'Close help')
  await expect(featured(page)).toBeVisible()
  await page.clock.fastForward(8000)
  await expect(dismiss).toHaveCount(0)
  await click(page, 'Geminids activity', 'Watch again')
  await page.clock.fastForward(16)
  await expect(dismiss).toHaveCount(0)
  await page.clock.fastForward(5000)
  await expect(featured(page)).toBeVisible()
})

test('a failed draw does not advance the introduction past the last presented frame', async ({
  page,
}) => {
  await start(page)
  await page.clock.fastForward(3000)
  await page.evaluate(() => {
    const proto = WebGL2RenderingContext.prototype
    const draw = proto.drawElements
    proto.drawElements = function (...args) {
      proto.drawElements = draw
      throw new Error('Injected draw failure ' + args[0])
    }
  })
  await page.clock.fastForward(3000)
  await expect(page.getByRole('alert')).toContainText('The sky could not be drawn')
  await click(page, 'Retry')
  await expect
    .poll(async () => {
      await page.clock.fastForward(16)
      return utc(page).innerText()
    })
    .toContain('08:01:23')
  await expect(page.getByRole('status').filter({ hasText: 'Chicago' })).toBeVisible()
})

test.describe('Touch', () => {
  test.use({ hasTouch: true })
  test('a retained hint leaves the Moonlit peak visible and selectable in short landscape', async ({
    page,
  }) => {
    await page.setViewportSize({ width: 568, height: 320 })
    await start(page)
    await click(page, 'Explore', 'Moonlit Geminids')
    await page.clock.fastForward(16)
    const dismiss = button(page, 'Dismiss navigation hint')
    await dismiss.focus()
    await page.clock.fastForward(7975)
    await expect(dismiss).toBeFocused()
    // The Moon is the observer's landmark for this crossing.
    expect(await page.evaluate(() => document.elementFromPoint(310, 122)?.tagName)).toBe('CANVAS')
    const head = { x: 255, y: 203 }
    expect(await page.evaluate(({ x, y }) => document.elementFromPoint(x, y)?.tagName, head)).toBe(
      'CANVAS',
    )
    await page.touchscreen.tap(head.x, head.y)
    await page.clock.resume()
    await expect(clock(page)).toHaveAttribute('aria-valuetext', '08:06:07.991 UTC')
  })
  for (const [example, name, peak, width, height] of [
    ['Watch Geminids', geminid, '08:01:27.462 UTC', 320, 568],
    ['Watch Perseids', 'Inspect featured Perseid', '08:18:22.000 UTC', 390, 844],
    ['Moonlit Geminids', geminid, '08:06:07.990 UTC', 568, 320],
    ['Watch Perseids', 'Inspect featured Perseid', '08:18:22.000 UTC', 844, 390],
  ] as const) {
    test(`${example} at ${width} × ${height} keeps the exact flight and original sky reachable`, async ({
      page,
    }) => {
      await page.setViewportSize({ width, height })
      await start(page)
      for (const label of ['Pause', 'Explore', example]) await button(page, label).tap()
      await page.clock.fastForward(16)
      await expect(button(page, 'Pause')).toBeVisible()
      await page.clock.fastForward(8984)
      await expect(featured(page)).toBeInViewport({ ratio: 1 })
      for (const label of ['Watch again', name, 'Pause', 'Rewind 10 seconds']) {
        const control = button(page, label)
        await expect(control).toBeInViewport({ ratio: 1 })
        expect(
          await control.evaluate((el) => {
            const r = el.getBoundingClientRect()
            return (
              r.width >= 44 &&
              r.height >= 44 &&
              el.contains(document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2))
            )
          }),
          label,
        ).toBe(true)
      }
      await button(page, name).tap()
      await page.clock.resume()
      await expect(clock(page)).toHaveAttribute('aria-valuetext', peak)
      await expectFlightModel(page, 'empirical')
      await expect(button(page, 'Play')).toBeVisible()
      const cursor = await clock(page).inputValue()
      // Flight formats whole milliseconds. The Moonlit peak at +901.742 ms
      // after entry displays .990 UTC and rounds to .991 in the observing guide.
      if (example === 'Moonlit Geminids') expect(Number(cursor)).toBeCloseTo(901.742, 3)
      await button(page, 'Emission peak').tap()
      await expect(clock(page)).toHaveValue(cursor)
      for (const label of ['View example sky', 'More', 'Leave example'])
        await button(page, label).tap()
      await expect(utc(page)).toHaveAttribute('datetime', opening)
      await expect(button(page, 'Play')).toBeVisible()
    })
  }
})
