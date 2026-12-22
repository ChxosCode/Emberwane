import { expect, test, type Page } from '../tools/release/browser'
import { rows, nameSky, openSky } from './fixtures/workspaceRows'
import { showFlightGraph, openTool } from './tools'

const button = (p: Page, name: string) => p.getByRole('button', { name, exact: true })
async function click(p: Page, ...names: string[]) {
  for (const name of names) await button(p, name).click()
}
const mass = (p: Page) => p.getByRole('spinbutton', { name: 'Mass', exact: true })
const flight = (p: Page) => p.getByLabel('Flight time', { exact: true })
const modal = (p: Page) => p.locator('dialog.meteor-dialog[open]')
async function confirm(p: Page, name: string) {
  await modal(p).getByRole('button', { name, exact: true }).click()
  await expect(modal(p)).toHaveCount(0)
}
async function trial(p: Page, mg: string) {
  await mass(p).fill(mg)
  await mass(p).press('Enter')
  await expect(button(p, 'Loop experiment')).toBeEnabled()
}
async function setup(p: Page) {
  await p.goto('/')
  await click(p, 'Pause', 'Explore', 'Inspect a Geminid')
  await expect(flight(p)).toHaveAttribute('aria-valuetext', '08:01:27.711 UTC')
  await openTool(p, 'Edit experiment')
  await trial(p, '316')
}
test('a trial changes only the working sky until saved, with reversible updates and original restoration', async ({
  page: p,
}) => {
  test.slow()
  await setup(p)
  const before = await flight(p).getAttribute('aria-valuetext')
  await click(p, 'Apply to sky')
  await expect(modal(p)).toContainText('08:01:26.533 UTC')
  await p.keyboard.press('Escape')
  await expect(button(p, 'Apply to sky')).toBeFocused()
  await click(p, 'Apply to sky')
  await confirm(p, 'Apply to sky')
  await expect(button(p, 'Watch in sky')).toBeEnabled()
  await expect(flight(p)).toHaveAttribute('aria-valuetext', before!)
  await expect(button(p, 'Play')).toBeVisible()
  await expect.poll(async () => (await rows(p)).unnamed[0]?.version).toBe(3)
  const state = await rows(p)
  expect(state.skies).toEqual([])
  const event = state.unnamed[0]!.snapshot.scenario.meteors![0]!
  expect(event.role).toBe('replacement')
  expect(event.experiment.massMg).toBe(316)
  await trial(p, '710')
  await click(p, 'Reset entire experiment', 'Reset experiment')
  await expect(mass(p)).toHaveValue('316')
  await trial(p, '710')
  await click(p, 'Update meteor')
  await confirm(p, 'Update meteor')
  await expect
    .poll(async () => (await rows(p)).unnamed[0]?.snapshot.scenario.meteors)
    .toMatchObject([{ id: event.id, experiment: { massMg: 710 } }])
  await click(p, 'Undo meteor change')
  await confirm(p, 'Undo change')
  await expect(mass(p)).toHaveValue('316')
  await click(p, 'Restore original meteor')
  await confirm(p, 'Restore original')
  await expect(button(p, 'Watch in sky')).toHaveCount(0)
  await expect.poll(async () => (await rows(p)).unnamed[0]?.snapshot.scenario.formatVersion).toBe(1)
  await click(p, 'Undo meteor change')
  await confirm(p, 'Undo change')
  await expect(mass(p)).toHaveValue('316')
})
test('saved additions and private follow-up edits reopen independently', async ({ page: p }) => {
  test.slow()
  await setup(p)
  await click(p, 'Apply to sky')
  await modal(p).getByLabel('Add as a separate meteor').check()
  await expect(modal(p)).toContainText('08:01:31.533 UTC')
  await confirm(p, 'Apply to sky')
  await expect(flight(p)).toHaveAttribute('aria-valuetext', '08:01:32.711 UTC')
  await click(p, 'Save underlying sky')
  await nameSky(p, 'Two meteors')
  await trial(p, '710')
  await expect
    .poll(async () => (await rows(p)).named[0]?.snapshot.investigation?.flight.trial?.massMg)
    .toBe(710)
  const saved = await rows(p)
  expect(saved.skies[0]?.scenario.meteors?.[0]?.experiment.massMg).toBe(316)
  await p.reload()
  await click(p, 'Pause')
  await openSky(p, 'Two meteors')
  await click(p, 'Explore', 'Authored meteors')
  await expect(modal(p)).toContainText('316 mg')
  await confirm(p, 'Inspect')
  await openTool(p, 'Edit experiment')
  await expect(mass(p)).toHaveValue('316')
  await p.reload()
  await click(p, 'Pause', 'Explore', 'My scenarios', 'Resume Flight · Two meteors')
  await expect(mass(p)).toHaveValue('710')
  await expect(button(p, 'Update meteor')).toBeEnabled()
  await click(p, 'Watch applied meteor')
  await expect(flight(p)).toHaveCount(0)
  await expect(button(p, 'Pause')).toBeVisible()
  await expect(p.getByLabel('Playback speed', { exact: true })).toHaveValue('1')
})

test('a dark authored meteor remains manageable after a seed change and protects a guided visit', async ({
  page: p,
}) => {
  test.slow()
  await setup(p)
  const efficiency = p.getByRole('spinbutton', { name: 'Efficiency', exact: true })
  await efficiency.fill('6')
  await efficiency.press('Enter')
  await expect(button(p, 'Apply to sky')).toBeDisabled()
  await efficiency.fill('0')
  await efficiency.press('Enter')
  await click(p, 'Apply to sky')
  await expect(modal(p)).toContainText('no visible light')
  await confirm(p, 'Apply to sky')
  await expect(button(p, 'Watch in sky')).toBeDisabled()
  await click(p, 'View example sky', 'Leave example')
  await expect(p.getByRole('dialog', { name: 'Unsaved sky' })).toBeVisible()
  await click(p, 'Cancel')
  const panel = button(p, 'Geminids activity')
  if ((await panel.getAttribute('aria-expanded')) === 'false') await panel.click()
  const seed = p.getByLabel('Simulation seed', { exact: true })
  await seed.fill('37')
  await seed.press('Enter')
  await click(p, 'Explore', 'Authored meteors')
  await expect(modal(p)).toContainText('no visible light')
  await confirm(p, 'Inspect')
  await openTool(p, 'Edit experiment')
  await expect(efficiency).toHaveValue('0')
  await click(p, 'Restore original meteor')
  await expect(button(p, 'Cancel')).toBeFocused()
  await confirm(p, 'Restore original')
  await expect(flight(p)).toHaveCount(0)
  await expect(seed).toHaveValue('37')
  await click(p, 'Explore', 'Authored meteors')
  await expect(modal(p)).toContainText('No authored meteors')
  await click(p, 'Undo meteor change')
  await confirm(p, 'Undo change')
  await click(p, 'Explore', 'Authored meteors')
  await expect(modal(p).getByRole('article')).toHaveCount(1)
})

test('a canceled calculation and failed retry keep the original observation and the reviewed experiment', async ({
  page: p,
}) => {
  test.slow()
  await p.addInitScript(() => {
    let count = 0
    Worker.prototype.postMessage = new Proxy(Worker.prototype.postMessage, {
      apply(send, worker: Worker, args) {
        const job = args[0]
        if (job?.entry?.draws) {
          const attempt = ++count
          if (attempt === 1) return
          if (attempt === 2) {
            queueMicrotask(() =>
              worker.dispatchEvent(
                new MessageEvent('message', { data: { serial: job.serial, error: 'Interrupted' } }),
              ),
            )
            return
          }
        }
        return Reflect.apply(send, worker, args)
      },
    })
  })
  await setup(p)
  await click(p, 'Apply to sky')
  await modal(p).getByRole('button', { name: 'Apply to sky' }).click()
  await expect(modal(p)).toContainText('Preparing meteor')
  await p.keyboard.press('Escape')
  await expect(mass(p)).toHaveValue('316')
  await click(p, 'Apply to sky')
  await modal(p).getByRole('button', { name: 'Apply to sky' }).click()
  await expect(modal(p).getByRole('alert')).toContainText('unchanged')
  expect((await rows(p)).unnamed[0]?.snapshot.scenario.meteors).toBeUndefined()
  await confirm(p, 'Retry')
  await expect(button(p, 'Watch in sky')).toBeEnabled()
})

test('a phone can add, watch and remove an independent meteor using the compact editor', async ({
  page: p,
}) => {
  test.slow()
  await p.setViewportSize({ width: 390, height: 844 })
  await setup(p)
  await click(p, 'Apply to sky')
  await modal(p).getByLabel('Add as a separate meteor').check()
  await modal(p).getByLabel('Entry timing').selectOption({ label: '10 seconds later' })
  await modal(p)
    .getByRole('combobox', { name: 'Appearance', exact: true })
    .selectOption({ label: 'Use appearance A' })
  await p.setViewportSize({ width: 568, height: 320 })
  await expect(modal(p)).toContainText('08:01:36.533 UTC')
  await expect(modal(p).getByRole('button', { name: 'Apply to sky' })).toBeInViewport()
  await confirm(p, 'Apply to sky')
  await click(p, 'Watch in sky')
  await expect(flight(p)).toHaveCount(0)
  await click(p, 'Pause', 'Explore', 'Authored meteors')
  await expect(modal(p)).toContainText('Addition')
  await modal(p).getByRole('button', { name: 'More', exact: true }).click()
  await click(p, 'Remove')
  await confirm(p, 'Remove meteor')
  await expect.poll(async () => (await rows(p)).unnamed[0]?.snapshot.scenario.formatVersion).toBe(1)
})

test('a saved Geminid can be inspected and updated while the surrounding shower is Perseids', async ({
  page: p,
}) => {
  test.slow()
  await setup(p)
  await click(p, 'Apply to sky')
  await confirm(p, 'Apply to sky')
  await click(p, 'Save underlying sky')
  await nameSky(p, 'December')
  await p.reload()
  await click(p, 'Pause')
  await openSky(p, 'December')
  await click(p, 'Observation settings')
  const settings = p.getByRole('dialog', { name: 'Observation settings' })
  await settings.getByLabel('Meteor shower').selectOption('PER')
  await click(p, 'Use Chicago preset', 'Restart observation')
  await expect(button(p, 'Explore')).toContainText('Perseids')
  await click(p, 'Explore', 'Authored meteors')
  await expect(modal(p)).toContainText('Geminid')
  await confirm(p, 'Inspect')
  await openTool(p, 'Edit experiment')
  await expect(mass(p)).toHaveValue('316')
  await trial(p, '710')
  await click(p, 'Update meteor')
  await confirm(p, 'Update meteor')
  await click(p, 'Save underlying sky')
  await nameSky(p, 'Mixed')
  await expect
    .poll(async () => (await rows(p)).skies.find((s) => s.name === 'Mixed')?.scenario)
    .toMatchObject({
      formatVersion: 2,
      sky: { shower: { id: 'PER' } },
      meteors: [{ source: { showerId: 'GEM' }, experiment: { massMg: 710 } }],
    })
  await expect
    .poll(
      async () =>
        (await rows(p)).named.find((w) => w.snapshot.scenario.sky.shower.id === 'PER')?.snapshot
          .kind,
    )
    .toBe('flight')
  await p.reload()
  await click(p, 'Pause', 'Explore', 'My scenarios', 'Resume Flight · Mixed')
  await expect(mass(p)).toHaveValue('710')
  await expect(button(p, 'Watch in sky')).toBeEnabled()
})

test('an interrupted autosave never reverts the applied sky and can retry', async ({ page: p }) => {
  test.slow()
  await setup(p)
  await expect
    .poll(async () => (await rows(p)).unnamed[0]?.snapshot.investigation?.flight.trial?.massMg)
    .toBe(316)
  await p.evaluate(() => {
    const original = IDBObjectStore.prototype.put
    IDBObjectStore.prototype.put = function (...args: Parameters<typeof original>) {
      if (!document.body.dataset.okToSave) throw new DOMException('Full', 'QuotaExceededError')
      return original.apply(this, args)
    }
  })
  await click(p, 'Apply to sky')
  await confirm(p, 'Apply to sky')
  await expect(button(p, 'Watch in sky')).toBeEnabled()
  await expect(p.getByRole('alert').filter({ hasText: 'Storage full' })).toBeVisible({
    timeout: 12000,
  })
  expect((await rows(p)).unnamed[0]?.snapshot.scenario.meteors).toBeUndefined()
  await p.evaluate(() => (document.body.dataset.okToSave = 'yes'))
  await click(p, 'Retry autosave')
  await expect
    .poll(async () => (await rows(p)).unnamed[0]?.snapshot.scenario.meteors)
    .toHaveLength(1)
  await expect(button(p, 'Watch in sky')).toBeEnabled()
})

test('an authored Geminid plays through an Empirical sky and Last meteor reopens the applied event', async ({
  page: p,
}) => {
  test.slow()
  await p.goto('/')
  await click(p, 'Pause', 'Rewind 10 seconds', 'Geminids activity')
  await p.getByLabel('Min. mass', { exact: true }).selectOption('100')
  await click(p, 'Inspect flight')
  await openTool(p, 'Edit experiment')
  await trial(p, '250000')
  await click(p, 'Apply to sky')
  await modal(p)
    .getByRole('combobox', { name: 'Appearance', exact: true })
    .selectOption({ label: 'Use appearance A' })
  await confirm(p, 'Apply to sky')
  await click(p, 'Watch in sky')
  await p.waitForFunction(
    () =>
      Date.parse(
        document.querySelector<HTMLTimeElement>('time[aria-label="Simulation UTC"]')?.dateTime ??
          '',
      ) >= Date.parse('2026-12-14T08:01:30Z'),
  )
  await click(p, 'Pause')
  await expect(button(p, 'Inspect featured Geminid')).toHaveCount(0)
  await p.keyboard.press('i')
  await showFlightGraph(p)
  await expect(flight(p)).toBeVisible()
  await openTool(p, 'Edit experiment')
  await expect(mass(p)).toHaveValue('250000')
  await expect(button(p, 'Watch in sky')).toBeEnabled()
})

async function list(p: Page) {
  await setup(p)
  await click(p, 'Apply to sky')
  await confirm(p, 'Apply to sky')
  await click(p, 'View example sky', 'Explore', 'Authored meteors')
  await expect(modal(p).getByRole('article')).toHaveCount(1)
}
const action = (p: Page, name: string) => modal(p).getByRole('button', { name, exact: true })
const offset = (p: Page) => modal(p).getByLabel('Seconds from scenario start')
const rule = (p: Page) => modal(p).getByLabel('Schedule atmospheric entry')
const location = (p: Page) => modal(p).getByLabel('Entry location')
const preview = (p: Page) => modal(p).getByRole('region', { name: 'Observation preview' })
test('signed offsets survive rule switches and observer changes without moving a fixed copy', async ({
  page: p,
}) => {
  test.slow()
  await list(p)
  await action(p, 'Edit timing and location').click()
  await expect(modal(p).getByRole('heading').first()).toBeFocused()
  await expect(preview(p)).toContainText('08:01:26.533')
  await rule(p).selectOption('relative')
  await expect(offset(p)).toHaveValue('0.533')
  await offset(p).fill('-2.1234')
  await expect(offset(p)).toHaveAttribute('aria-invalid', 'true')
  await expect(action(p, 'Apply changes')).toBeDisabled()
  await expect(preview(p)).not.toContainText('Peak emission')
  await offset(p).fill('-2.123')
  await rule(p).selectOption('absolute')
  await expect(modal(p).getByLabel('Time (UTC)', { exact: true })).toHaveValue('08:01:23.877')
  await rule(p).selectOption('relative')
  await expect(preview(p)).toContainText('Before scenario start')
  await action(p, 'Apply changes').click()
  await expect(modal(p).getByRole('article')).toBeFocused()
  await action(p, 'More').click()
  await action(p, 'Duplicate').click()
  await expect(offset(p)).toHaveValue('2.877')
  await rule(p).selectOption('absolute')
  await action(p, 'Add duplicate').click()
  await expect(modal(p).getByRole('article')).toHaveCount(2)
  await click(p, 'Close meteor dialog', 'Observation settings')
  const settings = p.getByRole('dialog', { name: 'Observation settings' })
  await settings.getByLabel('Start time (UTC)').fill('08:02:26')
  await settings.getByLabel('Latitude (°)').fill('64')
  await settings.getByLabel('Longitude (°)').fill('-22')
  await click(p, 'Start custom observation', 'Discard and continue')
  await expect(settings).toHaveCount(0)
  await click(p, 'Explore', 'Authored meteors')
  const entries = modal(p).getByRole('article')
  await expect(entries.nth(0)).toContainText('08:01:28.877 UTC')
  await expect(entries.nth(1)).toContainText('08:02:23.877 UTC')
  await expect(entries.nth(1)).toContainText('Below the horizon')
  await expect(action(p, 'Watch').first()).toBeDisabled()
  await entries.nth(1).getByRole('button', { name: 'Edit timing and location' }).click()
  await action(p, 'Location').click()
  await location(p).selectOption('above')
  await expect(preview(p)).toContainText('64.0000°, -22.0000°')
  await expect(preview(p)).toContainText('Brightest received')
  await action(p, 'Apply changes').click()
  await expect(entries.nth(1)).toContainText('Relocated')
  await entries.nth(1).getByRole('button', { name: 'Watch' }).click()
  await expect(button(p, 'Pause')).toBeVisible()
  await expect(p.getByLabel('Playback speed', { exact: true })).toHaveValue('1')
})

test('duplicate placement works on a phone and survives invalid coordinates and rotation', async ({
  page: p,
}) => {
  test.slow()
  await p.setViewportSize({ width: 390, height: 844 })
  await list(p)
  await action(p, 'More').click()
  await action(p, 'Duplicate').click()
  await action(p, '-5 s').click()
  await expect(preview(p)).toContainText('meteors overlap')
  await action(p, 'Preview').click()
  await expect(preview(p)).toBeFocused()
  await expect(preview(p)).toBeInViewport()
  await action(p, 'Location').click()
  await location(p).selectOption('coordinates')
  const latitude = modal(p).getByLabel('Latitude (°)')
  await latitude.fill('91')
  await expect(latitude).toHaveAttribute('aria-invalid', 'true')
  await p.setViewportSize({ width: 568, height: 320 })
  await expect(latitude).toHaveValue('91')
  await expect(action(p, 'Add duplicate')).toBeDisabled()
  await expect(action(p, 'Cancel')).toBeInViewport()
  await location(p).selectOption('direction')
  await modal(p).getByLabel('Bearing (°)').fill('270')
  await modal(p).getByLabel('Ground distance (km)').fill('50')
  await expect(preview(p)).toContainText('Brightest received')
  await expect(preview(p)).not.toContainText('meteors overlap')
  await p.setViewportSize({ width: 390, height: 844 })
  await action(p, 'Add duplicate').click()
  await expect(modal(p).getByRole('article')).toHaveCount(2)
  const added = modal(p).getByRole('article').filter({ hasText: 'Addition' })
  await expect(added).toContainText('Relocated')
  await expect(added).toBeFocused()
  await action(p, 'Undo meteor change').click()
  await confirm(p, 'Undo change')
  await click(p, 'Explore', 'Authored meteors')
  await expect(modal(p).getByRole('article')).toHaveCount(1)
  await expect(modal(p)).toContainText('Original location')
})

test('a failed or superseded preview cannot change playback or the working sky', async ({
  page: p,
}) => {
  test.slow()
  await list(p)
  await p.evaluate(() => {
    let count = 0
    Worker.prototype.postMessage = new Proxy(Worker.prototype.postMessage, {
      apply(send, worker: Worker, args) {
        if (args[0]?.entry?.draws) {
          count++
          if (count === 1) {
            queueMicrotask(() =>
              worker.dispatchEvent(new MessageEvent('message', { data: { error: 'Interrupted' } })),
            )
            return
          }
          if (count === 3) {
            document.body.dataset.stalled = 'true'
            return
          }
        }
        return Reflect.apply(send, worker, args)
      },
    })
  })
  await action(p, 'Edit timing and location').click()
  await action(p, '+5 s').click()
  await expect(preview(p)).toContainText('Your sky is unchanged')
  await action(p, 'Retry').click()
  await expect(preview(p)).toContainText('08:01:31.533')
  await action(p, '+1 s').click()
  await p.waitForFunction(() => document.body.dataset.stalled === 'true')
  await expect(action(p, 'Apply changes')).toBeDisabled()
  await action(p, '+1 s').click()
  await expect(preview(p)).toContainText('08:01:33.533')
  await p.keyboard.press('Escape')
  await expect(modal(p).getByRole('article')).toContainText('08:01:26.533 UTC')
  await expect(modal(p).getByRole('article')).toBeFocused()
  await click(p, 'Close meteor dialog', 'Play', 'Explore', 'Authored meteors')
  await action(p, 'Edit timing and location').click()
  await action(p, 'Use current time').click()
  await action(p, 'Cancel').click()
  await click(p, 'Close meteor dialog')
  await expect(button(p, 'Pause')).toBeVisible()
})
