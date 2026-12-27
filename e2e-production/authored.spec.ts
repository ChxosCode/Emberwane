import { readFile } from 'node:fs/promises'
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
    formatVersion: 4,
    sky: { atmosphere: 2 },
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
      version: 5,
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
  await click(open, 'Export saved sky')
  const review = open.getByRole('dialog', { name: 'Export saved sky' })
  await expect(review).toContainText('current changes are excluded')
  await review.getByText('Review included meteors').click()
  await expect(review).toContainText('316 mg')
  await expect(review).not.toContainText(/710 mg|880 mg/)
  const pending = open.waitForEvent('download')
  await click(open, 'Download file')
  const file = await readFile(await (await pending).path(), 'utf8')
  expect(JSON.parse(file)).toEqual({
    type: 'emberwane-scenario',
    fileVersion: 4,
    title: name,
    scenario: saved.scenario,
  })
  expect(await rows(open)).toEqual(before)
  const picker = open.waitForEvent('filechooser')
  await click(open, 'Open scenario file')
  await (
    await picker
  ).setFiles({
    name: 'summer.emberwane.json',
    mimeType: 'application/json',
    buffer: Buffer.from(file),
  })
  await click(open, 'Open sky')
  await expect(open.getByRole('dialog')).toHaveCount(0)
  expect(await rows(open)).toEqual(before)
  const copyName = 'Imported summer'
  await click(open, 'Explore', 'Save a copy')
  await nameSky(open, copyName)
  const copies = await rows(open)
  const copy = copies.skies.find((s) => s.name === copyName)!
  expect(copy.id).not.toBe(saved.id)
  expect(copy.scenario).toEqual(saved.scenario)
  expect(copies.named).toEqual(before.named)
  const recipient = await profile.launch()
  await start(recipient)
  await openSky(recipient, copyName)
  await click(recipient, 'Explore', 'Authored meteors')
  await expect(recipient.getByRole('article')).toContainText('316 mg')
  expect(await rows(recipient)).toEqual(copies)
  const next = await profile.launch()
  await start(next)
  await resume(next, 'Flight', name)
  await expect(mass(next)).toHaveValue('880')
  await click(next, 'View applied version')
  await expect(next.getByRole('dialog')).toContainText('710 mg')
  await click(next, 'Return to experiment', 'Reset entire experiment', 'Reset experiment')
  await expect(mass(next)).toHaveValue('710')
  expect((await rows(next)).skies).toEqual(copies.skies)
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
  await sky.getByRole('button', { name: 'From start', exact: true }).click()
  await sky.getByLabel('Seconds from observation start').fill('9.321')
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

test('a combined all-sky report, its ranking and its reference sighting replay after a browser restart', async ({
  profile,
}) => {
  test.setTimeout(110000)
  const name = 'An authored minute'
  async function measure(p: Page) {
    const toggle = button(p, 'Geminids activity')
    if ((await toggle.getAttribute('aria-expanded')) === 'false') await toggle.click()
    await expect(p.getByText('23 generated · 1 authored')).toBeVisible()
    const entries = await p
      .getByLabel('Local entry by UTC')
      .locator('option')
      .evaluateAll((options) => options.map((o) => [o.getAttribute('value'), o.textContent]))
    await click(p, 'All sky')
    const report = p.getByRole('group', { name: 'All sky timeline' })
    await expect(report.getByText('72 generated · 1 authored')).toBeVisible()
    await report.getByText('Detection breakdown').click()
    const rows = await report.getByRole('table').locator('tbody tr').allInnerTexts()
    const candidates = await report
      .getByLabel('Candidate by best contrast UTC')
      .locator('option')
      .evaluateAll((options) => options.map((o) => [o.getAttribute('value'), o.textContent]))
    await expect(report.getByTestId('sightings').locator('dd')).toHaveText(['1.57', '1'])
    await click(p, 'Next reference sighting')
    await expect(p.getByLabel('Flight time', { exact: true })).toHaveAttribute(
      'aria-valuetext',
      '08:01:27.776 UTC',
    )
    await click(p, 'Back to observation', 'Brightest received')
    await expect(p.getByLabel('Flight time', { exact: true })).toHaveAttribute(
      'aria-valuetext',
      '08:01:27.779 UTC',
    )
    await expect(p.getByTestId('received-mag')).toHaveText('−0.77')
    return { entries, candidates, rows }
  }
  const first = await profile.launch()
  await start(first)
  await click(first, 'Geminids activity', 'Inspect featured Geminid', 'Edit experiment')
  await trial(first, 316)
  await click(first, 'Apply to sky')
  await first.getByRole('dialog').getByRole('button', { name: 'Apply to sky' }).click()
  await click(first, 'Back to observation', 'Explore', 'Save current sky')
  await nameSky(first, name)
  const saved = await measure(first)
  const second = await profile.launch()
  await start(second)
  await openSky(second, name)
  expect(await measure(second)).toEqual(saved)
})
