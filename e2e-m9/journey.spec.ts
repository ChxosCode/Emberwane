import { chooseShower } from '../e2e/setupRoutes'
import { readFile } from 'node:fs/promises'
import { expect, test, type Page } from '../tools/release/browser'
import { scanAccessibility } from '../tools/release/accessibility'
import { click, readings, resume, start } from '../e2e-durability/profile'
import { nameSky, openSky, rows, shareButton } from '../e2e/fixtures/workspaceRows'
import { openTool, waitForSurvey } from '../e2e/tools'

const button = (p: Page, name: string) => p.getByRole('button', { name, exact: true })
const field = (p: Page, name: string) => p.getByLabel(name, { exact: true })
const mass = (p: Page) => p.getByRole('spinbutton', { name: 'Mass', exact: true })
const entries = 'Local entry by UTC'
const candidates = 'Candidate by best contrast UTC'
const title = 'Lights over Chicago'
const opening = { kind: 'relative', offsetMs: expect.closeTo(4033, 8) }
const crossing = Date.parse('2026-12-14T08:01:26.533Z')

async function evidence(p: Page, name: string) {
  await test.info().attach(name, { body: await p.screenshot(), contentType: 'image/png' })
}
async function trial(p: Page, value: string) {
  await openTool(p, 'Edit experiment')
  await mass(p).fill(value)
  await mass(p).press('Enter')
  await expect(button(p, 'Loop experiment')).toBeEnabled()
}
async function activity(p: Page, shower = 'Geminids') {
  const toggle = button(p, shower + ' activity')
  if ((await toggle.getAttribute('aria-expanded')) === 'false') await toggle.click()
  await click(p, 'Local entries')
}

// Create both lights using the visitor's controls. This catches drift between
// the authored fixtures, observation settings and the actual composition flow.
async function compose(p: Page) {
  await start(p)
  await waitForSurvey(p)
  await activity(p)
  await click(p, 'Inspect featured Geminid')
  await trial(p, '1000000')
  await click(p, 'Apply to sky')
  await p.getByRole('dialog').getByRole('button', { name: 'Apply to sky' }).click()
  await expect(button(p, 'Watch in sky')).toBeEnabled()
  await click(p, 'Back to observation', 'Explore', 'Authored meteors')
  await p.getByRole('article').getByRole('button', { name: 'More', exact: true }).click()
  await click(p, 'Duplicate')
  await p.getByRole('button', { name: 'From start', exact: true }).click()
  await field(p, 'Seconds from observation start').fill('6.533')
  await click(p, 'Location')
  await p.getByRole('combobox', { name: 'Entry location' }).selectOption('direction')
  await field(p, 'Bearing (°)').fill('180')
  await field(p, 'Ground distance (km)').fill('105')
  await click(p, 'Add duplicate')
  await expect(p.getByRole('article')).toHaveCount(2)
  await click(p, 'Close meteor dialog', 'Explore')
  await p.getByRole('dialog').getByRole('button', { name: 'Aurora', exact: true }).press('Enter')
  await field(p, 'Aurora preset').selectOption('creative')
  const seed = field(p, 'Aurora seed')
  await seed.fill('150')
  await seed.press('Enter')
  await click(p, 'Close sky controls', 'Explore', 'Scenario')
  const dialog = p.getByRole('dialog', { name: 'Scenario', exact: true })
  await click(p, 'All 2')
  await expect(dialog.getByRole('article')).toHaveCount(2)
  await dialog.getByRole('button', { name: 'Edit opening' }).press('Enter')
  await click(p, 'From start')
  await field(p, 'Seconds from start').fill('4.033')
  await expect(button(p, 'Play preview')).toBeEnabled()
  await button(p, 'Preview peak').first().press('Enter')
  await expect(field(p, 'Preview position')).not.toHaveValue('0')
  await expect(
    dialog.getByRole('group', { name: 'Event sequence' }).getByRole('button', { name: /^Go to / }),
  ).toHaveCount(2)
  await evidence(p, 'Twins at peak')
  await click(p, 'Apply opening', 'Save current sky')
  await nameSky(p, title)
  const saved = (await rows(p)).skies[0]!
  expect(saved.scenario).toMatchObject({
    formatVersion: 4,
    sky: { shower: { id: 'GEM' }, seed: 837294 },
    opening: { time: opening, rate: 1, autoplay: false },
    aurora: {
      preset: 'creative',
      seed: 150,
      enabled: true,
      coverage: 0.7,
      brightness: 0.9,
      placement: { kind: 'creative' },
    },
  })
  const pair = saved.scenario.meteors!
  expect(pair).toHaveLength(2)
  expect(pair[0]!.id).not.toBe(pair[1]!.id)
  expect(pair[0]!.source).toEqual(pair[1]!.source)
  expect(pair.every((m) => m.experiment.massMg === 1000000)).toBe(true)
  expect(pair.find((m) => m.role === 'replacement')?.time).toEqual({
    kind: 'absolute',
    utcMs: crossing,
  })
  expect(pair.find((m) => m.role === 'addition')?.time).toEqual({
    kind: 'relative',
    offsetMs: 6533,
  })
  return saved
}

test('Compose and share twin Geminids while preserving a private study', async ({ page: p }) => {
  const saved = await compose(p)
  await activity(p)
  const separate = await field(p, entries)
    .locator('option[value^="GEM."]')
    .first()
    .getAttribute('value')
  expect(separate).not.toBe(saved.scenario.meteors![0]!.source.id)
  await field(p, entries).selectOption(separate!)
  await click(p, 'Inspect chosen entry')
  await trial(p, '741')
  await button(p, 'Play').focus()
  const study = await readings(p)
  expect(study).toMatchObject({ Entry: separate, 'Experiment calculation': 'Ready' })
  await expect
    .poll(async () => (await rows(p)).named[0])
    .toMatchObject({
      version: 5,
      snapshot: {
        kind: 'flight',
        investigation: { flight: { entry: { id: separate }, trial: { massMg: 741 } } },
        scenario: { meteors: saved.scenario.meteors, aurora: saved.scenario.aurora },
      },
    })
  // An export from the library after a reload must leave this private Flight
  // untouched, even though its meteor never appears in the public sequence.
  await start(p)
  await click(p, 'Explore', 'My scenarios')
  await shareButton(p, title).click()
  await expect(button(p, 'Download file')).toHaveAccessibleDescription(/exact aurora anchor/)
  await field(p, 'Scenario title').fill('A public night')
  const pending = p.waitForEvent('download')
  await click(p, 'Download file')
  const file = await pending
  expect(JSON.parse(await readFile(await file.path(), 'utf8'))).toEqual({
    type: 'emberwane-scenario',
    fileVersion: 4,
    title: 'A public night',
    scenario: saved.scenario,
  })
  await start(p)
  await resume(p, 'Flight', title)
  await expect(mass(p)).toHaveValue('741')
  await expect(button(p, 'Loop experiment')).toBeEnabled()
  await expect(button(p, 'Play')).toBeVisible()
  await button(p, 'Play').focus()
  expect(await readings(p)).toEqual(study)
  expect((await rows(p)).skies).toEqual([saved])
})

test('Authored identities survive a new seed, shower and observation start', async ({
  page: p,
}) => {
  const saved = await compose(p)
  const pair = saved.scenario.meteors!
  const ids = pair.map((m) => m.id).sort()
  const check = async (label: string) => {
    const options = field(p, label).locator('option[value^="authored:"]')
    await expect(options).toHaveCount(2)
    expect(
      await options.evaluateAll((rows) => rows.map((el) => el.getAttribute('value')).sort()),
    ).toEqual(ids)
    await expect(field(p, label).locator('option[value="' + pair[0]!.source.id + '"]')).toHaveCount(
      0,
    )
  }
  const verify = async (generated: number, allSky: number) => {
    await expect(p.getByText(generated + ' generated · 2 authored')).toBeVisible()
    await check(entries)
    await click(p, 'All sky')
    await expect(p.getByText(allSky + ' generated · 2 authored')).toBeVisible()
    await check(candidates)
    await click(p, 'Local entries')
  }
  await activity(p)
  // The live Creative storm defaults introduced in 8bac802 leave 72
  // generated candidates. The earlier reference preset yielded 69.
  const generatedWithStorm = 72
  await verify(23, generatedWithStorm)
  const seed = field(p, 'Simulation seed')
  await seed.fill('37')
  await seed.press('Enter')
  await expect(field(p, entries).locator('option[value^="GEM.1.v1.37."]').first()).toHaveCount(1)
  await check(entries)
  await seed.fill('837294')
  await seed.press('Enter')
  await verify(23, generatedWithStorm)

  async function change(shower: 'GEM' | 'PER', startTime: string) {
    await click(p, 'Explore', 'Scenario')
    await p
      .getByRole('dialog')
      .getByRole('button', { name: /Observation settings/ })
      .click()
    const settings = p.getByRole('dialog', { name: 'Observation settings' })
    await expect(settings.getByLabel('Keep scenario opening')).toBeChecked()
    await chooseShower(p, shower)
    await settings.getByLabel('Start time (UTC)').fill(startTime)
    await click(p, 'Restart observation')
    await expect(settings).toHaveCount(0)
    await activity(p, shower === 'PER' ? 'Perseids' : 'Geminids')
  }
  await change('PER', '08:01:20')
  await verify(0, 0)
  await click(p, 'Explore', 'Save current sky')
  await nameSky(p, 'Perseids')
  await change('GEM', '08:01:20')
  await verify(23, generatedWithStorm)
  await click(p, 'Explore', 'Save current sky')
  await nameSky(p, 'Restored')
  await change('GEM', '08:01:18')
  await check(entries)
  const at = (role: 'replacement' | 'addition') =>
    field(p, entries).locator('option[value="' + pair.find((m) => m.role === role)!.id + '"]')
  await expect(at('replacement')).toContainText('08:01:26.533')
  await expect(at('addition')).toContainText('08:01:24.533')
  await click(p, 'Explore', 'Scenario')
  await expect(p.getByRole('dialog')).toContainText('08:01:22.033 UTC')
  await click(p, 'Save current sky')
  await nameSky(p, 'Variation')
  const results = (await rows(p)).skies
  expect(results.find((s) => s.name === title)).toEqual(saved)
  for (const name of ['Perseids', 'Restored', 'Variation']) {
    expect(results.find((s) => s.name === name)?.scenario).toMatchObject({
      aurora: saved.scenario.aurora,
      // The relative meteor moves earlier in the variation. The ordered
      // pair changes, but both original definitions must survive intact.
      meteors:
        name === 'Variation'
          ? [pair.find((m) => m.role === 'addition'), pair.find((m) => m.role === 'replacement')]
          : pair,
      opening: saved.scenario.opening,
    })
  }
  await openSky(p, title)
  await expect(field(p, 'Simulation UTC')).toHaveAttribute('datetime', '2026-12-14T08:01:24.000Z')
  await activity(p)
  await verify(23, generatedWithStorm)
})

test.describe('compact composition', () => {
  test.use({ viewport: { width: 390, height: 844 }, hasTouch: true, reducedMotion: 'reduce' })
  test('Winter’s Last Light keeps its opening through touch and rotation', async ({ page: p }) => {
    await start(p)
    await button(p, 'Explore').tap()
    await button(p, 'Winter’s Last Light').tap()
    await expect(p.getByRole('dialog')).toHaveCount(0)
    await button(p, 'Pause').tap()
    const cursor = await field(p, 'Simulation UTC').getAttribute('datetime')
    await button(p, 'More').tap()
    await button(p, 'Scenario').tap()
    await button(p, 'All 3').tap()
    const cards = p.getByRole('article')
    await expect(cards).toHaveCount(3)
    await expect(cards.last()).toContainText('Last light')
    await button(p, 'Preview').tap()
    await expect(button(p, 'Play preview')).toBeEnabled()
    const last = p
      .getByRole('group', { name: 'Event sequence' })
      .getByRole('button', { name: /^Go to Last light/ })
    await last.tap()
    await expect(last).toHaveAttribute('aria-pressed', 'true')
    const position = field(p, 'Preview position')
    await expect(position).not.toHaveValue('0')
    const peak = await position.inputValue()
    await scanAccessibility(p, 'Winter peak in portrait')
    await evidence(p, 'Winter portrait')
    await p.setViewportSize({ width: 844, height: 390 })
    await button(p, 'Hide preview controls').tap()
    await expect(button(p, 'Show controls')).toBeInViewport()
    await evidence(p, 'Winter landscape')
    await button(p, 'Show controls').tap()
    await expect(position).toHaveValue(peak)
    await button(p, 'Cancel').tap()
    const dialog = p.getByRole('dialog', { name: 'Scenario', exact: true })
    await expect(dialog).toContainText('08:01:20.000 UTC')
    await expect(dialog).toContainText('0° azimuth · 24° altitude · 72° FOV')
    await button(p, 'Close scenario').tap()
    await expect(field(p, 'Simulation UTC')).toHaveAttribute('datetime', cursor!)
    await expect(button(p, 'Play')).toBeVisible()
    expect((await rows(p)).skies).toEqual([])
  })
})
