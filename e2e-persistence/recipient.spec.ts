import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import manifest from '../docs/gold/pre-gold/manifest.json' with { type: 'json' }
import { mass, trial } from '../e2e-durability/experiment'
import { nameSky, openSky, rows } from '../e2e/fixtures/workspaceRows'
import type { ScenarioFile } from '../src/scenarios/file'
import { sha256 } from '../tools/release/artifact'
import {
  click,
  downloadSky,
  evidence,
  expect,
  importSky,
  readings,
  resume,
  start,
  test,
  type Page,
} from './profile'

const button = (p: Page, name: string) => p.getByRole('button', { name, exact: true })
const empty = { skies: [], named: [], unnamed: [] }
const directory = process.env.EMBER_EXCHANGE_DIR!
const perseid = manifest.guidedObservations.events.find((e) => e.shower.startsWith('PER.'))!

test('Aurora recipient restart', async ({ profile, browserName }) => {
  const path = join(process.env.EMBER_TRANSFER_FILES!, 'Aurora-pair.emberwane.json')
  const input = readFileSync(path)
  const file: ScenarioFile = JSON.parse(input.toString('utf8'))
  const name = 'Curtains over the prairie'
  const title = 'My north and south'
  const p = await profile.launch()
  await start(p)
  await importSky(p, path)
  expect(await rows(p)).toEqual(empty)
  await click(p, 'Explore', 'Aurora')
  const seed = p.getByRole('spinbutton', { name: 'Aurora seed' })
  await expect(seed).toHaveValue('150')
  await seed.fill('311')
  await seed.press('Enter')
  await click(p, 'Back to sky map', 'Sky map 14 Dec 2026', 'Explore', 'Save a copy')
  await nameSky(p, name)
  const variation = { ...file.scenario, aurora: { ...file.scenario.aurora!, seed: 311 } }
  const saved = (await rows(p)).skies
  expect(saved).toHaveLength(1)
  expect(saved[0]!.scenario).toEqual(variation)
  // The addition has the same source and UTC as its partner. Check the
  // exact identity of the private trial after rebuilding both trajectories.
  await click(p, 'Explore', 'Authored meteors')
  await p
    .locator('article[data-event="authored:companion"]')
    .getByRole('button', { name: 'Inspect', exact: true })
    .click()
  await click(p, 'Edit experiment')
  await trial(p, 710)
  await click(p, 'Close panel', 'Jump to experiment emission peak')
  await button(p, 'Play').focus()
  const before = await readings(p)
  expect(before.Entry).toBe('authored:companion')
  await expect(button(p, 'Save underlying sky')).toHaveAttribute('aria-description', /^Autosaved /)
  await expect
    .poll(async () => (await rows(p)).named[0])
    .toMatchObject({
      version: 4,
      owner: saved[0]!.id,
      snapshot: {
        kind: 'flight',
        investigation: { flight: { trial: { massMg: 710 } } },
        scenario: variation,
      },
    })
  const committed = await rows(p)
  expect(committed.skies).toEqual(saved)
  const next = await profile.launch()
  await start(next)
  expect(await rows(next)).toEqual(committed)
  await openSky(next, name)
  const openingUtc = await next.getByLabel('Simulation UTC').getAttribute('datetime')
  expect(openingUtc).toBe('2026-12-14T08:01:24.000Z')
  await click(next, 'Explore', 'Aurora')
  await expect(next.getByRole('spinbutton', { name: 'Aurora seed' })).toHaveValue('311')
  await click(next, 'Back to sky map', 'Sky map 14 Dec 2026')
  const output = join(directory, browserName + '-aurora.emberwane.json')
  await downloadSky(next, name, title, output)
  const bytes = readFileSync(output)
  expect(bytes).toEqual(
    Buffer.from(JSON.stringify({ ...file, title, scenario: variation }, null, 2) + '\n'),
  )
  await click(next, 'Close library')
  await resume(next, 'Flight', name)
  await button(next, 'Play').focus()
  const after = await readings(next)
  expect(after).toEqual(before)
  expect(await rows(next)).toEqual(committed)
  expect(readFileSync(path)).toEqual(input)
  evidence({
    inputSHA256: sha256(input),
    outputSHA256: sha256(bytes),
    openingUtc,
    before,
    after,
    version: committed.named[0]!.version,
    massMg: committed.named[0]!.snapshot.investigation?.flight.trial?.massMg,
  })
})

async function savedOpening(page: Page) {
  await expect(button(page, 'Play')).toBeEnabled()
  const clock = page.getByLabel('Simulation UTC')
  await expect(clock).toHaveAttribute('datetime', perseid.watchStartUtc)
  await expect(page.getByTestId('azimuth')).toHaveText('180°')
  await expect(page.getByTestId('altitude')).toHaveText('60°')
  await expect(page.getByLabel('Field of view', { exact: true })).toHaveValue('71')
  const panel = button(page, 'Perseids activity')
  if ((await panel.getAttribute('aria-expanded')) === 'false') await panel.click()
  await expect(page.getByLabel('Sky model', { exact: true })).toHaveValue('empirical')
  return clock.getAttribute('datetime')
}

test('Recipient restart', async ({ profile, browserName }) => {
  const path = join(process.env.EMBER_TRANSFER_FILES!, 'PER-empirical.emberwane.json')
  const input = readFileSync(path)
  const file: ScenarioFile = JSON.parse(input.toString('utf8'))
  const name = 'My private variation'
  const p = await profile.launch()
  await start(p)
  expect(await rows(p)).toEqual(empty)
  await importSky(p, path)
  await savedOpening(p)
  expect(await rows(p)).toEqual(empty)

  // Change the visible paths in the recipient's saved copy. The original
  // download and the subsequent private experiment must remain independent.
  await p.keyboard.press('t')
  await click(p, 'Explore', 'Save a copy')
  await nameSky(p, name)
  const saved = (await rows(p)).skies
  expect(saved).toHaveLength(1)
  const variation = {
    ...file.scenario,
    presentation: { ...file.scenario.presentation, paths: !file.scenario.presentation.paths },
  }
  expect(saved[0]!.scenario).toEqual(variation)
  await click(p, 'Inspect flight', 'Edit experiment')
  await trial(p, 710)
  await click(p, 'Close panel', 'Jump to experiment emission peak')
  await button(p, 'Play').focus()
  const before = await readings(p)
  expect(before).toMatchObject({
    Entry: perseid.id,
    'Flight model': 'Experiment',
    'Experiment calculation': 'Ready',
    Phase: 'Emission peak',
    'Emitted optical power': expect.stringMatching(/[1-9]/),
    'Received magnitude': expect.stringMatching(/\d+ mag/),
  })
  await expect(button(p, 'Save underlying sky')).toHaveAttribute('aria-description', /^Autosaved /)
  await expect
    .poll(async () => (await rows(p)).named[0]?.snapshot.investigation?.flight.trial?.massMg)
    .toBe(710)
  const committed = await rows(p)
  expect(committed.skies).toEqual(saved)
  expect(committed.unnamed).toEqual([])
  expect(committed.named).toHaveLength(1)
  expect(committed.named[0]).toMatchObject({
    owner: saved[0]!.id,
    snapshot: {
      kind: 'flight',
      investigation: { flight: { trial: { massMg: 710 }, entry: { id: perseid.id } } },
    },
  })

  const next = await profile.launch()
  await start(next)
  expect(await rows(next)).toEqual(committed)
  await openSky(next, name)
  const openingUtc = await savedOpening(next)
  const title = 'Summer trails'
  const output = join(directory, browserName + '-variation.emberwane.json')
  await downloadSky(next, name, title, output)
  const bytes = readFileSync(output)
  const expected = { ...file, title, scenario: variation }
  expect(bytes).toEqual(Buffer.from(JSON.stringify(expected, null, 2) + '\n'))
  await click(next, 'Close library')
  expect(await rows(next)).toEqual(committed)
  await resume(next, 'Flight', name)
  await expect(button(next, 'Play')).toBeEnabled()
  await button(next, 'Play').focus()
  const after = await readings(next)
  expect(after).toEqual(before)
  expect(await rows(next)).toEqual(committed)
  await click(next, 'Edit experiment')
  await expect(mass(next)).toHaveValue('710')
  expect(readFileSync(path)).toEqual(input)
  evidence({
    inputSHA256: sha256(input),
    outputSHA256: sha256(bytes),
    openingUtc,
    massMg: Number(await mass(next).inputValue()),
    before,
    after,
  })
})

if (process.env.EMBER_ENGINE === 'chromium') {
  test('Origin isolation', async ({ profile }) => {
    const name = 'Same local name'
    const path = join(directory, 'origin-transfer.emberwane.json')
    const p = await profile.launch()
    await start(p)
    const originalOrigin = new URL(p.url()).origin
    await click(p, 'Explore', 'Save current sky')
    await nameSky(p, name)
    await p.keyboard.press('t')
    await expect.poll(async () => (await rows(p)).named).toHaveLength(1)
    const stored = await rows(p)
    const original = stored.skies[0]!
    expect(stored.named[0]!.snapshot.scenario.presentation.paths).not.toBe(
      original.scenario.presentation.paths,
    )
    await downloadSky(p, name, 'Shared winter', path)
    const input = readFileSync(path)
    expect(JSON.parse(input.toString('utf8')).scenario).toEqual(original.scenario)

    // Reuse the same profile throughout. The second port serves identical
    // packaged bytes but has no authority over the first library.
    const other = await profile.launch(undefined, process.env.EMBER_SECOND_ORIGIN!)
    await start(other)
    const secondOrigin = new URL(other.url()).origin
    expect(secondOrigin).not.toBe(originalOrigin)
    expect(await rows(other)).toEqual(empty)
    await importSky(other, path)
    expect(await rows(other)).toEqual(empty)
    await click(other, 'Explore', 'Save a copy')
    await nameSky(other, name)
    const recipient = await rows(other)
    expect(recipient.skies).toHaveLength(1)
    expect(recipient.skies[0]!.id).not.toBe(original.id)
    expect(recipient.skies[0]!.scenario).toEqual(original.scenario)
    expect(recipient.named).toEqual([])
    expect(recipient.unnamed).toEqual([])

    const returned = await profile.launch()
    await start(returned)
    expect(new URL(returned.url()).origin).toBe(originalOrigin)
    expect(await rows(returned)).toEqual(stored)
    await resume(returned, 'Observation', name)
    expect(await rows(returned)).toEqual(stored)
    evidence({
      originalOrigin,
      secondOrigin,
      emptyOnArrival: true,
      transferredSHA256: sha256(input),
      originalIntact: true,
    })
  })
}
