import { openConditions } from '../e2e/observationRoutes'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { expect, test, type Page } from '../tools/release/browser'
import { sha256 } from '../tools/release/artifact'
import { engines } from '../tools/release/deviceCandidate'
import { readings } from '../tools/release/replayCases'
import {
  transferCases,
  transferStages,
  type Transfer,
  type TransferSample,
} from '../tools/release/transferCases'
import { nameSky, rows } from '../e2e/fixtures/workspaceRows'
import { lightingReferences } from '../e2e/fixtures/lighting'
import { primary, companion, revised } from '../e2e/fixtures/authored'
import { defaultAurora } from '../src/simulation/aurora/config'
import { reviewSavedSky } from '../src/scenarios/file'
import manifest from '../docs/gold/pre-gold/manifest.json' with { type: 'json' }

const engine = engines.find((e) => e === process.env.EMBER_ENGINE)
const stage = transferStages.find((s) => s === process.env.EMBER_TRANSFER_STAGE)
if (!engine || !stage) throw Error('Select a transfer engine and stage')
const directory = process.env.EMBER_TRANSFER_FILES!
const button = (p: Page, name: string) => p.getByRole('button', { name, exact: true })
const field = (p: Page, name: string) => p.getByLabel(name, { exact: true })
const empty = { skies: [], named: [], unnamed: [] }
const localName = 'Private rehearsal'
const privateSeed = 68432109
const invalidDraft = '4610735928'
async function click(p: Page, ...labels: string[]) {
  for (const label of labels) await button(p, label).click()
}
async function activity(p: Page, c: Transfer) {
  const toggle = button(p, c.name + ' activity')
  if ((await toggle.getAttribute('aria-expanded')) === 'false') await toggle.click()
}

async function opening(p: Page, c: Transfer) {
  await expect(p.getByRole('dialog')).toHaveCount(0)
  await expect(button(p, 'Play')).toBeVisible()
  await expect(field(p, 'Night sky')).toHaveAttribute('aria-busy', 'false')
  await expect(field(p, 'Simulation UTC')).toHaveAttribute('datetime', c.openingUtc)
  await expect(p.getByTestId('azimuth')).toHaveText(String(c.view.azimuth).padStart(3, '0') + '°')
  await expect(p.getByTestId('altitude')).toHaveText(c.view.altitude + '°')
  await expect(field(p, 'Field of view')).toHaveValue(String(c.view.fov))
  await expect(field(p, 'Playback speed')).toHaveValue('1')
  await activity(p, c)
  await expect(field(p, 'Sky model')).toHaveValue(c.model)
  if (c.version === 3) {
    await expect(p.getByText('23 generated · 2 authored')).toBeVisible()
    for (const name of ['North', 'South'])
      await expect(
        field(p, 'Local entry by UTC').locator('option').filter({ hasText: name }),
      ).toHaveCount(1)
  } else if (c.authored) {
    await expect(p.getByText('23 generated · 1 authored')).toBeVisible()
    await expect(
      field(p, 'Local entry by UTC').locator('option').filter({ hasText: 'Opening flash' }),
    ).toHaveCount(1)
  } else await expect(field(p, 'Min. mass')).toHaveValue('100')
  await expect(button(p, 'Restore last experiment')).toHaveCount(0)
  return {
    openingUtc: (await field(p, 'Simulation UTC').getAttribute('datetime'))!,
    view: {
      azimuth: Number.parseFloat(await p.getByTestId('azimuth').innerText()),
      altitude: Number.parseFloat(await p.getByTestId('altitude').innerText()),
      fov: Number(await field(p, 'Field of view').inputValue()),
    },
  }
}

async function peak(p: Page, c: Transfer, entry = c.entry) {
  if (c.version === 3) {
    await click(p, 'Explore', 'Authored meteors')
    const card = p.locator('article[data-event="' + entry + '"]')
    await card.getByRole('button', { name: 'Inspect', exact: true }).click()
    await click(p, 'Models', 'Jump to experiment emission peak', 'Watch')
  } else if (c.authored) {
    await click(p, 'All sky')
    const report = p.getByRole('group', { name: 'All sky timeline' })
    await expect(report.getByText('72 generated · 1 authored')).toBeVisible()
    await expect(report.getByTestId('sightings').locator('dd')).toHaveText(['1.57', '1'])
    await click(p, 'Next reference sighting')
    await expect(field(p, 'Flight time')).toHaveAttribute('aria-valuetext', '08:01:27.776 UTC')
    await click(p, 'Back to observation', 'Brightest received')
    await expect(field(p, 'Flight time')).toHaveAttribute('aria-valuetext', '08:01:27.779 UTC')
    await expect(p.getByTestId('received-mag')).toHaveText('−0.77')
    await click(p, 'Back to observation', 'Local entries', 'Brightest geometric peak')
  } else
    await click(p, 'Inspect flight', 'Models', 'Jump to ' + c.model + ' emission peak', 'Watch')
  await expect(field(p, 'Flight time')).toHaveAttribute(
    'aria-valuetext',
    c.peakUtc.slice(11, -1) + ' UTC',
  )
  await p.keyboard.press('s')
  const view = p.getByRole('region', { name: 'Current view', exact: true })
  await expect(view).toBeVisible()
  const stamp = await view.locator('.snapshot-head .ui-number').innerText()
  const peakUtc = stamp.replace(' ', 'T').replace(' UTC', 'Z')
  expect(peakUtc).toBe(c.peakUtc)
  const sample = await view.locator('dt').evaluateAll(
    (terms, keys) => {
      const data: Record<string, string> = {}
      for (const term of terms) {
        const key = term.textContent!.trim()
        if (!keys.includes(key)) continue
        const value = term.nextElementSibling!
        data[key] = (value.querySelector('[aria-hidden="true"]') ?? value).textContent!.trim()
      }
      return data
    },
    [...readings, 'Landscape', 'Aurora', 'Authored meteors'],
  )
  for (const key of readings) expect(sample[key], key).toBeTruthy()
  expect(sample.Entry).toBe(entry)
  expect(sample['Flight model']?.toLowerCase()).toBe(c.authored ? 'experiment' : c.model)
  if (c.version === 3) {
    await expect(view).toContainText(entry === primary ? 'North' : 'South')
    expect(sample.Aurora).toContain('Creative placement')
    expect(sample['Authored meteors']).toBe('2 in this sky')
  } else if (c.authored) await expect(view).toContainText('Opening flash')
  expect(sample.Landscape).toContain(c.shower === 'GEM' ? 'Open Prairie' : 'Mountain Valley')
  await p.keyboard.press('Escape')
  await expect(view).toHaveCount(0)
  return { peakUtc, readings: sample }
}

async function bothPeaks(p: Page, c: Transfer) {
  const north = await peak(p, c, primary)
  await click(p, 'Back to observation')
  const south = await peak(p, c, companion)
  expect(south.peakUtc).toBe(north.peakUtc)
  expect(south.readings['Emitted optical power']).toBe(north.readings['Emitted optical power'])
  return { ...north, companion: south.readings }
}

function pairedSky() {
  const scene = lightingReferences.D02()
  // Keep the two real schedules and use a whole-second opening so that
  // both the observation timer and the saved definition can be compared.
  return revised(scene, {
    opening: { ...scene.opening, time: { kind: 'relative', offsetMs: 4000 } },
  })
}

async function checkDisclosure(p: Page, action: 'Open sky' | 'Download file') {
  await expect(button(p, action)).toHaveAccessibleDescription(
    /exact aurora anchor.*41\.8781° N.*87\.6298° W.*180 m.*Original sources/,
  )
  const dialog = p.getByRole('dialog')
  await dialog.getByText('Review included meteors').click()
  await expect(dialog.getByText(/Original entry · /)).toHaveCount(2)
  for (const meteor of pairedSky().meteors!) {
    const { latitudeDeg, longitudeDeg } = meteor.placement!
    const row = dialog.getByRole('listitem').filter({ hasText: meteor.name! })
    await expect(row).toContainText(
      'Relocated entry · ' + latitudeDeg + '° N · ' + Math.abs(longitudeDeg) + '° W',
    )
  }
}

// Start with the v2 lighting reference. Configure the display in the real
// editor and save a v3 copy, then leave a different trial and seed in private
// work. Only the writer uses synthetic input. Readers always pick the original
// download on disk, including the title, envelope and compatibility stamps.
async function auroraPair(p: Page, c: Transfer, path: string) {
  const pair = pairedSky()
  await click(p, 'Explore', 'My scenarios')
  const chooser = p.waitForEvent('filechooser')
  await click(p, 'Open scenario file')
  await (
    await chooser
  ).setFiles({
    name: 'D02.emberwane.json',
    mimeType: 'application/json',
    buffer: Buffer.from(JSON.stringify(reviewSavedSky('North and south', pair))),
  })
  await click(p, 'Open sky', 'Explore', 'Aurora')
  const preset = field(p, 'Aurora preset')
  await preset.selectOption('creative')
  await preset.selectOption('curtain')
  const seed = p.getByRole('spinbutton', { name: 'Aurora seed' })
  await seed.fill('150')
  await seed.press('Enter')
  await click(p, 'Close sky controls', 'Explore', 'Save a copy')
  await nameSky(p, localName)
  const initial = await opening(p, c)
  const saved = (await rows(p)).skies[0]!.scenario
  expect(saved).toEqual({
    ...pair,
    formatVersion: 3,
    aurora: {
      ...defaultAurora(),
      enabled: true,
      seed: 150,
      placement: { kind: 'creative', anchor: pair.sky.site, bearingDeg: 0, distanceKm: 122 },
    },
  })
  const sample = await bothPeaks(p, c)
  await click(p, 'Edit experiment')
  const mass = p.getByRole('spinbutton', { name: 'Mass', exact: true })
  await mass.fill('880')
  await mass.press('Enter')
  await expect(button(p, 'Loop experiment')).toBeEnabled()
  await click(p, 'Back to observation', 'Explore', 'Aurora')
  await seed.fill('987')
  await seed.press('Enter')
  await expect
    .poll(async () => (await rows(p)).named[0])
    .toMatchObject({
      version: 4,
      snapshot: {
        previous: { flight: { trial: { massMg: 880 } } },
        scenario: { aurora: { seed: 987 } },
      },
    })
  await click(p, 'Explore', 'My scenarios', 'More actions for ' + localName, 'Export saved sky')
  await expect(p.getByRole('dialog')).toContainText('Your current changes are excluded')
  await checkDisclosure(p, 'Download file')
  await field(p, 'Scenario title').fill(c.title)
  const pending = p.waitForEvent('download')
  await click(p, 'Download file')
  const file = await pending
  expect(file.suggestedFilename()).toBe(c.file)
  await file.saveAs(path)
  const expected = { type: 'emberwane-scenario', fileVersion: 3, title: c.title, scenario: saved }
  expect(readFileSync(path)).toEqual(Buffer.from(JSON.stringify(expected, null, 2) + '\n'))
  return { ...sample, ...initial }
}

async function authoredPair(p: Page, c: Transfer, path: string) {
  await activity(p, c)
  await click(p, 'Inspect featured Geminid', 'Edit experiment')
  const mass = p.getByRole('spinbutton', { name: 'Mass', exact: true })
  await mass.fill('316')
  await mass.press('Enter')
  await click(p, 'Apply to sky')
  await p.getByRole('dialog').getByRole('button', { name: 'Apply to sky' }).click()
  await expect(button(p, 'Watch in sky')).toBeEnabled()
  await click(p, 'Back to observation', 'Explore', 'Authored meteors')
  const actions = p.getByRole('article').getByRole('button', { name: 'More', exact: true })
  await actions.click()
  await click(p, 'Rename')
  await field(p, 'Meteor name').fill('Opening flash')
  await click(p, 'Save name')
  await actions.click()
  await click(p, 'Duplicate')
  await p.getByRole('combobox', { name: 'Schedule atmospheric entry' }).selectOption('relative')
  await p.getByLabel('Seconds from scenario start').fill('120.125')
  await click(p, 'Location')
  await p.getByRole('combobox', { name: 'Entry location' }).selectOption('coordinates')
  await field(p, 'Latitude (°)').fill('42.2')
  await field(p, 'Longitude (°)').fill('-88.1')
  await click(p, 'Add duplicate')
  await expect(p.getByRole('article')).toHaveCount(2)
  await click(p, 'Close meteor dialog')
  const initial = await opening(p, c)
  await click(p, 'Explore', 'Save current sky')
  await nameSky(p, localName)
  const saved = (await rows(p)).skies[0]!.scenario
  expect(saved).toMatchObject({ formatVersion: 4, sky: { atmosphere: 2 } })
  expect(saved.meteors).toMatchObject([
    {
      version: 3,
      name: 'Opening flash',
      role: 'replacement',
      time: { kind: 'absolute' },
      experiment: { massMg: 316 },
    },
    {
      version: 3,
      name: 'Opening flash copy',
      role: 'addition',
      time: { kind: 'relative', offsetMs: 120125 },
      placement: { latitudeDeg: 42.2, longitudeDeg: -88.1 },
    },
  ])
  const sample = await peak(p, c, saved.meteors![0]!.id)
  await click(p, 'Edit experiment')
  await mass.fill('880')
  await mass.press('Enter')
  await expect(button(p, 'Loop experiment')).toBeEnabled()
  await click(
    p,
    'Back to observation',
    'Explore',
    'My scenarios',
    'More actions for ' + localName,
    'Export saved sky',
  )
  await expect(button(p, 'Download file')).toHaveAccessibleDescription(/Original sources/)
  await p.getByText('Review included meteors').click()
  await expect(p.getByRole('dialog')).toContainText('42.2° N · 88.1° W')
  await field(p, 'Scenario title').fill(c.title)
  const pending = p.waitForEvent('download')
  await click(p, 'Download file')
  const file = await pending
  expect(file.suggestedFilename()).toBe(c.file)
  await file.saveAs(path)
  expect(readFileSync(path)).toEqual(
    Buffer.from(
      JSON.stringify(
        { type: 'emberwane-scenario', fileVersion: 4, title: c.title, scenario: saved },
        null,
        2,
      ) + '\n',
    ),
  )
  return { ...sample, ...initial }
}

async function create(p: Page, c: Transfer, path: string) {
  if (c.version === 3) return auroraPair(p, c, path)
  if (c.authored) return authoredPair(p, c, path)
  await click(p, 'Explore', 'Watch ' + c.name, 'Pause', 'Rewind 10 seconds')
  if (c.landscapeId === 'mountain-valley') {
    await openConditions(p)
    const terrain = p.getByRole('combobox', { name: 'Landscape', exact: true })
    await terrain.selectOption(c.landscapeId)
    await expect(terrain).toHaveAttribute('aria-busy', 'false')
    await click(p, 'Back to sky map')
    await expect(button(p, 'Sky conditions')).toContainText('Mountain Valley')
  }
  await activity(p, c)
  await field(p, 'Min. mass').selectOption('100')
  await field(p, 'Sky model').selectOption(c.model)
  await field(p, 'Field of view').press('ArrowLeft')
  const initial = await opening(p, c)
  await click(p, 'Explore', 'Save current sky')
  await nameSky(p, localName)
  const saved = (await rows(p)).skies[0]!
  expect(saved.scenario.sky).toMatchObject({
    atmosphere: 2,
    site: manifest.guidedObservations.site,
    seed: manifest.guidedObservations.seed,
    conditions: { observerSeed: 1 },
    landscapeId: c.landscapeId,
    shower: { id: c.shower },
    model: c.model,
    minimumMg: 100,
  })
  expect(saved.scenario.opening).toEqual({
    time: { kind: 'absolute', utcMs: Date.parse(c.openingUtc) },
    view: c.view,
    rate: 1,
    autoplay: false,
  })
  const sample = await peak(p, c)

  // Create a private experiment on the original before downloading the public sky.
  await click(p, 'Edit experiment')
  const mass = p.getByRole('spinbutton', { name: 'Mass', exact: true })
  await mass.fill('316')
  await mass.press('Enter')
  await expect(button(p, 'Loop experiment')).toBeEnabled()
  await click(p, 'Close panel')
  const study = c.producer === 'chromium' && c.shower === 'GEM' && c.model === 'thermal'
  if (study) {
    await click(
      p,
      'Tools',
      'After flight',
      'Study recovery',
      'Observer B',
      'Target',
      'Custom at gaze',
      'Back to flight',
    )
  }
  await click(p, 'View example sky')

  // A working sky with a different applied seed and an unfinished draft must
  // never become the source of the file, even when it is the visible sky.
  await openConditions(p)
  const observer = field(p, 'Observer seed')
  await observer.fill(String(privateSeed))
  await observer.press('Enter')
  await observer.fill(invalidDraft)
  await observer.press('Enter')
  await expect(observer).toHaveAttribute('aria-invalid', 'true')
  await expect
    .poll(async () => (await rows(p)).named[0]?.snapshot)
    .toMatchObject({
      previous: {
        flight: { trial: { massMg: 316 } },
        ...(study ? { recovery: { slot: 'B', target: { hip: null } } } : {}),
      },
      scenario: { sky: { conditions: { observerSeed: privateSeed } } },
      observation: {
        drafts: [{ editor: 'conditions', field: 'observerSeed', text: invalidDraft }],
      },
    })
  const before = await rows(p)
  await click(p, 'Explore', 'My scenarios', 'More actions for ' + localName, 'Export saved sky')
  await expect(p.getByRole('dialog')).toContainText('Your current changes are excluded')
  const title = p.getByRole('textbox', { name: 'Scenario title', exact: true })
  await expect(title).toHaveValue(localName)
  await title.fill(c.title)
  const pending = p.waitForEvent('download')
  await click(p, 'Download file')
  const file = await pending
  expect(file.suggestedFilename()).toBe(c.file)
  await file.saveAs(path)
  // Compare the raw bytes, since JSON.parse alone could hide a second copy
  // of a field. Expected data comes from the initial save before any trial.
  const expected = {
    type: 'emberwane-scenario',
    fileVersion: 4,
    title: c.title,
    scenario: saved.scenario,
  }
  expect(readFileSync(path)).toEqual(Buffer.from(JSON.stringify(expected, null, 2) + '\n'))
  expect(await rows(p)).toEqual(before)
  return { ...sample, ...initial }
}

async function importFile(p: Page, c: Transfer, path: string) {
  await click(p, 'Explore', 'My scenarios')
  const chooser = p.waitForEvent('filechooser')
  await click(p, 'Open scenario file')
  await (await chooser).setFiles(path)
  const dialog = p.getByRole('dialog', { name: 'Open scenario file', exact: true })
  await expect(dialog).toContainText(c.title)
  await expect(dialog).toContainText('41.8781° N')
  await expect(dialog).toContainText('87.6298° W')
  await expect(dialog).toContainText('180 m')
  if (c.authored) await expect(dialog).toContainText('2 meteors · 1 replacement · 1 addition')
  if (c.version === 3) await checkDisclosure(p, 'Open sky')
  await click(p, 'Open sky')
  return opening(p, c)
}

async function receive(p: Page, c: Transfer, path: string) {
  const input = readFileSync(path)
  const file = JSON.parse(input.toString('utf8'))
  const initial = await importFile(p, c, path)
  expect(await rows(p)).toEqual(empty)
  const sample =
    c.version === 3
      ? await bothPeaks(p, c)
      : await peak(p, c, c.authored ? file.scenario.meteors[0].id : c.entry)
  await click(p, 'Back to observation')
  await p.keyboard.press('t')
  await click(p, 'Forward 10 seconds', 'Explore', 'Save a copy')
  const name = 'My variation'
  await nameSky(p, name)
  const local = await rows(p)
  expect(local.skies).toHaveLength(1)
  expect(local.skies[0]?.name).toBe(name)
  expect(local.skies[0]?.scenario).toEqual({
    ...file.scenario,
    presentation: { ...file.scenario.presentation, paths: !file.scenario.presentation.paths },
  })
  await importFile(p, c, path)
  expect((await rows(p)).skies).toEqual(local.skies)
  expect(readFileSync(path)).toEqual(input)
  return { ...sample, ...initial }
}

for (const c of transferCases(engine, stage)) {
  test(c.test, async ({ page: p }, info) => {
    // The common browser fixture checks origins. An upload to this origin
    // could otherwise look like an ordinary local application request.
    const unexpected: string[] = []
    p.context().on('request', (request) => {
      const url = new URL(request.url())
      if (url.protocol !== 'http:' && url.protocol !== 'https:') return
      const headers = JSON.stringify(request.headers())
      if (
        request.method() !== 'GET' ||
        request.postDataBuffer() ||
        url.search ||
        [localName, String(privateSeed), invalidDraft].some(
          (s) => headers.includes(s) || url.href.includes(s),
        )
      )
        unexpected.push(request.resourceType())
    })
    await p.goto('/')
    await click(p, 'Pause', 'Rewind 10 seconds')
    expect(await rows(p)).toEqual(empty)
    const path = join(directory, c.file)
    const result = c.action === 'export' ? await create(p, c, path) : await receive(p, c, path)
    expect(unexpected, 'Only static files may be requested').toEqual([])
    const bytes = readFileSync(path)
    const evidence: TransferSample = {
      ...result,
      sha256: sha256(bytes),
      bytes: bytes.byteLength,
    }
    info.annotations.push({ type: 'scenario-transfer', description: JSON.stringify(evidence) })
  })
}
