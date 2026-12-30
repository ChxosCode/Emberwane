import { expect, test, type Page } from '../tools/release/browser'
import { openTool } from './tools'
import { observationTitle, openObservationSettings, chooseShower, setupTab } from './setupRoutes'
import { rows, nameSky, openSky } from './fixtures/workspaceRows'

const button = (p: Page, name: string) => p.getByRole('button', { name, exact: true })
const time = (p: Page) => p.getByLabel('Flight time', { exact: true })
const reports = (p: Page) => p.getByRole('group', { name: 'All sky timeline' })
const choices = (p: Page) => p.getByLabel('Candidate by best contrast UTC')
const local = (p: Page) => p.getByLabel('Local entry by UTC')
const modal = (p: Page) => p.locator('dialog.meteor-dialog[open]')
async function click(p: Page, ...names: string[]) {
  for (const name of names) await button(p, name).click()
}
async function replace(p: Page) {
  await p.goto('/')
  await click(p, 'Pause', 'Rewind 10 seconds', 'Geminids activity', 'Inspect featured Geminid')
  await openTool(p, 'Edit experiment')
  const field = p.getByRole('spinbutton', { name: 'Mass', exact: true })
  await field.fill('316')
  await field.press('Enter')
  await click(p, 'Apply to sky')
  await modal(p).getByRole('button', { name: 'Apply to sky' }).click()
  await expect(button(p, 'Watch in sky')).toBeEnabled()
  await click(p, 'Back to observation')
  await expect(p.getByText('23 generated · 1 authored')).toBeVisible()
}
test('a 316 mg replacement supplies measured totals, brightest actions and Find in the original observation', async ({
  page: p,
}) => {
  test.slow()
  await replace(p)
  await expect(p.getByText('24 entries · 150 km radius')).toBeVisible()
  await expect(button(p, 'Inspect featured Geminid')).toHaveCount(0)
  await expect(local(p).locator('option').filter({ hasText: 'Authored Geminid' })).toContainText(
    '316 mg',
  )
  await click(p, 'Brightest geometric peak')
  await expect(time(p)).toHaveAttribute('aria-valuetext', '08:01:27.772 UTC')
  await click(p, 'Back to observation', 'All sky')
  const report = reports(p)
  await expect(report.getByText('All sky · 73 candidates')).toBeVisible()
  await expect(report.getByText('72 generated · 1 authored')).toBeVisible()
  await expect(report.getByTestId('sightings').locator('dd')).toHaveText(['1.57', '1'])
  await expect(report.locator('i.authored.seen')).toHaveCount(1)
  await report.getByText('Detection breakdown').click()
  const table = report.getByRole('table', { name: 'Detections by source' })
  await expect(table.locator('tbody tr').nth(0).locator('td')).toHaveText(['72', '0.59', '0'])
  await expect(table.locator('tbody tr').nth(1).locator('td')).toHaveText(['1', '0.98', '1'])
  await expect(table.locator('tbody tr').nth(2).locator('td')).toHaveText(['73', '1.57', '1'])
  await click(p, 'Brightest received')
  await expect(time(p)).toHaveAttribute('aria-valuetext', '08:01:27.779 UTC')
  await expect(p.getByTestId('received-mag')).toHaveText('−0.77')
  await click(p, 'Back to observation', 'Most detectable')
  await expect(time(p)).toHaveAttribute('aria-valuetext', '08:01:27.776 UTC')
  await click(p, 'Back to observation', 'Local entries', 'Find a meteor')
  await expect(time(p)).toHaveAttribute('aria-valuetext', '08:01:27.776 UTC')
  await click(p, 'Back to observation')
  await expect(button(p, 'Local entries')).toHaveAttribute('aria-pressed', 'true')
  await p.getByLabel('Generated min. mass', { exact: true }).selectOption('1000')
  await expect(p.getByText('0 generated · 1 authored')).toBeVisible()
  await click(p, 'Inspect flight')
  await expect(time(p)).toHaveAttribute('aria-valuetext', '08:01:27.772 UTC')
})
test('a distant meteor moves between peak minutes while the local region remains empty', async ({
  page: p,
}) => {
  test.slow()
  await replace(p)
  await p.getByLabel('Generated min. mass', { exact: true }).selectOption('1000')
  await click(p, 'Explore', 'Authored meteors', 'Edit timing and location')
  await modal(p).getByLabel('Time (UTC)', { exact: true }).fill('08:02:19.500')
  await click(p, 'Location')
  await modal(p).getByLabel('Entry location').selectOption('direction')
  await modal(p).getByLabel('Bearing (°)').fill('0')
  await modal(p).getByLabel('Ground distance (km)').fill('300')
  await expect(modal(p)).toContainText('Outside 150 km')
  await expect(modal(p).getByText('All-sky candidate').locator('+ dd')).toHaveText('Yes')
  await click(p, 'Apply changes', 'Close meteor dialog')
  await expect(local(p)).toHaveCount(0)
  await click(p, 'All sky')
  await expect(reports(p).getByText('2 generated · 0 authored')).toBeVisible()
  // Both generated candidates occur before the new cursor. Cross the minute boundary.
  for (let i = 0; i < 5; i++) await click(p, 'Forward 10 seconds')
  await click(p, 'Next candidate')
  await expect(time(p)).toHaveAttribute('aria-valuetext', '08:02:20.729 UTC')
  await click(p, 'Back to observation', 'Next minute')
  await expect(reports(p).getByText('2 generated · 1 authored')).toBeVisible()
  await expect(choices(p).locator('option').nth(1)).toContainText('Authored Geminid')
  await expect(reports(p).getByTestId('sightings').locator('dd')).toHaveText(['0.61', '0'])
  await p.setViewportSize({ width: 390, height: 844 })
  await reports(p).getByText('Detection breakdown').click()
  await expect(reports(p).getByRole('table')).toBeVisible()
  await p.setViewportSize({ width: 568, height: 320 })
  await expect(reports(p).getByRole('table')).toBeVisible()
  await click(p, 'Brightest received')
  await expect(time(p)).toHaveAttribute('aria-valuetext', '08:02:20.730 UTC')
})

test('identical copies keep separate picks and chronological neighbors after reopening', async ({
  page: p,
}) => {
  test.slow()
  await replace(p)
  await p.getByLabel('Generated min. mass', { exact: true }).selectOption('1000')
  await click(p, 'Explore', 'Authored meteors')
  for (const n of [2, 3]) {
    const parent = modal(p).getByRole('article').filter({ hasText: 'Replacement' })
    await parent.getByRole('button', { name: 'More' }).click()
    await parent.getByRole('button', { name: 'Duplicate' }).click()
    await modal(p).getByRole('button', { name: '-5 s' }).click()
    await modal(p).getByRole('button', { name: 'Add duplicate' }).click()
    await expect(modal(p).getByRole('article')).toHaveCount(n)
  }
  await click(p, 'Close meteor dialog', 'Explore', 'Save current sky')
  await nameSky(p, 'Three copies')
  const ids = (await rows(p)).skies[0]!.scenario.meteors!.map((m) => m.id)
  expect(ids.length).toBe(3)
  await p.reload()
  await click(p, 'Pause')
  await openSky(p, 'Three copies')
  if ((await button(p, 'Geminids activity').getAttribute('aria-expanded')) === 'false')
    await click(p, 'Geminids activity')
  const entries = local(p).locator('option').filter({ hasText: 'Authored' })
  await expect(entries).toHaveCount(3)
  await expect(entries.nth(1)).toContainText('2 of 3')
  await local(p).selectOption(ids[1]!)
  await click(p, 'Inspect chosen entry')
  await expect(p.getByText('Entry 2 / 3')).toBeVisible()
  await click(p, 'Next entry')
  await expect(p.getByText('Entry 3 / 3')).toBeVisible()
  await click(p, 'Back to observation', 'All sky')
  await expect(choices(p).locator('option').filter({ hasText: 'Authored' })).toHaveCount(3)
  await choices(p).selectOption(ids[1]!)
  await click(p, 'Inspect chosen candidate')
  await expect(button(p, 'Previous candidate')).toBeEnabled()
  await click(p, 'Previous candidate')
  await expect(p.getByText('Authored Geminid 1 of 3', { exact: true })).toBeVisible()
  await click(p, 'Next candidate')
  await expect(p.getByText('Authored Geminid 2 of 3', { exact: true })).toBeVisible()
})

test('a marker in an out-of-season shower opens the applied entry, then the same flight from search', async ({
  page: p,
}) => {
  test.slow()
  await replace(p)
  await openObservationSettings(p)
  const settings = p.getByRole('dialog', { name: 'Observation settings' })
  await chooseShower(p, 'PER')
  await expect(settings).toContainText('No generated Perseids at this start.')
  await expect(settings).toContainText('Authored meteors keep their schedules.')
  await setupTab(p, 'Meteors')
  await settings.getByRole('checkbox', { name: 'Show entry markers' }).check()
  await click(p, 'Restart observation', 'Discard and continue')
  await expect(settings).toHaveCount(0)
  await expect(observationTitle(p)).toHaveAccessibleDescription(
    /No generated meteors now.*Authored meteors/,
  )
  await click(p, 'Perseids activity')
  await expect(
    p.getByText(/The Perseids are out of season. This sky contains authored meteors/),
  ).toBeVisible()
  await expect(p.getByText('0 generated · 1 authored')).toBeVisible()
  await click(p, 'Forward 10 seconds')
  const marker = p.getByRole('button', { name: /Inspect entry at .*Authored Geminid/ })
  await expect(marker).toBeVisible()
  await marker.click()
  await expect(p.getByText(/Authored Geminid · Replacement · Applied Thermal trial/)).toBeVisible()
  await expect(p.getByText('316 mg', { exact: true })).toBeVisible()
  await click(p, 'View flight')
  await expect(time(p)).toHaveAttribute('aria-valuetext', '08:01:27.772 UTC')
  await click(p, 'Back to observation')
  const overview = button(p, 'Activity overview')
  if (await overview.isVisible()) await overview.click()
  await click(p, 'Rewind 10 seconds', 'All sky')
  await expect(reports(p).getByText('0 generated · 1 authored')).toBeVisible()
  await expect(choices(p).locator('option').last()).toContainText('Authored Geminid')
  await click(p, 'Next reference sighting')
  await expect(time(p)).toHaveAttribute('aria-valuetext', '08:01:27.776 UTC')
  await expect(p.getByText('Authored Geminid', { exact: true })).toBeVisible()
})
test('navigation speed suspends authored drawing but preserves Empirical sighting totals', async ({
  page: p,
}) => {
  test.slow()
  await replace(p)
  await click(p, 'All sky')
  const results = reports(p).getByTestId('sightings').locator('dd')
  await expect(results).toHaveText(['1.57', '1'])
  await p.getByLabel('Playback speed', { exact: true }).selectOption('2')
  await click(p, 'Play')
  await expect(p.getByText(/Authored flights are hidden/)).toBeVisible()
  await expect(results).toHaveText(['1.57', '1'])
  await click(p, 'Brightest received')
  await expect(button(p, 'Play')).toBeVisible()
  await expect(time(p)).toHaveAttribute('aria-valuetext', '08:01:27.779 UTC')
})
test('numerical light and fragment choices leave an authored trial independent of the surrounding model', async ({
  page: p,
}) => {
  test.slow()
  await replace(p)
  await p.getByLabel('Generated min. mass', { exact: true }).selectOption('10')
  for (const model of ['classical', 'thermal']) {
    await p.getByLabel('Sky model', { exact: true }).selectOption(model)
    await click(p, 'Brightest geometric peak')
    await expect(time(p)).toHaveAttribute('aria-valuetext', '08:01:27.772 UTC')
    await click(p, 'Back to observation', 'All sky')
    await expect(choices(p).locator('option').filter({ hasText: 'Authored Geminid' })).toHaveCount(
      1,
      { timeout: 15000 },
    )
    await click(p, 'Brightest received')
    await expect(time(p)).toHaveAttribute('aria-valuetext', '08:01:27.779 UTC')
    await click(p, 'Back to observation', 'Local entries')
  }
})
