import { setupTab } from './setupRoutes'
import { showModels, expectFlightModel, openTool } from './tools'
import { expect, test, type Page } from '../tools/release/browser'

const button = (p: Page, name: string) => p.getByRole('button', { name, exact: true })
const field = (p: Page, name: string) =>
  p.getByLabel(name, { exact: true }).filter({ visible: true })
const dialog = (p: Page, name: string) => p.getByRole('dialog', { name, exact: true })

async function choose(page: Page, label: string, touch = false) {
  const explore = button(page, 'Explore')
  if (touch) await explore.tap()
  else await explore.click()
  const chooser = dialog(page, 'Explore the sky')
  const choice = chooser.getByRole('button', { name: label, exact: true })
  if (touch) await choice.tap()
  else await choice.click()
  await expect(chooser).toBeHidden()
}

async function demo(page: Page) {
  await page.goto('/?demo')
  await expect(button(page, 'Explore')).toContainText('Demo shower')
  await button(page, 'Pause').click()
}

test.afterEach(async ({ page }) => {
  expect(await page.pageErrors()).toEqual([])
  await expect(page.locator('vite-error-overlay')).toHaveCount(0)
})

test('the demo, 1× Chicago sky and exact seeded Thermal flight share one return path', async ({
  page,
}) => {
  await demo(page)
  const pausedAt = await field(page, 'Elapsed time').innerText()
  await choose(page, 'Watch Geminids')
  await expect(button(page, 'Explore')).toContainText('Geminids')
  await expect(button(page, 'Pause')).toBeVisible()
  await expect(field(page, 'Playback speed')).toHaveValue('1')
  await expect(page.getByTestId('azimuth')).toHaveText('349°')
  await expect(page.getByTestId('altitude')).toHaveText('45°')
  await expect(field(page, 'Field of view')).toHaveValue('72')
  await expect(field(page, 'Simulation UTC')).toHaveAttribute('datetime', /^2026-12-14T08:01:2/)
  await choose(page, 'Inspect a Geminid')
  await expect(page.getByLabel('Flight time', { exact: true })).toHaveAttribute(
    'aria-valuetext',
    '08:01:27.711 UTC',
  )
  await expectFlightModel(page, 'thermal')
  await showModels(page)
  await expect(button(page, 'Compare')).toHaveAttribute('aria-pressed', 'false')
  await expect(page.locator('g[data-curve]')).toHaveCount(1)
  await button(page, 'Other exits').click()
  await button(page, 'Leave example').click()
  await expect(button(page, 'Explore')).toContainText('Demo shower')
  await expect(field(page, 'Elapsed time')).toHaveText(pausedAt)
  await expect(button(page, 'Play')).toBeVisible()
})

test('a guided fireball leaves the custom observation and its saved experiment intact', async ({
  page,
}) => {
  await demo(page)
  await choose(page, 'Custom observation')
  await setupTab(page, 'Meteors')
  await expect(field(page, 'Show Geminid flights')).toBeChecked()
  await expect(field(page, 'Show entry markers')).not.toBeChecked()
  await setupTab(page, 'Start')
  await field(page, 'Start time (UTC)').fill('08:01:26')
  await button(page, 'Start observation').click()
  const panel = button(page, 'Geminids activity')
  if ((await panel.getAttribute('aria-expanded')) === 'false') await panel.click()
  const time = await field(page, 'Simulation UTC').getAttribute('datetime')
  await button(page, 'Inspect flight').click()
  await button(page, 'Edit experiment').click()
  const mass = field(page, 'Mass')
  await mass.fill('321')
  await mass.press('Enter')
  await expect(button(page, 'Loop experiment')).toBeEnabled()
  await button(page, 'Back to observation').click()
  await expect(button(page, 'Restore last experiment')).toBeVisible()
  await choose(page, 'Explore a fireball')
  await expect(page.getByLabel('Flight time', { exact: true })).toHaveAttribute(
    'aria-valuetext',
    '08:01:28.297 UTC',
  )
  await expect(page.getByTestId('received-mag')).toHaveText('−9.48')
  const modes = page.getByRole('group', { name: 'Selected meteor color' })
  for (const mode of ['Spectral', 'Classic']) {
    await openTool(page, 'Emission')
    const choice = modes.getByRole('button', { name: mode, exact: true })
    await choice.click()
    await expect(choice).toHaveAttribute('aria-pressed', 'true')
    await expect(page.getByTestId('emission-power')).toHaveText('11.44 MW')
    await expect(page.getByLabel('Flight time', { exact: true })).toHaveAttribute(
      'aria-valuetext',
      '08:01:28.297 UTC',
    )
    await button(page, 'Close panel').click()
    await expect(page.getByTestId('received-mag')).toHaveText('−9.48')
  }
  await openTool(page, 'Illumination')
  await expect(page.getByTestId('flash-power')).toHaveText('11.44 MW')
  await expect(button(page, 'Physical')).toHaveAttribute('aria-pressed', 'true')
  await button(page, 'Other exits').click()
  await button(page, 'Leave example').click()
  await expect(field(page, 'Simulation UTC')).toHaveAttribute('datetime', time!)
  await expect(panel).toHaveAttribute('aria-expanded', 'true')
  await button(page, 'Restore last experiment').click()
  await expectFlightModel(page, 'experiment')
  await button(page, 'Edit experiment').click()
  await expect(mass).toHaveValue('321')
})

test('a pending example can be cancelled and a failed calculation can be retried', async ({
  page,
}) => {
  await page.addInitScript(() => {
    let count = 0
    Worker.prototype.postMessage = new Proxy(Worker.prototype.postMessage, {
      apply(send, worker: Worker, args) {
        const job = args[0]
        if (job?.model === 'thermal' && job.entry) {
          count++
          if (count === 1) return // Hold the first solve until the user leaves.
          if (count === 2) {
            setTimeout(
              () =>
                worker.dispatchEvent(
                  new MessageEvent('message', {
                    data: { serial: job.serial, error: 'Example test failure' },
                  }),
                ),
              10,
            )
            return
          }
        }
        return Reflect.apply(send, worker, args)
      },
    })
  })
  await demo(page)
  const guide = 'Inspect a Geminid'
  const progress = dialog(page, guide)
  await choose(page, guide)
  await progress.getByRole('button', { name: 'Leave example' }).click()
  await expect(button(page, 'Explore')).toContainText('Demo shower')
  await choose(page, guide)
  await expect(progress.getByRole('alert')).toHaveText(/could not be calculated/)
  await progress.getByRole('button', { name: 'Retry' }).click()
  await expect(progress).toBeHidden({ timeout: 12000 })
  await expect(page.getByLabel('Flight time', { exact: true })).toHaveAttribute(
    'aria-valuetext',
    '08:01:27.711 UTC',
  )
  await button(page, 'Other exits').click()
  await button(page, 'Leave example').click()
  await expect(button(page, 'Play')).toBeVisible()
})

test('the guided split stays coincident through a matched tracked exposure', async ({ page }) => {
  await demo(page)
  const parked = await field(page, 'Elapsed time').innerText()
  await choose(page, 'Inspect a split')
  await expect(page.getByTestId('inspection-fov')).toHaveText('1°')
  await expect(page.getByLabel('Flight time', { exact: true })).toHaveAttribute(
    'aria-valuetext',
    '08:01:27.683 UTC',
  )
  await expect(button(page, 'Measure')).toHaveAttribute('aria-pressed', 'true')
  await expect(button(page, 'Clean preview')).toHaveAttribute('aria-pressed', 'true')
  await expect(page.getByText('16 ms · Fixed')).toBeVisible()
  await expect(page.getByTestId('instantDeg')).toHaveText('0.00″')
  await expect(page.getByTestId('exposureDeg')).toHaveText('12.54′')
  // The drawer renders before the background sky worker necessarily finishes.
  // Keyboard shortcuts remain suspended while the native progress dialog is open.
  await expect(dialog(page, 'Inspect a split')).toBeHidden({ timeout: 12000 })
  await page.keyboard.press('b')
  await expect(button(page, 'Appearance B')).toHaveAttribute('aria-pressed', 'true')
  await expect(page.getByText('16 ms · Tracked')).toBeVisible()
  await expect(page.getByTestId('exposureDeg')).toHaveText('0.00″')
  await expect(page.getByLabel('Flight time', { exact: true })).toHaveAttribute(
    'aria-valuetext',
    '08:01:27.683 UTC',
  )
  await button(page, 'Appearance A').click()
  await expect(page.getByTestId('exposureDeg')).toHaveText('12.54′')
  await button(page, 'Other exits').click()
  await button(page, 'Leave example').click()
  await expect(field(page, 'Elapsed time')).toHaveText(parked)
})

for (const viewport of [
  { width: 390, height: 844 },
  { width: 844, height: 390 },
]) {
  test.describe('Guided exposure at ' + viewport.width + 'px', () => {
    test.use({ viewport, hasTouch: true, isMobile: true })
    test('a tracked shutter isolates real grain lag without moving the playhead', async ({
      page,
    }) => {
      await demo(page)
      await choose(page, 'Inspect grain lag', true)
      await expect(page.getByTestId('inspection-fov')).toHaveText('1°')
      await expect(page.getByTestId('exposureDeg')).toHaveText('12.54′')
      await expect(page.getByTestId('instantDeg')).toHaveText('3.09′')
      await button(page, 'Appearance B').tap()
      await expect(page.getByTestId('exposureDeg')).toHaveText('3.24′')
      await expect(page.getByText('16 ms · Tracked')).toBeVisible()
      await button(page, 'Appearance A').tap()
      await expect(page.getByTestId('exposureDeg')).toHaveText('12.54′')
      await button(page, 'Close panel').tap()
      await expect(page.getByLabel('Flight time', { exact: true })).toHaveAttribute(
        'aria-valuetext',
        '08:01:27.551 UTC',
      )
      await button(page, 'More').tap()
      await button(page, 'Leave example').tap()
      await expect(button(page, 'Explore')).toContainText('Demo shower')
    })
  })
}

test.describe('compact guided experiments', () => {
  test.use({ viewport: { width: 390, height: 844 }, hasTouch: true })
  test('a guided train starts at +1 minute and the tools stay reachable after returning to flight', async ({
    page,
  }) => {
    await demo(page)
    await choose(page, 'Follow a persistent train', true)
    await expect(page.getByTestId('train-age')).toHaveText('+1:00', { timeout: 12000 })
    await expect(button(page, 'Play train')).toBeVisible()
    await button(page, 'More').tap()
    await expect(button(page, 'Enhanced')).toHaveAttribute('aria-pressed', 'true')
    await page.keyboard.press('Escape')
    await button(page, 'Back to flight').tap()
    await button(page, 'Tools').tap()
    const tools = dialog(page, 'Flight tools')
    await tools.getByRole('button', { name: 'After flight', exact: true }).tap()
    await expect(button(page, 'Resume train')).toBeVisible()
    await expect(button(page, 'Study recovery')).toBeEnabled()
    await button(page, 'More').tap()
    await button(page, 'Leave example').tap()
    await expect(button(page, 'Explore')).toContainText('Demo shower')
  })
})

test('guided Thermal playback, steps and replay keep the peak across the next sky second', async ({
  page,
}) => {
  test.setTimeout(45000)
  const clock = page.getByLabel('Flight time', { exact: true })
  const speed = field(page, 'Playback speed')
  const canvas = page.locator('canvas')
  const peak = async () => {
    await expect(page.locator('dialog[open]')).toHaveCount(0, { timeout: 15000 })
    await expect(clock).toHaveAttribute('aria-valuetext', '08:01:27.711 UTC')
    await expect(canvas).toHaveAttribute('aria-busy', 'false')
  }
  await page.goto('/')
  await button(page, 'Pause').click()
  await button(page, 'Rewind 10 seconds').click()
  for (const rate of ['1', '0.1']) {
    await choose(page, 'Inspect a Geminid')
    await peak()
    await speed.selectOption(rate)
    await button(page, 'Play').click()
    await expect(clock).toHaveAttribute('aria-valuetext', /^08:01:28\./, { timeout: 12000 })
    await expect(canvas).toHaveAttribute('aria-busy', 'false')
    // Jump pauses at the exact peak even when 0.1× is still playing.
    await showModels(page)
    await button(page, 'Jump to thermal emission peak').click()
    await button(page, 'Watch').click()
    await peak()
    await expect(button(page, 'Play')).toBeEnabled()
    await field(page, 'Step size').selectOption('100')
    for (let i = 0; i < 3; i++) await button(page, 'Forward 100 milliseconds').click()
    await expect(clock).toHaveAttribute('aria-valuetext', '08:01:28.011 UTC')
    await button(page, 'Back 100 milliseconds').click()
    await expect(clock).toHaveAttribute('aria-valuetext', '08:01:27.911 UTC')
    await speed.selectOption('0.1')
    await button(page, 'Replay').click()
    await expect(clock).toHaveAttribute('aria-valuetext', /^08:01:26\./)
    await button(page, 'Pause').click()
    await showModels(page)
    await button(page, 'Jump to thermal emission peak').click()
    await button(page, 'Watch').click()
    await peak()
    await button(page, 'Other exits').click()
    await button(page, 'Leave example').click()
    await expect(field(page, 'Simulation UTC')).toHaveAttribute(
      'datetime',
      '2026-12-14T08:01:20.000Z',
    )
  }
})
