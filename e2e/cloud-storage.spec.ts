import { readFile } from 'node:fs/promises'
import { expect, test, type Page } from '../tools/release/browser'
import { reviewSavedSky } from '../src/scenarios/file'
import { nameSky, rows, shareButton } from './fixtures/workspaceRows'
import { openSubject } from './observationRoutes'
import { waitForSurvey } from './tools'
import { cloudBrowser } from './fixtures/cloudWeather'

const untilReady = { timeout: 15_000 }
async function click(page: Page, ...names: string[]) {
  for (const name of names) await page.getByRole('button', { name, exact: true }).click()
}

cloudBrowser()

test('a saved cloudy opening survives file transfer while Resume work retains a privately disabled cloud bank', async ({
  page,
}) => {
  test.slow()
  const enabled = page.getByLabel('Clouds', { exact: true })
  const preset = page.getByLabel('Cloud preset', { exact: true })
  const dialogs = page.getByRole('dialog')
  const label = 'Passing clouds'
  const begin = async () => {
    // The original scenario and named workspace controls live in the local research shell.
    await page.goto('/?research')
    await click(page, 'Pause', 'Rewind 10 seconds')
    await waitForSurvey(page)
  }

  await begin()
  await openSubject(page, 'Atmosphere')
  await expect(enabled).not.toBeChecked()
  await enabled.click()
  await expect(preset).toHaveValue('scattered', untilReady)
  await preset.selectOption('broken')
  await expect(preset).toHaveValue('broken', untilReady)
  await click(page, 'Close sky controls', 'Explore', 'Save current sky')
  await nameSky(page, label)
  const saved = (await rows(page)).skies[0]!
  expect(saved.scenario).toMatchObject({
    formatVersion: 8,
    sky: { atmosphere: 2, lunarEclipses: 1 },
    clouds: { revision: 1, enabled: true, coverage: 48 },
  })

  await openSubject(page, 'Atmosphere')
  await enabled.click()
  await expect(enabled).not.toBeChecked()
  const parked = { ...saved.scenario.clouds!, enabled: false }
  await expect
    .poll(async () => (await rows(page)).named[0]?.snapshot.scenario.clouds, untilReady)
    .toEqual(parked)
  expect((await rows(page)).named[0]).toMatchObject({
    version: 9,
    snapshot: { scenario: { formatVersion: 8, sky: { atmosphere: 2, lunarEclipses: 1 } } },
  })
  await click(page, 'Close sky controls', 'Explore', 'My scenarios')
  await shareButton(page, label).click()
  await expect(dialogs).toContainText('Your current changes are excluded')
  const download = page.waitForEvent('download')
  await click(page, 'Download file')
  const bytes = await readFile(await (await download).path())
  expect(JSON.parse(bytes.toString('utf8'))).toEqual(reviewSavedSky(label, saved.scenario))

  await begin()
  await click(page, 'Explore', 'My scenarios')
  const chooser = page.waitForEvent('filechooser')
  await click(page, 'Open scenario file')
  await (
    await chooser
  ).setFiles({ name: 'clouds.emberwane.json', mimeType: 'application/json', buffer: bytes })
  await click(page, 'Open sky')
  await expect(dialogs).toHaveCount(0, untilReady)
  await openSubject(page, 'Atmosphere')
  await expect(enabled).toBeChecked()
  await expect(preset).toHaveValue('broken')
  expect((await rows(page)).named[0]?.snapshot.scenario.clouds).toEqual(parked)

  await begin()
  await click(page, 'Explore', 'My scenarios', 'Resume Observation · ' + label)
  await expect(dialogs).toHaveCount(0, untilReady)
  await expect(page.getByRole('button', { name: 'Play', exact: true })).toBeVisible()
  await openSubject(page, 'Atmosphere')
  await expect(enabled).not.toBeChecked()
  await enabled.click()
  await expect(preset).toHaveValue('broken', untilReady)
  await expect(enabled).toBeChecked()
  expect((await rows(page)).skies).toEqual([saved])
})
