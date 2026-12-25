import { expect, test, type Page } from '../tools/release/browser'
import { referenceAurora, type AuroraConfig } from '../src/simulation/aurora/config'
import { createScenario, type Scenario } from '../src/scenarios'
import { scenes, studyScenario } from '../tools/visual/aurora/scenes'
import { openTool, waitForSurvey } from './tools'

const button = (page: Page, name: string) => page.getByRole('button', { name, exact: true })
function sky(id: 'AF11' | 'AU08' | 'AF02', appearance: Partial<AuroraConfig> | null) {
  const s = scenes.find((x) => x.id === id)!
  const { sky, opening, presentation, meteors } = studyScenario(s)
  const result = createScenario({
    sky: { ...sky, conditions: { ...sky.conditions, observerSeed: 9 } },
    presentation,
    opening: {
      ...opening,
      time: { kind: 'absolute', utcMs: s.startUtcMs + s.peakMs },
      ...(id === 'AU08' && { view: { azimuth: 230, altitude: 6, fov: 52 } }),
    },
    ...(meteors && { meteors }),
    ...(appearance && {
      aurora: {
        ...referenceAurora(),
        enabled: true,
        kp: s.kp ?? 3,
        seed: s.seed,
        ...(id === 'AU08' && {
          placement: {
            kind: 'creative' as const,
            anchor: sky.site,
            bearingDeg: 0,
            distanceKm: 122,
          },
        }),
        ...appearance,
      },
    }),
  })
  if (!result.ok) throw Error(JSON.stringify(result.issues))
  return result.scenario
}
async function activate(page: Page, scenario: Scenario) {
  const result = await page.evaluate(async (s) => window.scenarios.activateScenario(s), scenario)
  expect(result).toEqual({ ok: true, scenario })
  await page.evaluate(
    () =>
      new Promise<void>((resolve) =>
        requestAnimationFrame(() => requestAnimationFrame(() => resolve())),
      ),
  )
}
test.use({ viewport: { width: 1280, height: 800 }, reducedMotion: 'reduce' })
test.beforeEach(async ({ page }) => {
  await page.goto('/e2e/fixtures/scenario.html')
  await button(page, 'Pause').click()
  await waitForSurvey(page)
})
test.afterEach(async ({ page }) => {
  expect(await page.pageErrors()).toEqual([])
  expect((await page.consoleMessages()).filter((m) => m.type() === 'error')).toEqual([])
})

test('AF11 whole-flight readings and worker reports agree after changing only the aurora', async ({
  page,
}) => {
  test.slow()
  for (const [seed, chance, outcome, seen] of [
    [61, '6.46%', 'Missed', '0'],
    [311, '9.88%', 'Seen', '1'],
  ] as const) {
    await activate(page, sky('AF11', { seed }))
    const panel = button(page, 'Geminids activity')
    if ((await panel.getAttribute('aria-expanded')) === 'false') await panel.click()
    if (await button(page, 'All sky').isVisible()) await button(page, 'All sky').click()
    await expect(page.getByTestId('sightings').locator('dd').last()).toHaveText(seen, {
      timeout: 10000,
    })
    await button(page, 'Inspect nearest candidate').press('Enter')
    await expect(page.getByTestId('reference')).toHaveText(outcome)
    await expect(page.getByTestId('received-mag')).toHaveText('+4.49')
    await openTool(page, 'Overview')
    await button(page, 'Observation').click()
    await expect(page.getByTestId('aurora-contrast').locator('dd')).toHaveText([chance, '9.88%'])
    await expect(page.getByTestId('received-mag')).toHaveText('+4.49')
    await button(page, 'Back to observation').click()
  }
})

test('AU08 off-camera fireballs preserve an independent aurora response and restore the clear ground', async ({
  page,
}) => {
  await page.keyboard.press('h')
  const read = async (config: Partial<AuroraConfig> | null) => {
    await activate(page, sky('AU08', config))
    return page.screenshot({ clip: { x: 160, y: 675, width: 960, height: 120 } })
  }
  const original = await read(null)
  const lit = await read({})
  expect(lit.equals(original)).toBe(false)
  const blue = await read({ palette: 'custom', primaryColor: '#2244ff' })
  expect(blue.equals(lit)).toBe(false)
  expect((await read({ enabled: false })).equals(original)).toBe(true)
  expect((await read({})).equals(lit)).toBe(true)
})

test('AF02 restores the exact paused view after WebGL context loss', async ({ page }) => {
  test.slow()
  await page.keyboard.press('h')
  await activate(page, sky('AF02', {}))
  const initial = await page.screenshot()
  await page.evaluate(
    () =>
      new Promise<void>((resolve, reject) => {
        const c = document.querySelector<HTMLCanvasElement>('canvas[aria-label="Night sky"]')!
        const ext = c.getContext('webgl2')!.getExtension('WEBGL_lose_context')!
        const limit = setTimeout(() => reject(Error('Context did not recover')), 15000)
        c.addEventListener('webglcontextlost', () => setTimeout(() => ext.restoreContext(), 80), {
          once: true,
        })
        c.addEventListener(
          'webglcontextrestored',
          () => {
            clearTimeout(limit)
            resolve()
          },
          { once: true },
        )
        ext.loseContext()
      }),
  )
  await expect
    .poll(async () => initial.equals(await page.screenshot()), { timeout: 15000 })
    .toBe(true)
})
