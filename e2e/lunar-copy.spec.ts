import { expect, test, type Page } from '../tools/release/browser'
import { createScenario, openingAt } from '../src/scenarios'
import { reviewSavedSky } from '../src/scenarios/file'
import { guideScenario } from './fixtures/guideScenario'
import { rows } from './fixtures/workspaceRows'

const button = (page: Page, name: string) => page.getByRole('button', { name, exact: true })
const dialog = (page: Page, name: string) => page.getByRole('dialog', { name, exact: true })
const clock = (page: Page) =>
  page.getByLabel('Simulation UTC', { exact: true }).getAttribute('datetime')
const deadline = { timeout: 20000 }
test.use({ reducedMotion: 'reduce' })

test('an eclipse upgrade copies the saved opening and leaves the current sky and original alone', async ({
  page,
}) => {
  test.slow()
  const { sky, presentation } = guideScenario()
  const peak = Date.UTC(2025, 2, 14, 6, 58, 48)
  const legacy = createScenario({
    sky: { ...sky, epochUtcMs: peak },
    presentation: { ...presentation, entries: false, flights: false },
    opening: openingAt(peak, { azimuth: 202.53, altitude: 48.06, fov: 8 }),
  })
  if (!legacy.ok) throw Error(JSON.stringify(legacy.issues))
  expect(legacy.scenario.formatVersion).toBe(1)
  await page.goto('/')
  await button(page, 'Pause').click()
  async function library() {
    await button(page, 'More').click()
    await button(page, 'Library').click()
    await expect(dialog(page, 'Library')).toBeVisible()
  }
  await library()
  await dialog(page, 'Library')
    .locator('input[type=file]')
    .setInputFiles({
      name: 'legacy.emberwane.json',
      mimeType: 'application/json',
      buffer: Buffer.from(JSON.stringify(reviewSavedSky('Legacy', legacy.scenario))),
    })
  await button(page, 'Open sky').click()
  await expect(page.getByRole('dialog')).toHaveCount(0, deadline)
  await button(page, 'Save observation').click()
  const form = dialog(page, 'Save as new')
  await form.getByRole('textbox').fill('Archive')
  await form.getByRole('button', { name: 'Save as new', exact: true }).click()
  await expect(form).toHaveCount(0, deadline)
  const original = (await rows(page)).skies[0]!
  expect(original.scenario.sky.lunarEclipses).toBeUndefined()
  expect(original.scenario.opening).toEqual(legacy.scenario.opening)
  await button(page, 'Forward 10 seconds').click()
  await expect.poll(() => clock(page)).toBe(new Date(peak + 10000).toISOString())
  const held = await clock(page)
  await library()
  async function duplicate(name: string) {
    await button(page, 'Options for ' + name).click()
    await button(page, 'Duplicate').click()
    await expect(dialog(page, 'Duplicate observation')).toBeVisible()
  }
  await duplicate('Archive')
  const checkbox = page.getByRole('checkbox', { name: 'Use eclipse lighting' })
  await expect(checkbox).not.toBeChecked()
  await checkbox.check()
  await expect(page.getByRole('checkbox', { name: 'Use new atmosphere' })).not.toBeChecked()
  await expect(dialog(page, 'Duplicate observation')).toContainText('last saved sky')
  await dialog(page, 'Duplicate observation').getByRole('textbox').fill('Lunar')
  await button(page, 'Save a copy').click()
  await expect(button(page, 'Options for Lunar')).toBeVisible(deadline)
  const data = await rows(page)
  expect(data.skies.find((s) => s.id === original.id)).toEqual(original)
  const upgraded = data.skies.find((s) => s.name === 'Lunar')!
  expect(upgraded.scenario).toEqual({
    ...original.scenario,
    formatVersion: 8,
    sky: { ...original.scenario.sky, lunarEclipses: 1 },
  })
  expect(upgraded.id).not.toBe(original.id)
  expect(data.named.some((checkpoint) => checkpoint.owner === upgraded.id)).toBe(false)
  expect(await clock(page)).toBe(held)
  await duplicate('Lunar')
  await expect(checkbox).toHaveCount(0)
  await button(page, 'Cancel').click()
  await duplicate('Archive')
  await expect(checkbox).not.toBeChecked()
})
