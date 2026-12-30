import { test, expect, type Page } from '../tools/release/browser'
import { nameSky, openSky as openSaved, rows } from './fixtures/workspaceRows'
import { openSky } from './observationRoutes'
import { observationTitle, openObservationSettings, chooseShower } from './setupRoutes'
import { scanAccessibility } from '../tools/release/accessibility'

const button = (p: Page, name: string) => p.getByRole('button', { name, exact: true })
const starter = (p: Page) => p.getByRole('group', { name: 'First authored meteor' })
const meteorDialog = (p: Page) => p.locator('dialog.meteor-dialog[open]')
async function click(p: Page, ...names: string[]) {
  for (const n of names) await button(p, n).click()
}
async function begin(p: Page) {
  await p.goto('/')
  await click(p, 'Pause')
}
test.use({ viewport: { width: 1366, height: 768 }, reducedMotion: 'reduce' })

test('empty Meteors opens an editable current-sky flight, distinct from its saved sky and private work', async ({
  page: p,
}) => {
  test.slow()
  await begin(p)
  await click(p, 'Scenario overview', 'Go to Meteors')
  await expect(starter(p)).toContainText('Apply to sky')
  await button(p, 'Inspect featured meteor').press('Enter')
  await expect(p.getByLabel('Flight time', { exact: true })).toHaveAttribute(
    'aria-valuetext',
    '08:01:27.462 UTC',
  )
  await click(p, 'Edit experiment', '316', 'Apply to sky')
  await meteorDialog(p).getByRole('button', { name: 'Apply to sky', exact: true }).click()
  await expect(meteorDialog(p)).toHaveCount(0)
  await click(p, 'Save underlying sky')
  await nameSky(p, 'First meteor')
  const mass = p.getByRole('spinbutton', { name: 'Mass', exact: true })
  await mass.fill('710')
  await mass.press('Enter')
  await expect
    .poll(async () => (await rows(p)).named[0]?.snapshot.investigation?.flight.trial?.massMg)
    .toBe(710)
  await p.reload()
  await click(p, 'Pause')
  await openSaved(p, 'First meteor')
  await click(p, 'Explore', 'Authored meteors')
  await expect(meteorDialog(p)).toContainText('316 mg')
  await expect(starter(p)).toHaveCount(0)
  await p.reload()
  await click(p, 'Pause', 'Explore', 'My scenarios', 'Resume Flight · First meteor')
  await expect(mass).toHaveValue('710')
  await expect(button(p, 'Update meteor')).toBeEnabled()
  expect((await rows(p)).skies[0]?.scenario.meteors?.[0]?.experiment.massMg).toBe(316)
})

test('the current composition routes to a local meteor without entering an example', async ({
  page: p,
}) => {
  await begin(p)
  await openObservationSettings(p)
  await click(p, 'Restart observation')
  await openSky(p)
  await click(p, 'View all')
  await expect(starter(p)).toContainText('No authored meteors')
  await click(p, 'Inspect local meteor', 'Edit experiment')
  await expect(button(p, 'Start Thermal trial')).toBeEnabled()
  await expect(button(p, 'Back to observation')).toBeVisible()
})

test('a parked observation draft survives canceling the inspection handoff', async ({
  page: p,
}) => {
  await begin(p)
  await openObservationSettings(p)
  const lat = p.getByLabel('Latitude (°)', { exact: true })
  await lat.fill('88')
  await click(p, 'Go to Scenario', 'Inspect featured meteor')
  await expect(button(p, 'Keep editing')).toBeFocused()
  await click(p, 'Keep editing', 'Go to Observation')
  await expect(lat).toHaveValue('88')
  await click(p, 'Go to Meteors', 'Inspect featured meteor', 'Discard edit')
  await expect(button(p, 'Edit experiment')).toBeVisible()
})

test('off-season and disabled skies explain the prerequisites, and practice stays in an example', async ({
  page: p,
}) => {
  await begin(p)
  await p.keyboard.press('v')
  await click(p, 'Scenario overview')
  await expect(starter(p)).toContainText('flights are off')
  await expect(button(p, 'Inspect featured meteor')).toHaveCount(0)
  await click(p, 'Close scenario')
  await p.keyboard.press('v')
  await openObservationSettings(p)
  await chooseShower(p, 'PER')
  await click(p, 'Restart observation')
  await p.setViewportSize({ width: 390, height: 844 })
  await click(p, 'More', 'Scenario', 'Go to Meteors')
  await expect(starter(p)).toContainText('out of season')
  await expect(button(p, 'Try a temporary example')).toBeInViewport()
  await scanAccessibility(p, 'First meteor unavailable in the current sky')
  await click(p, 'Try a temporary example', 'Edit experiment', '316', 'Apply to sky')
  const apply = meteorDialog(p).getByRole('button', { name: 'Apply to sky', exact: true })
  await expect(apply).toHaveAccessibleDescription('This example only')
  await expect(meteorDialog(p).getByText('This example only')).toBeInViewport()
  await meteorDialog(p).getByRole('button', { name: 'Apply to sky', exact: true }).click()
  await expect(meteorDialog(p)).toHaveCount(0)
  await click(p, 'More', 'Leave example')
  await expect(p.getByRole('dialog', { name: 'Unsaved sky' })).toBeVisible()
  await click(p, 'Discard and continue')
  await expect(observationTitle(p)).toContainText('Perseids')
  await click(p, 'More', 'Scenario', 'Go to Meteors')
  await expect(starter(p)).toContainText('out of season')
})

test('a quiet local minute opens the existing search without starting it', async ({ page: p }) => {
  await begin(p)
  await openObservationSettings(p)
  await p.getByLabel('Start time (UTC)', { exact: true }).fill('08:00:00')
  await click(p, 'Meteors')
  await p.getByText('Advanced shower settings', { exact: true }).click()
  await p
    .getByRole('dialog', { name: 'Observation settings' })
    .getByLabel('Min. mass', { exact: true })
    .selectOption('1000')
  await click(p, 'Restart observation', 'Scenario overview')
  await expect(starter(p)).toContainText('No local entries this minute.')
  await starter(p).getByRole('button', { name: 'Meteor activity' }).click()
  await expect(button(p, 'Find a meteor')).toBeVisible()
  await expect(button(p, 'Cancel search')).toHaveCount(0)
  await expect(button(p, 'Play')).toBeVisible()
})
