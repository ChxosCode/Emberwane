import { observationTitle } from '../e2e/setupRoutes'
import { openActivity } from '../e2e/observationRoutes'
import { allowFault, expect, test, type Page, type Route } from '../tools/release/browser'
import { openTool, waitForSurvey } from '../e2e/tools'

const button = (page: Page, name: string) => page.getByRole('button', { name, exact: true })
const interruption = (page: Page) => page.locator('dialog[data-interruption]')
function fault(page: Page, route: Route, contentType?: string) {
  allowFault(page, route.request().url())
  return route.fulfill(
    contentType ? { status: 200, body: '', contentType } : { status: 404, body: 'Missing file' },
  )
}

for (const [file, contentType] of [
  ['index-*.js', 'text/javascript'],
  ['index-*.css', 'text/css'],
] as const) {
  test('empty ' + file + ' cannot silently open an incomplete application', async ({ page }) => {
    await page.route('**/assets/' + file, (route) => fault(page, route, contentType))
    await page.goto('/')
    await expect(page.getByRole('alert')).toContainText('could not start')
    await expect(button(page, 'Reload')).toBeVisible()
    await expect(page.locator('canvas')).toHaveCount(0)
  })
}

test('an empty module cannot silently open a blank Flight', async ({ page }) => {
  await opening(page)
  await page.route('**/assets/FlightInspector-*.js', (route) =>
    fault(page, route, 'text/javascript'),
  )
  await choose(page, 'Inspect a Geminid')
  await expect(interruption(page)).toContainText('Could not open Flight')
  await interruption(page).getByRole('button', { name: 'Back to observation' }).click()
  await expect(button(page, 'Play')).toBeVisible()
})

// Exercise the links emitted by Vite. Development injects styles through JS.
for (const file of ['index-*.js', 'three-core-*.js', 'index-*.css', 'registry-*.css']) {
  test('startup can recover from a missing ' + file, async ({ page }) => {
    let broken = true
    await page.route('**/assets/' + file, (route) =>
      broken ? fault(page, route) : route.continue(),
    )
    await page.goto('/')
    await expect(page.getByRole('alert')).toContainText('could not start')
    await expect(page.locator('canvas')).toHaveCount(0)
    broken = false
    await button(page, 'Reload').click()
    await expect(button(page, 'Pause')).toBeVisible()
    await expect(button(page, 'Reload')).toHaveCount(0)
  })
}

for (const file of ['index-*.js', 'index-*.css']) {
  test(
    'a slow ' + file + ' can complete even after manual recovery becomes available',
    async ({ page }) => {
      await page.clock.install()
      let release!: () => void
      const gate = new Promise<void>((resolve) => (release = resolve))
      await page.route('**/assets/' + file, async (route) => {
        await gate
        await route.continue()
      })
      await page.goto('/', { waitUntil: 'commit' })
      try {
        await expect(page.getByRole('status')).toContainText('Starting the sky')
        await page.clock.fastForward(8500)
        await expect(page.getByRole('status')).toContainText('longer than usual')
        await expect(button(page, 'Reload')).toBeHidden()
        await page.clock.fastForward(22000)
        await expect(button(page, 'Reload')).toBeVisible()
        await expect(page.locator('canvas')).toHaveCount(0)
      } finally {
        release()
      }
      await expect(button(page, 'Pause')).toBeVisible()
      await expect(button(page, 'Reload')).toHaveCount(0)
    },
  )
}

test.describe('without scripting', () => {
  test.use({ javaScriptEnabled: false })
  test('explains how to enable the simulator', async ({ page }) => {
    await page.goto('/')
    // getByText excludes noscript nodes, including when browsers paint them.
    await expect(page.locator('noscript')).toBeVisible()
    await expect(page.locator('#startup')).toHaveText('Enable JavaScript to run the simulator.', {
      useInnerText: true,
    })
  })
})

async function choose(page: Page, example: string) {
  await button(page, 'Explore').click()
  await button(page, example).click()
}
async function opening(page: Page) {
  await page.goto('/')
  await button(page, 'Pause').click()
  await button(page, 'Rewind 10 seconds').click()
  await expect(page.getByLabel('Simulation UTC')).toHaveAttribute(
    'datetime',
    '2026-12-14T08:01:20.000Z',
  )
}
async function peak(page: Page) {
  await expect(page.getByLabel('Flight time')).toHaveAttribute(
    'aria-valuetext',
    '08:01:27.711 UTC',
    { timeout: 15000 },
  )
}

test('ordinary startup opens no database and fetches no scenario library assets', async ({
  page,
}) => {
  const files: string[] = []
  page.on('request', (request) => {
    const path = new URL(request.url()).pathname
    if (
      /\/assets\/(AuroraPanel|ScenarioPanel|MeteorDialog|ScenarioLibrary|workspace|workspaceRestore)-[\w-]+\.(js|css)$/.test(
        path,
      )
    )
      files.push(path)
  })
  await page.addInitScript(() => {
    IDBFactory.prototype.open = new Proxy(IDBFactory.prototype.open, {
      apply(open, factory, args) {
        document.documentElement.dataset.databaseOpened = 'true'
        return Reflect.apply(open, factory, args)
      },
    })
  })
  await opening(page)
  await waitForSurvey(page)
  const root = page.locator('html')
  await expect(root).not.toHaveAttribute('data-database-opened', 'true')
  expect(files).toEqual([])

  // The first deliberate edit needs only the private store. The dialog and
  // reconstruction code should remain deferred.
  await page.keyboard.press('t')
  await expect(root).toHaveAttribute('data-database-opened', 'true')
  expect(files.some((path) => path.includes('/workspace-') && path.endsWith('.js'))).toBe(true)
  expect(
    files.some((path) => /AuroraPanel|ScenarioPanel|ScenarioLibrary|workspaceRestore/.test(path)),
  ).toBe(false)
  await choose(page, 'My scenarios')
  await expect(button(page, 'Close library')).toBeVisible()
  await expect(root).toHaveAttribute('data-database-opened', 'true')
  expect(files.some((path) => path.includes('/ScenarioLibrary-') && path.endsWith('.js'))).toBe(
    true,
  )
  expect(files.some((path) => path.includes('/workspace-') && path.endsWith('.js'))).toBe(true)
  expect(files.some((path) => path.endsWith('.css'))).toBe(true)
})

test('a temporary library stylesheet failure recovers without losing the held sky', async ({
  page,
}) => {
  await opening(page)
  let broken = true
  await page.route('**/assets/ScenarioLibrary-*.css', (route) =>
    broken ? fault(page, route) : route.continue(),
  )
  await choose(page, 'My scenarios')
  await expect(page.getByRole('alert')).toBeVisible()
  broken = false
  const loaded = page.waitForResponse(
    (response) => /\/ScenarioLibrary-[\w-]+\.css$/.test(response.url()) && response.ok(),
  )
  await button(page, 'Retry').click()
  await loaded
  await button(page, 'Close library').click()
  await expect(button(page, 'Explore')).toBeFocused()
  await expect(page.getByLabel('Simulation UTC')).toHaveAttribute(
    'datetime',
    '2026-12-14T08:01:20.000Z',
  )
  await expect(button(page, 'Play')).toBeVisible()
})

test('a retired library module leaves the original observation accessible without a reload', async ({
  page,
}) => {
  await opening(page)
  await page.keyboard.press('ArrowRight')
  await page.route('**/assets/ScenarioLibrary-*.js', (route) => fault(page, route))
  await choose(page, 'My scenarios')
  await expect(page.getByRole('alert')).toBeVisible()
  await button(page, 'Retry').click()
  await button(page, 'Cancel').click()
  await expect(button(page, 'My scenarios')).toBeFocused()
  await page.keyboard.press('Escape')
  await expect(button(page, 'Explore')).toBeFocused()
  await expect(button(page, 'Play')).toBeVisible()
  await expect(page.getByTestId('azimuth')).toHaveText('354°')
  await expect(page.getByLabel('Simulation UTC')).toHaveAttribute(
    'datetime',
    '2026-12-14T08:01:20.000Z',
  )
})

test('a temporary loss of a shared stylesheet recovers the selected flight', async ({ page }) => {
  let broken = true
  await page.route('**/assets/studyInterpretation-*.css', (route) =>
    broken ? fault(page, route) : route.continue(),
  )
  await opening(page)
  await choose(page, 'Inspect a Geminid')
  const dialog = interruption(page)
  await expect(dialog).toContainText('Could not open Flight')
  await expect(button(page, 'Reload and discard work')).toBeHidden()
  broken = false
  await dialog.getByRole('button', { name: 'Retry' }).click()
  await peak(page)
  await expect(dialog).toBeHidden()
})

for (const [title, file, destination] of [
  ['Inspect a Geminid', 'FlightInspector-*.js', 'Flight'],
  ['Inspect a Geminid', 'studyInterpretation-*.js', 'Flight'],
  ['Inspect a Geminid', 'calculationNotice-*.js', 'Flight'],
  ['Follow a persistent train', 'TrainInspector-*.js', 'Train'],
] as const) {
  test(
    'a retired ' + file + ' lets a guided visitor return to their previous sky',
    async ({ page }) => {
      await opening(page)
      await page.keyboard.press('ArrowRight')
      await page.route('**/assets/' + file, (route) => fault(page, route))
      await choose(page, title)
      const dialog = interruption(page)
      await expect(dialog).toContainText('Could not open ' + destination, { timeout: 15000 })
      await expect(dialog.getByRole('button', { name: 'Reload and discard work' })).toBeHidden()
      await dialog.getByRole('button', { name: 'Retry' }).click()
      await expect(dialog).toContainText('updated')
      await expect(dialog).toContainText('discards all experiments')
      await expect(dialog.getByRole('button', { name: 'Reload and discard work' })).toBeVisible()
      await dialog.getByRole('button', { name: 'Back to observation' }).click()
      await expect(page.getByLabel('Simulation UTC')).toHaveAttribute(
        'datetime',
        '2026-12-14T08:01:20.000Z',
      )
      await expect(button(page, 'Leave example')).toHaveCount(0)
      await expect(button(page, 'Play')).toBeVisible()
      await expect(page.getByTestId('azimuth')).toHaveText('354°')
    },
  )
}

for (const [study, action, stylesheet] of [
  ['Recovery', 'Study recovery', 'RecoveryInspector'],
  ['Train', 'Simulate persistent train', 'TrainInspector'],
  ['Train', 'Simulate persistent train', 'StudyTransport'],
] as const) {
  test(
    'missing ' + stylesheet + ' styles when opening ' + study + ' goes back to Flight',
    async ({ page }) => {
      await opening(page)
      await choose(page, 'Inspect a Geminid')
      await peak(page)
      await page.route('**/assets/' + stylesheet + '-*.css', (route) => fault(page, route))
      await button(page, 'Entry').click()
      const flightTime = page.getByLabel('Flight time')
      await expect(flightTime).toHaveAttribute('aria-valuetext', '08:01:26.533 UTC')
      await openTool(page, 'After flight')
      await button(page, action).click()
      const dialog = interruption(page)
      await expect(dialog).toContainText('Could not open ' + study)
      await dialog.getByRole('button', { name: 'Back to flight' }).click()
      await expect(flightTime).toHaveAttribute('aria-valuetext', '08:01:26.533 UTC')
      await expect(button(page, 'Simulate persistent train')).toBeVisible()
      await expect(button(page, 'Study recovery')).toBeVisible()
      await button(page, 'Other exits').click()
      await expect(button(page, 'Leave example')).toBeVisible()
    },
  )
}

test('a failed guided train restores a playing observation and its saved trial', async ({
  page,
}) => {
  await opening(page)
  await observationTitle(page).click()
  await page.getByLabel('Start time (UTC)').fill('08:01:26')
  await button(page, 'Restart observation').click()
  await openActivity(page)
  await button(page, 'Inspect flight').click()
  await button(page, 'Edit experiment').click()
  const mass = page.getByLabel('Mass', { exact: true })
  await mass.fill('321')
  await mass.press('Enter')
  await expect(button(page, 'Loop experiment')).toBeEnabled()
  await button(page, 'Back to observation').click()
  await expect(button(page, 'Restore last experiment')).toBeVisible()
  await page.getByLabel('Playback speed').selectOption('10')
  await button(page, 'Play').click()
  await page.route('**/assets/TrainInspector-*.js', (route) => fault(page, route))
  await choose(page, 'Follow a persistent train')
  const dialog = interruption(page)
  await expect(dialog).toContainText('Could not open Train', { timeout: 15000 })
  await dialog.getByRole('button', { name: 'Back to observation' }).click()
  await button(page, 'Pause').click()
  await expect(page.getByLabel('Playback speed')).toHaveValue('10')
  await button(page, 'Restore last experiment').click()
  await button(page, 'Edit experiment').click()
  await expect(mass).toHaveValue('321')
})

test('a missing Flight entered from Watch retains the example and its separate origin', async ({
  page,
}) => {
  await opening(page)
  await choose(page, 'Watch Perseids')
  await expect(button(page, 'Explore')).toContainText('Perseids')
  await button(page, 'Pause').click()
  await button(page, 'Rewind 10 seconds').click()
  const utc = page.getByLabel('Simulation UTC')
  await expect(utc).toHaveAttribute('datetime', '2026-08-13T08:18:15.000Z')
  await page.route('**/assets/FlightInspector-*.js', (route) => fault(page, route))
  await button(page, 'Perseids activity').click()
  await button(page, 'Inspect featured Perseid').click()
  const dialog = interruption(page)
  await expect(dialog).toContainText('Could not open Flight')
  await dialog.getByRole('button', { name: 'Retry', exact: true }).click()
  await expect(dialog).toContainText('updated')
  await dialog.getByRole('button', { name: 'View example sky', exact: true }).click()
  await expect(utc).toHaveAttribute('datetime', '2026-08-13T08:18:15.000Z')
  await expect(button(page, 'Play')).toBeVisible()
  await button(page, 'Leave example').click()
  await expect(utc).toHaveAttribute('datetime', '2026-12-14T08:01:20.000Z')
})

test('a failed guided Flight names the original demo and returns to its elapsed time', async ({
  page,
}) => {
  await page.goto('/?demo')
  await button(page, 'Pause').click()
  await button(page, 'Rewind 10 seconds').click()
  await button(page, 'Forward 10 seconds').click()
  const elapsed = page.getByLabel('Elapsed time')
  await expect(elapsed).toHaveText('00:00:10')
  await page.route('**/assets/FlightInspector-*.js', (route) => fault(page, route))
  await choose(page, 'Inspect a Perseid')
  const dialog = interruption(page)
  await expect(dialog).toContainText('Could not open Flight')
  await dialog.getByRole('button', { name: 'Back to demo', exact: true }).click()
  await expect(elapsed).toHaveText('00:00:10')
  await expect(button(page, 'Play')).toBeVisible()
  await expect(button(page, 'Leave example')).toHaveCount(0)
})

test('an interrupted tab reloads only on the separate destructive action', async ({ page }) => {
  let navigations = 0
  page.on('framenavigated', (frame) => {
    if (frame === page.mainFrame()) navigations++
  })
  await opening(page)
  await page.route('**/assets/FlightInspector-*.css', (route) => fault(page, route))
  await choose(page, 'Inspect a Geminid')
  const dialog = interruption(page)
  await dialog.getByRole('button', { name: 'Retry' }).click()
  const reload = dialog.getByRole('button', { name: 'Reload and discard work' })
  await expect(reload).toHaveAccessibleDescription(/discards all experiments/)
  expect(navigations).toBe(1)
  await reload.click()
  await expect(button(page, 'Pause')).toBeVisible()
  expect(navigations).toBe(2)
})

test('browsing Explore starts no inspection and a ready meteor waits for the surrounding sky', async ({
  page,
}) => {
  const requests: string[] = []
  page.on('request', (r) => {
    if (/\/(FlightInspector-|physics\.worker-|visibility\.worker-)/.test(r.url()))
      requests.push(r.url())
  })
  // Hold only the calculated peak's coverage. The regular solution must
  // settle independently. Deliver the original worker message unchanged.
  await page.addInitScript(() => {
    Worker.prototype.postMessage = new Proxy(Worker.prototype.postMessage, {
      apply(send, worker: Worker, args) {
        const { job } = args[0]
        if (job?.kind === 'exposure' && job.startMs === Date.UTC(2026, 11, 14, 8, 1, 27)) {
          document.body.dataset.awaitingPeak = 'true'
          window.addEventListener('release-peak', () => Reflect.apply(send, worker, args), {
            once: true,
          })
          return
        }
        return Reflect.apply(send, worker, args)
      },
    })
  })
  await opening(page)
  await button(page, 'Explore').click()
  const choice = button(page, 'Inspect a Geminid')
  await choice.hover()
  await choice.focus()
  await expect(choice).toBeFocused()
  await page.keyboard.press('Escape')
  await expect(button(page, 'Explore')).toBeFocused()
  expect(requests).toEqual([])
  expect(page.workers()).toHaveLength(0)
  await button(page, 'Explore').click()
  await choice.press('Enter')
  await expect(page.locator('body')).toHaveAttribute('data-awaiting-peak', 'true')
  await expect(page.locator('[aria-label="Flight time"]')).toHaveAttribute(
    'aria-valuetext',
    '08:01:27.711 UTC',
  )
  const progress = page.locator('dialog[aria-labelledby="loading-title"]')
  await expect(progress).toBeVisible()
  await expect(progress.getByRole('button', { name: 'Leave example' })).toBeEnabled()
  await expect(page.locator('canvas')).toHaveAttribute('aria-busy', 'true')
  await page.evaluate(() => window.dispatchEvent(new Event('release-peak')))
  await expect(progress).toBeHidden({ timeout: 15000 })
  await peak(page)
  await expect(page.locator('canvas')).toHaveAttribute('aria-busy', 'false')
  await expect(button(page, 'Play')).toBeEnabled()
})
