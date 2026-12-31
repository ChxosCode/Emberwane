import { expect, test, type Page } from '../tools/release/browser'
import { scenarioFor, scenes, type ScaleScene } from '../tools/visual/apparent/scenes'
import { defaultClouds } from '../src/simulation/clouds/config'
import { cloudBrowser } from './fixtures/cloudWeather'
import { waitForSurvey } from './tools'

cloudBrowser()
test.use({
  viewport: { width: 390, height: 844 },
  screen: { width: 390, height: 844 },
  hasTouch: true,
})
const button = (page: Page, name: string) => page.getByRole('button', { name, exact: true })
const shot = (name: string) => scenes.find((s) => s.id === name)!
async function open(page: Page, scene: ScaleScene) {
  const result = await page.evaluate(
    (s) => window.scenarios.activateScenario(s),
    scenarioFor(scene),
  )
  expect(result.ok).toBe(true)
  await settle(page)
}
function settle(page: Page) {
  return page.evaluate(
    () =>
      new Promise<void>((done) => requestAnimationFrame(() => requestAnimationFrame(() => done()))),
  )
}
async function choose(page: Page, name: string) {
  await button(page, 'Find').click()
  const input = page.getByRole('searchbox', { name: 'Search sky' })
  await input.fill('moon size')
  await input.press('Enter')
  await button(page, name).click()
  await button(page, 'Close sky controls').click()
  await settle(page)
}
test.beforeEach(async ({ page }) => {
  await page.goto('/e2e/fixtures/scenario.html')
  await button(page, 'Pause').click()
  await waitForSurvey(page)
})

// Read the actual displayed pixels instead of querying the controller.
async function core(page: Page, solar = false) {
  const image = await page.screenshot({ clip: { x: 155, y: 337, width: 80, height: 80 } })
  return page.evaluate(
    async ({ png, solar }) => {
      const bytes = Uint8Array.from(atob(png), (v) => v.charCodeAt(0))
      const bitmap = await createImageBitmap(new Blob([bytes], { type: 'image/png' }))
      const context = new OffscreenCanvas(80, 80).getContext('2d')!
      context.drawImage(bitmap, 0, 0, 80, 80)
      bitmap.close()
      const { data } = context.getImageData(0, 0, 80, 80)
      let longest = 0
      for (let y = 0; y < 80; y++) {
        let count = 0
        for (let x = 0; x < 80; x++) {
          const i = (y * 80 + x) * 4
          const bright = solar
            ? Math.min(data[i]!, data[i + 1]!, data[i + 2]!) >= 251
            : data[i]! > 140
          count = bright ? count + 1 : 0
          longest = Math.max(longest, count)
        }
      }
      return longest
    },
    { png: image.toString('base64'), solar },
  )
}

test('the paused full Moon changes width, keeps its true diameter and restores its original image', async ({
  page,
}) => {
  test.slow()
  await open(page, shot('prairie'))
  const before = await page.evaluate(() => window.scenarios.captureScenario())
  await expect.poll(() => core(page)).toBeGreaterThanOrEqual(21)
  expect(await core(page)).toBeLessThanOrEqual(24)
  await page.touchscreen.tap(205, 372)
  const card = page.getByRole('region', { name: 'Selected object' })
  await expect(card).toContainText('Displayed at enhanced scale')
  await button(page, 'Details').click()
  await card.getByText('More measurements').click()
  await expect(card).toContainText('0.539°')
  const choice = card.getByRole('group', { name: 'Sun and Moon scale' })
  await choice.getByRole('button', { name: 'Astronomical' }).tap()
  await expect(card).not.toContainText('Displayed at enhanced scale')
  await expect(card).toContainText('0.539°')
  await button(page, 'Close identification').click()
  await expect.poll(() => core(page)).toBeLessThan(9)
  await choose(page, 'Enhanced')
  await expect.poll(() => core(page)).toBeGreaterThanOrEqual(21)
  expect(await page.evaluate(() => window.scenarios.captureScenario())).toEqual(before)
})

test('a moving cloud attenuates the enlarged Sun and replay reproduces the same view', async ({
  page,
}) => {
  test.slow()
  const solar = shot('daylight')
  const clouds = { ...defaultClouds(), enabled: true, seed: 1, speed: 28 }
  const sceneAt = (second: number) => ({
    ...solar,
    clouds,
    openingUtcMs: solar.openingUtcMs + second * 1000,
  })
  await choose(page, 'Enhanced')
  await open(page, sceneAt(-20))
  const openSpan = await core(page, true)
  expect(openSpan).toBeGreaterThanOrEqual(20)
  expect(openSpan).toBeLessThanOrEqual(26)
  await open(page, sceneAt(10))
  const partial = await core(page, true)
  expect(partial).toBeLessThan(openSpan)
  await open(page, sceneAt(30))
  expect(await core(page, true)).toBe(0)
  await open(page, sceneAt(-20))
  expect(await core(page, true)).toBe(openSpan)
})
