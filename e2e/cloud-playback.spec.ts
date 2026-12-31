import { expect, test, type Page } from '../tools/release/browser'
import { createScenario, type Scenario } from '../src/scenarios'
import { defaultClouds } from '../src/simulation/clouds/config'
import { winterSky } from '../src/observer/winterSky'
import { guideScenario } from './fixtures/guideScenario'
import { cloudBrowser } from './fixtures/cloudWeather'
import { openSubject } from './observationRoutes'
import { openTool, waitForSurvey } from './tools'

cloudBrowser()
const button = (p: Page, name: string) => p.getByRole('button', { name, exact: true })
const untilReady = { timeout: 30000 }
function moonlit() {
  const base = guideScenario()
  const result = createScenario({
    sky: { ...base.sky, atmosphere: 2, epochUtcMs: Date.UTC(2024, 11, 14, 8, 6) },
    presentation: {
      ...base.presentation,
      entries: false,
      flights: false,
      paths: false,
      grassMotion: false,
      twinkling: false,
    },
    opening: {
      time: { kind: 'relative', offsetMs: 8000 },
      view: { azimuth: 260, altitude: 24, fov: 67 },
      rate: 1,
      autoplay: false,
    },
    clouds: {
      ...defaultClouds(),
      enabled: true,
      coverage: 44,
      scale: 2.8,
      speed: 28,
      heading: 30,
      development: 44,
      seed: 775,
    },
  })
  if (!result.ok) throw Error(JSON.stringify(result.issues))
  return result.scenario
}

async function open(page: Page, s: Scenario) {
  const outcome = await page.evaluate(async (sky) => window.scenarios.activateScenario(sky), s)
  expect(outcome).toEqual({ ok: true, scenario: s })
  await page.evaluate(
    () =>
      new Promise<void>((resolve) =>
        requestAnimationFrame(() => requestAnimationFrame(() => resolve())),
      ),
  )
}
async function sky(page: Page) {
  return page.locator('canvas[aria-label="Night sky"]').screenshot()
}

// The public sky still exercises the ordinary renderer. Scientific
// workspaces and the original scenario editor belong to local research.
async function start(page: Page, mode: 'observation' | 'research') {
  await page.goto('/e2e/fixtures/scenario.html' + (mode === 'research' ? '?research' : ''))
  await button(page, 'Pause').click()
  await waitForSurvey(page)
}

test('a cloudy opening renders without meteor layers, survives a seek and restores the same frame after WebGL loss', async ({
  page,
}) => {
  test.slow()
  await start(page, 'observation')
  const s = moonlit()
  await page.keyboard.press('h')
  await open(page, s)
  const initial = await sky(page)
  await page.keyboard.press('l')
  await expect.poll(async () => initial.equals(await sky(page))).toBe(false)
  await page.keyboard.press('j')
  await expect.poll(async () => initial.equals(await sky(page)), untilReady).toBe(true)
  await open(page, { ...s, clouds: { ...s.clouds!, enabled: false } })
  expect(initial.equals(await sky(page))).toBe(false)
  await open(page, s)
  expect(initial.equals(await sky(page))).toBe(true)
  await page.evaluate(
    () =>
      new Promise<void>((resolve, reject) => {
        const c = document.querySelector<HTMLCanvasElement>('canvas[aria-label="Night sky"]')!
        const ext = c.getContext('webgl2')!.getExtension('WEBGL_lose_context')!
        const timeout = setTimeout(() => reject(Error('WebGL restore timed out')), 15000)
        c.addEventListener('webglcontextlost', () => setTimeout(() => ext.restoreContext(), 80), {
          once: true,
        })
        c.addEventListener(
          'webglcontextrestored',
          () => {
            clearTimeout(timeout)
            resolve()
          },
          { once: true },
        )
        ext.loseContext()
      }),
  )
  await expect.poll(async () => initial.equals(await sky(page)), untilReady).toBe(true)
})

test('cloudy observations keep the featured trajectory, Flight, Train, Recovery and worker reports available', async ({
  page,
}) => {
  test.slow()
  await start(page, 'research')
  const click = async (...steps: string[]) => {
    for (const step of steps) await button(page, step).click(untilReady)
  }
  await click('Rewind 10 seconds')
  await openSubject(page, 'Atmosphere')
  await page.getByLabel('Clouds', { exact: true }).check(untilReady)
  await expect(page.getByLabel('Cloud preset', { exact: true })).toHaveValue(
    'scattered',
    untilReady,
  )
  await click('Close sky controls', 'Geminids activity', 'Inspect featured Geminid')
  await openTool(page, 'Overview')
  await click('Observation')
  await expect(page.getByText('Through clouds', { exact: true })).toBeVisible()
  await click(
    'Tools',
    'After flight',
    'Use Thermal',
    'Simulate persistent train',
    'First 30 seconds',
    '+2s',
  )
  await expect(page.getByTestId('train-age')).toHaveText('+2.000 s')
  const settings = page.getByRole('region', { name: 'Atmospheric experiment' })
  for (const tab of ['Light', 'Data']) {
    await click(tab)
    await expect(settings.getByText('Scattered', { exact: true })).toBeVisible()
  }
  await expect(page.getByTestId('train-age')).toHaveText('+2.000 s')
  await click(
    'Back to flight',
    'Tools',
    'After flight',
    'Study recovery',
    'Observer B',
    'Adaptation',
    '+1s',
  )
  // Compare the settled history. A checkpoint taken during calculation
  // also retains a fallback observer until the requested solve succeeds.
  await expect(page.getByRole('region', { name: 'Recovery timeline' })).toHaveAttribute(
    'aria-busy',
    'false',
    untilReady,
  )
  const stored = await page.evaluate(() => window.scenarios.captureWorkspace())
  if (!stored.ok) throw Error(stored.message)
  expect(stored.snapshot.scenario.clouds?.enabled).toBe(true)
  await click('Back to flight', 'Back to observation', 'All sky')
  await expect(page.getByTestId('sightings')).toBeVisible(untilReady)

  // A new page must reconstruct the private sky without a resident layer,
  // then return to the exact observer and study time.
  await page.reload()
  await click('Pause')
  const restored = await page.evaluate(
    (snapshot) => window.scenarios.restoreWorkspace(snapshot),
    stored.snapshot,
  )
  expect(restored).toMatchObject({ ok: true })
  await expect(page.getByRole('region', { name: 'Recovery timeline' })).toBeVisible()
  const next = await page.evaluate(() => window.scenarios.captureWorkspace())
  if (!next.ok) throw Error(next.message)
  expect(next.snapshot.scenario.clouds).toEqual(stored.snapshot.scenario.clouds)
  expect(next.snapshot.investigation?.recovery).toEqual(stored.snapshot.investigation?.recovery)
})

test('Mountain Valley, authored meteors, aurora and weather share the held scenario preview', async ({
  page,
}) => {
  test.slow()
  await start(page, 'research')
  const winter = winterSky()
  const s = createScenario({
    sky: winter.sky,
    presentation: winter.presentation,
    opening: { ...winter.opening, autoplay: false },
    aurora: winter.aurora!,
    meteors: winter.meteors!,
    clouds: { ...defaultClouds('sparse'), enabled: true },
  })
  if (!s.ok) throw Error('Winter fixture unavailable')
  await open(page, s.scenario)
  const read = () => page.evaluate(() => window.scenarios.captureScenario())
  const original = await read()
  await button(page, 'Explore').click()
  await button(page, 'Scenario').click()
  await expect(page.getByRole('dialog', { name: 'Scenario', exact: true })).toContainText(
    'Clouds · Sparse',
  )
  await button(page, 'Edit opening').click()
  await button(page, 'Play preview').click({ timeout: 30000 })
  await expect(page.getByRole('slider', { name: 'Preview position' })).not.toHaveValue('0')
  await button(page, 'Pause preview').click()
  await page.keyboard.press('Escape')
  await button(page, 'Close scenario').click()
  await expect.poll(read).toEqual(original)
  await openSubject(page, 'Atmosphere')
  await expect(page.getByLabel('Cloud preset', { exact: true })).toHaveValue('sparse')
})
