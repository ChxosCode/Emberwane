import { readFile } from 'node:fs/promises'
import { expect, test, type Page } from '../tools/release/browser'
import { createScenario, type Scenario } from '../src/scenarios'
import { reviewSavedSky } from '../src/scenarios/file'
import { createMeteor } from '../src/scenarios/meteors'
import { referenceMeteor, valid } from '../src/scenarios/meteors/fixture'
import { defaultAurora } from '../src/simulation/aurora/config'
import { guideScenario } from './fixtures/guideScenario'
import { nameSky, rows } from './fixtures/workspaceRows'
import { waitForSurvey } from './tools'

const guide = guideScenario()
const { sky, presentation, opening } = guide
const { values, epoch } = referenceMeteor()
const meteor = valid(createMeteor(values, epoch)).definition
const anchor = { latitudeDeg: 41.923456789, longitudeDeg: -87.712345678, elevationM: 11.5 }
function scene(enabled: boolean, authored: boolean) {
  const result = createScenario({
    sky,
    presentation,
    opening,
    ...(authored && { meteors: [meteor] }),
    aurora: {
      ...defaultAurora('creative'),
      enabled,
      seed: 912,
      placement: { kind: 'creative', anchor, bearingDeg: 349, distanceKm: 128 },
      motion: 0.75,
      motionOriginUtcMs: sky.epochUtcMs,
      phaseUtcMs: sky.epochUtcMs + 3891.375,
      palette: 'custom',
      primaryColor: '#11b6cc',
    },
  })
  if (!result.ok) throw Error(JSON.stringify(result.issues))
  return result.scenario
}

const button = (page: Page, name: string) => page.getByRole('button', { name, exact: true })
async function click(page: Page, ...names: string[]) {
  for (const name of names) await button(page, name).click()
}
async function auroraPanel(page: Page) {
  await click(page, 'Explore')
  await page.getByRole('dialog').getByRole('button', { name: 'Aurora', exact: true }).click()
}
const activate = (page: Page, scenario: Scenario) =>
  page.evaluate((input) => window.scenarios.activateScenario(input), scenario)
async function capture(page: Page) {
  const value = await page.evaluate(() => window.scenarios.captureScenario())
  if (!value.ok) throw Error(value.message)
  return value.scenario
}
test.use({ viewport: { width: 1280, height: 800 }, reducedMotion: 'reduce' })

test('activating a mixed aurora restores the full definition, rolls back invalid input and clears on v1', async ({
  page,
}) => {
  test.slow()
  await page.goto('/e2e/fixtures/scenario.html')
  await click(page, 'Pause')
  await waitForSurvey(page)
  for (const scenario of [scene(true, true), scene(false, false), guide]) {
    expect(await activate(page, scenario)).toEqual({ ok: true, scenario })
    expect(await capture(page)).toEqual(scenario)
    if (scenario.aurora) {
      const malformed = { ...scenario, aurora: { ...scenario.aurora, seed: -1 } }
      expect((await activate(page, malformed)).ok).toBe(false)
      expect(await capture(page)).toEqual(scenario)
    }
  }
})

test('a creative anchor stays disclosed while off and the saved copy stays separate from resumed edits', async ({
  page,
}) => {
  test.slow()
  await page.goto('/')
  await click(page, 'Pause', 'Rewind 10 seconds', 'Explore', 'My scenarios')
  const scenario = scene(false, false)
  const chooser = page.waitForEvent('filechooser')
  await click(page, 'Open scenario file')
  await (
    await chooser
  ).setFiles({
    name: 'polar.emberwane.json',
    mimeType: 'application/json',
    buffer: Buffer.from(JSON.stringify(reviewSavedSky('Polar', scenario))),
  })
  const disclosure = /exact aurora anchor.*41\.923456789° N.*87\.712345678° W/
  await expect(button(page, 'Open sky')).toHaveAccessibleDescription(disclosure)
  await expect(page.getByRole('dialog')).toContainText('Off, settings included')
  await click(page, 'Open sky', 'Explore', 'Save a copy')
  await nameSky(page, 'Valley')
  const saved = (await rows(page)).skies[0]!
  expect(saved.scenario).toEqual(scenario)
  await auroraPanel(page)
  const panel = page.getByRole('group', { name: 'Aurora controls' })
  const toggle = panel.getByRole('button', { name: 'Aurora', exact: true })
  await expect(toggle).toHaveAttribute('aria-pressed', 'false')
  await toggle.click()
  const seed = panel.getByRole('spinbutton', { name: 'Aurora seed' })
  await expect(seed).toHaveValue('912')
  await seed.fill('987')
  await seed.press('Enter')
  const working = { ...scenario.aurora!, enabled: true, seed: 987 }
  await expect
    .poll(async () => (await rows(page)).named[0]?.snapshot.scenario.aurora, { timeout: 15000 })
    .toEqual(working)
  expect((await rows(page)).named[0]?.version).toBe(4)
  await click(page, 'Back to sky map', 'Explore', 'My scenarios')
  const row = page.getByRole('group', { name: 'Valley', exact: true })
  await expect(row).toContainText('Saved sky · Aurora off')
  await expect(row).toContainText('Working sky · Creative aurora')
  await click(page, 'More actions for Valley', 'Export saved sky')
  await expect(button(page, 'Download file')).toHaveAccessibleDescription(disclosure)
  await expect(page.getByRole('dialog')).toContainText('Your current changes are excluded')
  const download = page.waitForEvent('download')
  await click(page, 'Download file')
  const file = JSON.parse(await readFile(await (await download).path(), 'utf8'))
  expect(file).toEqual(reviewSavedSky('Valley', scenario))
  await page.reload()
  await click(
    page,
    'Pause',
    'Rewind 10 seconds',
    'Explore',
    'My scenarios',
    'Resume Observation · Valley',
  )
  await expect(page.getByRole('dialog')).toHaveCount(0, { timeout: 15000 })
  await auroraPanel(page)
  await expect(toggle).toHaveAttribute('aria-pressed', 'true')
  await expect(seed).toHaveValue('987')
  expect((await rows(page)).skies).toEqual([saved])
})
