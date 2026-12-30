import { openObservationSettings } from '../e2e/setupRoutes'
import { expectFlightModel } from '../e2e/tools'
import { openActivity, seekUtc } from '../e2e/observationRoutes'
import { edit, trial, mass } from './experiment'
import { interceptFlightEdits } from '../e2e/fixtures/experiment'
import { nameSky, openSky, rows } from '../e2e/fixtures/workspaceRows'
import manifest from '../docs/gold/pre-gold/manifest.json' with { type: 'json' }
import { click, evidence, expect, readings, resume, start, test, type Page } from './profile'

const button = (p: Page, name: string) => p.getByRole('button', { name, exact: true })
const time = (p: Page) => p.getByLabel('Flight time', { exact: true })
const seed = (p: Page) => p.getByRole('spinbutton', { name: 'Simulation seed' })
const graph = (p: Page) => p.getByLabel('Graph quantity', { exact: true })
const speed = (p: Page) => p.getByLabel('Playback speed', { exact: true })

async function waitForTrial(p: Page, requested: number, applied = requested) {
  await expect
    .poll(async () => (await rows(p)).unnamed[0]?.snapshot.investigation?.flight)
    .toMatchObject({
      trial: { massMg: requested },
      previous: { trial: { experiment: { massMg: applied } } },
    })
  return (await rows(p)).unnamed[0]!
}

async function showSeed(p: Page) {
  const toggle = button(p, 'Perseids activity')
  if ((await toggle.getAttribute('aria-expanded')) === 'false') await toggle.click()
  await expect(seed(p)).toBeVisible()
}

async function graphState(p: Page) {
  const cursor = time(p)
  return {
    from: await cursor.getAttribute('min'),
    to: await cursor.getAttribute('max'),
    position: await cursor.inputValue(),
    utc: await cursor.getAttribute('aria-valuetext'),
    metric: await graph(p).inputValue(),
    rate: await speed(p).inputValue(),
  }
}

test('Flight', async ({ profile }) => {
  // Save an opening in which this meteor doesn't exist. The private trial
  // must use its own seed when reconstructing the physical flight.
  const { seed: original, events } = manifest.guidedObservations
  const reference = events.find((event) => event.shower.startsWith('PER.'))!
  const p = await profile.launch()
  await start(p)
  await click(p, 'Explore', 'Watch Perseids', 'Pause')
  await seekUtc(p, reference.watchStartUtc)
  await showSeed(p)
  await seed(p).fill('37')
  await seed(p).press('Enter')
  await expect(button(p, 'Inspect featured Perseid')).toHaveCount(0)
  await click(p, 'Explore', 'Save current sky')
  await nameSky(p, 'Summer')
  const saved = (await rows(p)).skies
  expect(saved[0]?.scenario.sky.seed).toBe(37)
  await seed(p).fill(String(original))
  await seed(p).press('Enter')
  await click(p, 'Inspect featured Perseid', 'Edit experiment')
  await trial(p, 316)
  await click(
    p,
    'Close panel',
    'Models',
    'Jump to experiment emission peak',
    'Watch',
    'Tools',
    'Appearance',
    '16 ms',
    'Close panel',
  )
  await speed(p).selectOption('0.05')
  await graph(p).selectOption('mass')
  const full = await graphState(p)
  await time(p).press('=')
  await expect.poll(async () => (await graphState(p)).from).not.toBe(full.from)
  const cursor = await graphState(p)
  // The focused range owns letter keys. Move to a transport control before S.
  await button(p, 'Play').focus()
  const before = await readings(p)
  expect(before).toMatchObject({
    Entry: reference.id,
    'Flight model': 'Experiment',
    'Experiment calculation': 'Ready',
    Phase: 'Emission peak',
    'Time since entry': expect.stringMatching(/\d+ s/),
    Height: expect.stringMatching(/\d+ km/),
    'Air-relative speed': expect.stringMatching(/\d+ km\/s/),
    'Emitted optical power': expect.stringMatching(/[1-9]/),
    'Received magnitude': expect.stringMatching(/\d+ mag/),
    'Reference field chance': expect.stringContaining('%'),
    'Simulated outcome': expect.stringMatching(/^(Seen|Missed)$/),
    'Watching best path': expect.stringContaining('%'),
  })
  await expect
    .poll(async () => (await rows(p)).named[0]?.snapshot)
    .toMatchObject({
      kind: 'flight',
      scenario: { sky: { seed: original } },
      investigation: {
        flight: {
          entry: { id: reference.id, utcMs: Date.parse(reference.crossingUtc) },
          trial: { massMg: 316 },
          appearanceA: { exposure: { shutterMs: 16 } },
          graphRange: { fromMs: expect.any(Number), toMs: expect.any(Number) },
          rate: 0.05,
          metric: 'mass',
        },
      },
    })
  const checkpoint = (await rows(p)).named[0]!

  const next = await profile.launch()
  await start(next)
  await openSky(next, 'Summer')
  await showSeed(next)
  await expect(seed(next)).toHaveValue('37')
  await resume(next, 'Flight', 'Summer')
  await expect(button(next, 'Play')).toBeEnabled()
  expect(await graphState(next)).toEqual(cursor)
  await button(next, 'Play').focus()
  const after = await readings(next)
  expect(after).toEqual(before)
  expect((await rows(next)).named).toEqual([checkpoint])
  await click(next, 'Tools', 'Appearance')
  await expect(button(next, '16 ms')).toHaveAttribute('aria-pressed', 'true')
  await click(next, 'Edit experiment')
  await expect(mass(next)).toHaveValue('316')
  await trial(next, 710)
  await edit(next, -1)
  await expect(mass(next)).toHaveAttribute('aria-invalid', 'true')
  await expect
    .poll(async () => (await rows(next)).named[0])
    .toMatchObject({
      workspaceId: checkpoint.workspaceId,
      snapshot: {
        investigation: {
          flight: { trial: { massMg: 710 }, previous: { trial: { experiment: { massMg: 710 } } } },
          drafts: [{ editor: 'experiment', field: 'massMg', text: '-1' }],
        },
      },
    })
  expect((await rows(next)).named[0]!.revision).not.toBe(checkpoint.revision)
  const final = await profile.launch()
  await start(final)
  await resume(final, 'Flight', 'Summer')
  await expect(mass(final)).toHaveValue('-1')
  await expect(mass(final)).toHaveAccessibleDescription(/Last applied 710 milligrams/)
  await expect(button(final, 'Loop experiment')).toBeDisabled()
  await mass(final).press('Escape')
  await expect(mass(final)).toHaveValue('710')
  await expect(button(final, 'Loop experiment')).toBeEnabled()
  expect((await rows(final)).skies).toEqual(saved)
  evidence({
    checkpointBytes: Buffer.byteLength(JSON.stringify(checkpoint)),
    savedSeed: 37,
    workingSeed: original,
    cursor,
    before,
    after,
    updatedMassMg: 710,
  })
})

test('Previous experiment', async ({ profile }) => {
  const p = await profile.launch()
  await start(p)
  await openObservationSettings(p)
  await p.getByLabel('Start time (UTC)').fill('08:01:26')
  await click(p, 'Restart observation')
  await openActivity(p)
  await click(p, 'Inspect flight', 'Edit experiment')
  await trial(p, 316)
  await click(p, 'Close panel', 'Next entry', 'Edit experiment')
  await trial(p, 710)
  const saved = await waitForTrial(p, 710)
  const primary = saved.snapshot.investigation!.flight
  const previous = saved.snapshot.previous!.flight
  expect(previous.trial?.massMg).toBe(316)
  expect(primary.entry.id).not.toBe(previous.entry.id)
  // Each swap should become the starting position of the next process.
  for (const [from, to] of [
    [primary, previous],
    [previous, primary],
  ] as const) {
    const next = await profile.launch()
    await start(next)
    await resume(next, 'Flight')
    await expectFlightModel(next, 'experiment')
    await expect(time(next)).toHaveAttribute(
      'aria-valuetext',
      new Date(from.utcMs).toISOString().slice(11, -1) + ' UTC',
    )
    if (!(await mass(next).isVisible())) await click(next, 'Edit experiment')
    await expect(mass(next)).toHaveValue(String(from.trial!.massMg))
    await click(next, 'Restore last experiment')
    await expect(button(next, 'Play')).toBeEnabled()
    const switched = await waitForTrial(next, to.trial!.massMg)
    expect(switched.workspaceId).toBe(saved.workspaceId)
    expect(switched.snapshot.investigation!.flight.entry).toEqual(to.entry)
    expect(switched.snapshot.previous!.flight.entry).toEqual(from.entry)
    expect(switched.snapshot.previous!.flight.trial).toEqual(from.trial)
  }
  evidence({
    first: previous.entry.id,
    second: primary.entry.id,
    checkpointBytes: Buffer.byteLength(JSON.stringify(saved)),
  })
})

test('Failed trial', async ({ profile }) => {
  const p = await profile.launch()
  await interceptFlightEdits(p, '322 mg', ['reject'])
  await start(p)
  await click(p, 'Explore', 'Inspect a Geminid', 'Edit experiment')
  await trial(p, 316)
  await edit(p, 322)
  await expect(p.locator('.experiment-status')).toContainText('Interrupted 322 mg request 1')
  const failed = await waitForTrial(p, 322, 316)

  const next = await profile.launch()
  await interceptFlightEdits(next, '322 mg', ['reject', 'reject'])
  await start(next)
  await resume(next, 'Flight')
  const status = next.locator('.experiment-status')
  await expect(status).toContainText('Interrupted 322 mg request 1')
  await expect(mass(next)).toHaveValue('322')
  await expect(button(next, 'Loop experiment')).toBeDisabled()
  await expect(button(next, 'Play')).toBeDisabled()
  expect((await rows(next)).unnamed).toEqual([failed])
  await click(next, 'Retry')
  await expect(status).toContainText('Interrupted 322 mg request 2')
  await click(next, 'Restore previous settings')
  await expect(mass(next)).toHaveValue('316')
  await expect(button(next, 'Loop experiment')).toBeEnabled()
  const reverted = await waitForTrial(next, 316)
  expect(reverted.workspaceId).toBe(failed.workspaceId)
  expect(reverted.revision).not.toBe(failed.revision)

  const final = await profile.launch()
  await start(final)
  await resume(final, 'Flight')
  await expect(mass(final)).toHaveValue('316')
  await expect(button(final, 'Loop experiment')).toBeEnabled()
  await expect(button(final, 'Play')).toBeEnabled()
  evidence({ failedMassMg: 322, automaticAttempts: 1, retries: 1, revertedMassMg: 316 })
})

test('Required solution', async ({ profile }) => {
  // The same request has already succeeded here. Showing an incomplete
  // experiment in place of a previously applied solution would lose work.
  const p = await profile.launch()
  await start(p)
  await click(p, 'Explore', 'Inspect a Geminid', 'Edit experiment')
  await trial(p, 322)
  const committed = await waitForTrial(p, 322)

  const next = await profile.launch()
  await interceptFlightEdits(next, '322 mg', ['reject', 'solve'])
  await start(next)
  await click(next, 'Forward 10 seconds')
  const clock = next.getByLabel('Simulation UTC')
  const utc = await clock.getAttribute('datetime')
  await click(next, 'Explore', 'My scenarios', 'Resume Flight · Unnamed sky')
  await expect(next.getByRole('alert')).toContainText('Interrupted 322 mg request 1')
  await expect(clock).toHaveAttribute('datetime', utc!)
  await expect(time(next)).toHaveCount(0)
  expect((await rows(next)).unnamed).toEqual([committed])
  await click(next, 'Retry')
  await expect(next.getByRole('dialog')).toHaveCount(0)
  await expect(mass(next)).toHaveValue('322')
  await expect(button(next, 'Loop experiment')).toBeEnabled()
  await expect(button(next, 'Play')).toBeEnabled()
  expect((await rows(next)).unnamed).toEqual([committed])
  evidence({ requiredMassMg: 322, retainedObservationUtc: utc, retry: 'ready' })
})
