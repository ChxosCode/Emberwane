import { openObservationSettings } from './setupRoutes'
import { expect, test, type Page } from '../tools/release/browser'
import { nameSky, rows } from './fixtures/workspaceRows'

const button = (p: Page, name: string) => p.getByRole('button', { name, exact: true })
async function click(p: Page, ...names: string[]) {
  for (const name of names) await button(p, name).click()
}
async function savedSky(p: Page) {
  await p.goto('/')
  await click(p, 'Pause', 'Explore', 'Save current sky')
  await nameSky(p, 'Morning')
  return (await rows(p)).skies[0]!
}
test.use({ viewport: { width: 1440, height: 900 }, reducedMotion: 'reduce' })
for (const origin of ['Scenario', 'Explore']) {
  test(
    origin + ' preserves the parked opening and saved revision until the named update is accepted',
    async ({ page: p }) => {
      const original = await savedSky(p)
      await p.keyboard.press('t')
      await click(p, 'Scenario overview', 'Edit opening', 'From start')
      const opening = p.getByLabel('Seconds from start', { exact: true })
      await opening.fill('10')
      await click(p, 'Go to ' + origin, 'Save changes')
      await expect(button(p, 'Keep editing')).toBeFocused()
      await p.keyboard.press('Escape')
      await expect(button(p, 'Save changes')).toBeFocused()
      expect((await rows(p)).skies).toEqual([original])
      await click(p, 'Go to Opening')
      await expect(opening).toHaveValue('10')
      await click(p, 'Go to ' + origin, 'Save changes', 'Discard edit')
      await expect(p.getByRole('dialog')).toHaveCount(0)
      const { skies } = await rows(p)
      expect(skies).toHaveLength(1)
      expect(skies[0]!.scenario.opening).toEqual(original.scenario.opening)
      expect(skies[0]!.scenario.presentation.paths).toBe(!original.scenario.presentation.paths)
    },
  )
}

test('a parked settings form gets one discard decision before reopening a saved sky', async ({
  page: p,
}) => {
  await savedSky(p)
  await openObservationSettings(p)
  const field = p.getByLabel('Start time (UTC)')
  await field.fill('13:00:00')
  await click(p, 'Go to Library')
  const open = p
    .getByRole('group', { name: 'Morning', exact: true })
    .getByRole('button', { name: 'Reopen', exact: true })
  await open.click()
  await click(p, 'Keep editing', 'Go to Observation')
  await expect(field).toHaveValue('13:00:00')
  await click(p, 'Go to Library')
  await open.click()
  await click(p, 'Discard edit')
  await expect(p.getByRole('dialog')).toHaveCount(0, { timeout: 15000 })
})
