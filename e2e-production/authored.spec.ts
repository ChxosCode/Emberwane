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

test('a rescheduled and relocated meteor and its independent private trial survive a cold restart', async ({
  profile,
}) => {
  test.setTimeout(130_000)
  const name = 'Northwest pass'
  const sky = await profile.launch()
  await start(sky)
  await click(sky, 'Explore', 'Inspect a Geminid', 'Edit experiment')
  await trial(sky, 316)
  await click(sky, 'Apply to sky')
  await sky.getByRole('dialog').getByRole('button', { name: 'Apply to sky' }).click()
  await expect(button(sky, 'Watch in sky')).toBeEnabled()
  await trial(sky, 710)
  await click(sky, 'View example sky', 'Explore', 'Authored meteors', 'Edit timing and location')
  await sky.getByLabel('Schedule atmospheric entry').selectOption('relative')
  await sky.getByLabel('Seconds from scenario start').fill('9.321')
  await click(sky, 'Location')
  await sky.getByLabel('Entry location').selectOption('coordinates')
  await sky.getByLabel('Latitude (°)', { exact: true }).fill('42.2')
  await sky.getByLabel('Longitude (°)', { exact: true }).fill('-88.1')
  await click(sky, 'Apply changes')
  const card = sky.getByRole('article')
  await expect(card).toContainText('08:01:35.321 UTC')
  await expect(card).toContainText('Relocated')
  await click(sky, 'Close meteor dialog', 'Explore', 'Save current sky')
  await nameSky(sky, name)
  const saved = await rows(sky)
  const event = saved.skies[0]!.scenario.meteors![0]!
  expect(event).toMatchObject({
    version: 2,
    time: { kind: 'relative', offsetMs: 9321 },
    placement: { latitudeDeg: 42.2, longitudeDeg: -88.1 },
    experiment: { massMg: 316 },
  })
  const previous = saved.named[0]!.snapshot.previous!.flight
  expect(previous.entry.id).toBe(event.id)
  expect(previous.entry.utcMs).toBe(Date.UTC(2026, 11, 14, 8, 1, 35, 321))
  expect(previous.trial?.massMg).toBe(710)
  const opened = await profile.launch()
  await start(opened)
  await openSky(opened, name)
  await click(opened, 'Explore', 'Authored meteors', 'Inspect', 'Edit experiment')
  await expect(mass(opened)).toHaveValue('316')
  const work = await profile.launch()
  await start(work)
  await resume(work, 'Observation', name)
  const panel = button(work, 'Geminids activity')
  if ((await panel.getAttribute('aria-expanded')) === 'false') await panel.click()
  await click(work, 'Restore last experiment')
  await expect(mass(work)).toHaveValue('710')
  await expect(work.getByLabel('Flight time', { exact: true })).toHaveAttribute(
    'aria-valuetext',
    new Date(previous.utcMs).toISOString().slice(11, 23) + ' UTC',
  )
  await click(work, 'Update meteor')
  await work.getByRole('dialog').getByRole('button', { name: 'Update meteor' }).click()
  await expect
    .poll(async () => (await rows(work)).named[0]?.snapshot.scenario.meteors?.[0])
    .toMatchObject({ ...event, experiment: { ...event.experiment, massMg: 710 } })
  expect((await rows(work)).skies).toEqual(saved.skies)
})
