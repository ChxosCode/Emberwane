import { click, expect, resume, start, test, type Page } from '../e2e-durability/profile'
import { trial, mass } from '../e2e-durability/experiment'
import { rows, nameSky, openSky } from '../e2e/fixtures/workspaceRows'
const button = (p: Page, name: string) => p.getByRole('button', { name, exact: true })

test('a local authored Perseid survives process restarts independently of the later working flight', async ({
  profile,
}) => {
  test.setTimeout(130_000)
  const name = 'Summer lights'
  const source = await profile.launch()
  await start(source)
  await click(source, 'Explore', 'Inspect a Perseid', 'Edit experiment')
  await trial(source, 316)
  await click(source, 'Apply to sky')
  const dialog = source.getByRole('dialog', { name: 'Apply meteor to sky' })
  await dialog.getByRole('button', { name: 'Apply to sky' }).click()
  await expect(button(source, 'Watch in sky')).toBeEnabled()
  await click(source, 'Save underlying sky')
  await nameSky(source, name)
  const saved = (await rows(source)).skies[0]!
  expect(saved.scenario).toMatchObject({
    formatVersion: 2,
    meteors: [{ role: 'replacement', experiment: { massMg: 316 } }],
  })
  await trial(source, 710)
  await click(source, 'View applied version')
  await expect(source.getByRole('dialog')).toContainText('316 mg')
  await click(source, 'Return to experiment')
  await expect(mass(source)).toHaveValue('710')
  await click(source, 'Update meteor')
  await source.getByRole('dialog').getByRole('button', { name: 'Update meteor' }).click()
  await expect
    .poll(async () => (await rows(source)).named[0])
    .toMatchObject({
      version: 3,
      snapshot: {
        kind: 'flight',
        scenario: {
          meteors: [{ id: saved.scenario.meteors![0]!.id, experiment: { massMg: 710 } }],
        },
      },
    })
  await trial(source, 880)
  await expect
    .poll(async () => (await rows(source)).named[0]?.snapshot.investigation?.flight.trial?.massMg)
    .toBe(880)
  const before = await rows(source)
  const open = await profile.launch()
  await start(open)
  await openSky(open, name)
  await click(open, 'Explore', 'Authored meteors')
  await expect(open.getByRole('article')).toContainText('316 mg')
  await click(open, 'Close meteor dialog', 'Explore', 'My scenarios', 'More actions for ' + name)
  await expect(open.getByText('Export unavailable for authored skies')).toBeVisible()
  await expect(button(open, 'Export saved sky')).toHaveCount(0)
  expect(await rows(open)).toEqual(before)
  const next = await profile.launch()
  await start(next)
  await resume(next, 'Flight', name)
  await expect(mass(next)).toHaveValue('880')
  await click(next, 'View applied version')
  await expect(next.getByRole('dialog')).toContainText('710 mg')
  await click(next, 'Return to experiment', 'Reset entire experiment', 'Reset experiment')
  await expect(mass(next)).toHaveValue('710')
  expect((await rows(next)).skies).toEqual([saved])
})
