import { expectFlightModel } from './tools'
import { openSubject } from './observationRoutes'
import { readFile } from 'node:fs/promises'
import { allowFault, expect, test, type Page } from '../tools/release/browser'
import { guideScenario } from './fixtures/guideScenario'
import { nameSky, rows, shareButton } from './fixtures/workspaceRows'
import { createScenario, type Scenario } from '../src/scenarios'
import { reviewSavedSky } from '../src/scenarios/file'

const button = (p: Page, name: string) => p.getByRole('button', { name, exact: true })
const clock = (p: Page) => p.getByLabel('Simulation UTC')
const fileButton = 'Open scenario file'
const name = 'Summer'
const file = reviewSavedSky(name, guideScenario('watchPerseids'))
const until = { timeout: 15000 }
async function click(p: Page, ...names: string[]) {
  for (const label of names) await button(p, label).click()
}
async function list(p: Page) {
  await click(p, 'Explore', 'My scenarios')
  await expect(button(p, fileButton)).toBeEnabled()
}
async function choose(p: Page, value: unknown = file, label = fileButton) {
  const chooser = p.waitForEvent('filechooser')
  await button(p, label).click()
  await (
    await chooser
  ).setFiles({
    name: 'same.emberwane.json',
    mimeType: 'application/json',
    buffer: Buffer.from(typeof value === 'string' ? value : JSON.stringify(value)),
  })
}
async function activate(p: Page) {
  await click(p, 'Open sky')
  await expect(p.getByRole('dialog')).toHaveCount(0, until)
}
async function begin(p: Page) {
  await p.goto('/')
  await click(p, 'Pause', 'Rewind 10 seconds')
}
async function save(p: Page, title: string) {
  await click(p, 'Explore', 'Save current sky')
  await nameSky(p, title)
}

test.use({ viewport: { width: 1280, height: 800 }, reducedMotion: 'reduce' })
test.beforeEach(async ({ page }) => begin(page))

test('sharing from Scenario restores the selected meteor and disclosure on Back or Cancel', async ({
  page: p,
}) => {
  test.slow()
  await click(p, 'Explore', 'Winter’s Last Light')
  await expect(p.getByRole('dialog')).toHaveCount(0, until)
  await click(p, 'Pause')
  await save(p, 'Winter')
  const held = await clock(p).getAttribute('datetime')
  await p.setViewportSize({ width: 844, height: 390 })
  await click(p, 'Explore', 'Scenario', 'All 3')
  const scenario = p.getByRole('dialog', { name: 'Scenario', exact: true })
  const second = scenario.getByRole('article').nth(1)
  const details = second.getByText('Details and actions', { exact: true })
  await details.click()
  const scroll = () => scenario.locator('.content').evaluate((el) => el.scrollTop)
  const offset = await scroll()
  expect(offset).toBeGreaterThan(0)
  const share = scenario.getByRole('button', { name: 'Share saved sky', exact: true })
  for (const leave of ['Go back', 'Cancel', 'Escape']) {
    await share.click()
    await expect(p.getByRole('textbox', { name: 'Scenario title' })).toBeFocused()
    if (leave === 'Escape') await p.keyboard.press('Escape')
    else await click(p, leave)
    await expect(share).toBeFocused()
    await expect(second).toHaveClass(/focused/)
    await expect(second.locator('details')).toHaveAttribute('open', '')
    await expect.poll(scroll).toBe(offset)
    await expect(clock(p)).toHaveAttribute('datetime', held!)
  }
})

test('the exported title and exact saved definition stay pinned while this tab edits and another renames', async ({
  page: p,
  context,
}) => {
  await save(p, 'Private name')
  await p.keyboard.press('t')
  await list(p)
  await shareButton(p, 'Private name').click()
  const title = p.getByRole('textbox', { name: 'Scenario title' })
  await expect(title).toBeFocused()
  await expect(p.getByRole('dialog')).toContainText('Your current changes are excluded')
  await expect(p.getByRole('dialog')).toContainText('41.8781° N')
  await expect(p.getByRole('dialog')).toContainText('87.6298° W')
  await expect(p.getByRole('dialog')).toContainText('180 m')
  const saved = (await rows(p)).skies[0]!
  await title.fill('   ')
  await expect(button(p, 'Download file')).toBeDisabled()
  await title.fill('Winter over the Valley')
  const other = await context.newPage()
  try {
    await begin(other)
    await list(other)
    await click(other, 'More actions for Private name', 'Rename')
    const rename = other.getByRole('textbox', { name: 'Name' })
    await rename.fill('Renamed locally')
    await rename.press('Enter')
    await expect.poll(async () => (await rows(other)).skies[0]?.name).toBe('Renamed locally')
  } finally {
    await other.close()
  }
  const download = p.waitForEvent('download')
  await click(p, 'Download file')
  const item = await download
  expect(item.suggestedFilename()).toBe('Winter-over-the-Valley.emberwane.json')
  const data = JSON.parse(await readFile(await item.path(), 'utf8'))
  expect(data).toEqual(reviewSavedSky('Winter over the Valley', saved.scenario))
  await expect(shareButton(p, 'Private name')).toBeFocused()
  await shareButton(p, 'Private name').click()
  await expect(p.getByRole('alert')).toContainText('changed')
  await click(p, 'Retry')
  await expect(button(p, 'More actions for Renamed locally')).toBeEnabled()
})

test('rejects malformed, oversized, private and incompatible content before any replacement', async ({
  page: p,
}) => {
  await list(p)
  const time = await clock(p).getAttribute('datetime')
  const original = await rows(p)
  const scenario = file.scenario
  let label = fileButton
  for (const [input, reason] of [
    ['{', /valid JSON/i],
    [' '.repeat(131073), /128 KiB/],
    [{ ...file, workspace: 'unpublished' }, /unexpected/i],
    [
      {
        ...file,
        scenario: {
          ...scenario,
          compatibility: { ...scenario.compatibility, generator: 'unpublished' },
        },
      },
      /generation revision/i,
    ],
    [{ ...file, fileVersion: 99 }, /file version/i],
  ] as const) {
    await choose(p, input, label)
    const dialog = p.getByRole('dialog', { name: fileButton })
    await expect(dialog.getByRole('alert')).toContainText(reason)
    await expect(dialog).not.toContainText('unpublished')
    await expect(button(p, 'Open sky')).toHaveCount(0)
    await expect(clock(p)).toHaveAttribute('datetime', time!)
    label = 'Choose another file'
    await expect(button(p, label)).toBeFocused()
  }
  await choose(p, file, label)
  await expect(button(p, 'Open sky')).toBeVisible()
  await p.keyboard.press('Escape')
  await expect(button(p, fileButton)).toBeFocused()
  await click(p, 'Close library')
  await expect(button(p, 'Explore')).toContainText('Geminids')
  expect(await rows(p)).toEqual(original)
})

test('canceling a file read cannot install a stale preview over the next selection', async ({
  page: p,
}) => {
  await list(p)
  await p.evaluate(() => {
    const read = File.prototype.arrayBuffer
    File.prototype.arrayBuffer = async function () {
      File.prototype.arrayBuffer = read
      await new Promise((resolve) => window.addEventListener('allow-read', resolve, { once: true }))
      const bytes = await read.call(this)
      document.body.dataset.completed = 'true'
      return bytes
    }
  })
  await choose(p)
  await expect(p.getByRole('status').filter({ hasText: 'Checking scenario file' })).toBeVisible()
  await click(p, 'Cancel')
  await choose(p, reviewSavedSky('Winter', guideScenario()))
  await expect(p.getByRole('heading', { name: 'Winter' })).toBeFocused()
  await p.evaluate(() => window.dispatchEvent(new Event('allow-read')))
  await expect(p.locator('body')).toHaveAttribute('data-completed', 'true')
  await expect(p.getByRole('heading', { name: 'Winter' })).toBeFocused()
  await click(p, 'Cancel')
  await expect(button(p, fileButton)).toBeFocused()
})

test('storage denial leaves file review and temporary opening available', async ({ page: p }) => {
  await p.evaluate(() => {
    IDBFactory.prototype.open = function () {
      throw new DOMException('Unavailable', 'SecurityError')
    }
  })
  await list(p)
  await expect(p.getByRole('alert')).toContainText(/storage|unavailable/i)
  await choose(p)
  await click(p, 'Cancel')
  await expect(button(p, fileButton)).toBeFocused()
  await expect(p.getByRole('alert')).toContainText(/storage|unavailable/i)
  await choose(p)
  await activate(p)
  await expect(button(p, 'Explore')).toContainText('Perseids')
  await click(p, 'Explore')
  await expect(button(p, 'Save a copy')).toHaveCount(0)
  await expect(p.getByRole('alert')).toContainText(/storage|unavailable/i)
  await expect(p.getByRole('dialog')).toContainText('Opened from file')
  await click(p, 'My scenarios')
  await expect(button(p, 'Retry')).toBeEnabled()
  await click(p, 'Back to Explore')
  await click(p, 'Close Explore')
  await expect(button(p, 'Play')).toBeVisible()
})

test('a matching title and an occupied unnamed draft confer no right to overwrite either sky', async ({
  page: p,
}) => {
  await save(p, name)
  await begin(p)
  await click(p, 'Geminids activity')
  const seed = p.getByLabel('Simulation seed', { exact: true })
  await seed.fill('-1')
  await seed.press('Enter')
  await list(p)
  await choose(p)
  await click(p, 'Open sky')
  await expect(p.getByRole('dialog', { name: 'Unsaved sky' })).toBeVisible()
  await click(p, 'Cancel')
  await expect(button(p, 'Open sky')).toBeEnabled()
  await click(p, 'Cancel', 'Close library')
  await expect(seed).toHaveValue('-1')
  await expect
    .poll(
      async () =>
        (await rows(p)).unnamed[0]?.snapshot.observation.drafts.find((d) => d.field === 'seed')
          ?.text,
    )
    .toBe('-1')
  await begin(p)
  const before = await rows(p)
  await list(p)
  await choose(p)
  await activate(p)
  expect(await rows(p)).toEqual(before)
  await p.keyboard.press('t')
  await expect(button(p, 'Review work')).toBeEnabled(until)
  await click(p, 'Review work', 'Save current work as a copy')
  const field = p.getByRole('textbox', { name: 'Name', exact: true })
  await expect(field).toHaveValue('Summer copy')
  await field.press('Enter')
  await expect(p.getByRole('dialog')).toHaveCount(0)
  const after = await rows(p)
  expect(after.skies).toContainEqual(before.skies[0])
  expect(after.unnamed).toEqual(before.unnamed)
  expect(after.named).toHaveLength(1)
  expect(after.skies.find((s) => s.name === 'Summer copy')?.scenario.opening).toEqual(
    file.scenario.opening,
  )
})

test('a relative opening survives a guide, Reset view and Save a copy after moving the camera', async ({
  page: p,
}) => {
  const { scenario } = file
  const opening: Scenario['opening'] = {
    ...scenario.opening,
    time: { kind: 'relative', offsetMs: -10500.125 },
    rate: 5,
    view: { azimuth: 90, altitude: 69, fov: 45 },
  }
  await list(p)
  await choose(p, { ...file, scenario: { ...scenario, opening } })
  await p.getByText('Scenario details', { exact: true }).click()
  await expect(p.getByRole('dialog')).toContainText('-10500.125 ms from start')
  await activate(p)
  await expect(button(p, 'Play')).toBeVisible()
  await expect(clock(p)).toHaveAttribute(
    'datetime',
    // The observation toolbar shows whole-second calendar ticks. The saved
    // opening below must still contain the exact fractional offset.
    new Date(scenario.sky.epochUtcMs - 11_000).toISOString(),
  )
  await p.keyboard.press('ArrowLeft')
  await click(p, 'Reset view')
  await expect(p.getByTestId('azimuth')).toHaveText('090°')
  await expect(p.getByLabel('Field of view', { exact: true })).toHaveValue('45')
  await click(p, 'Explore', 'Watch Geminids')
  // Let Explore's own Leave example action retire before using the header.
  await expect(p.getByRole('dialog')).toHaveCount(0)
  await click(p, 'Leave example', 'Forward 10 seconds')
  await p.keyboard.press('ArrowRight')
  await click(p, 'Explore')
  await expect(p.getByRole('dialog')).toContainText('Opened from file')
  await click(p, 'Save a copy')
  await expect(p.getByRole('checkbox', { name: 'Use current time and view' })).not.toBeChecked()
  await nameSky(p, 'My summer')
  const saved = await rows(p)
  expect(saved.skies[0]?.scenario).toEqual({ ...scenario, opening })
  expect(saved.unnamed).toEqual([])
  expect(saved.named).toEqual([])
})

test('terrain approval, cancellation and retry preserve the active and parked visits', async ({
  page: p,
}) => {
  test.slow()
  const { sky, presentation, opening } = file.scenario
  const target = createScenario({
    sky: { ...sky, landscapeId: 'mountain-valley' },
    presentation,
    opening,
  })
  if (!target.ok) throw Error('Missing valley scenario')
  await save(p, 'Original')
  await p.keyboard.press('t')
  await click(p, 'Explore', 'Watch Perseids', 'Pause')
  await save(p, 'Example sky')
  await p.keyboard.press('g')
  const prior = await clock(p).getAttribute('datetime')
  const image = /mountain-valley-(?:4096|8192)\.webp/
  let release!: () => void
  const gate = new Promise<void>((r) => (release = r))
  let attempts = 0
  await p.route(image, async (route) => {
    attempts++
    if (attempts === 1) {
      await gate
      await route.continue()
    } else if (attempts === 2) {
      allowFault(p, route.request().url())
      await route.abort()
    } else await route.continue()
  })
  async function approve() {
    await click(p, 'Open sky')
    await expect(p.getByRole('dialog')).toContainText('Example sky')
    await click(p, 'Discard and continue')
    await expect(p.getByRole('dialog')).toContainText('Original')
    await click(p, 'Discard and continue')
  }
  await list(p)
  await choose(p, reviewSavedSky('Valley', target.scenario))
  await expect(button(p, 'Open sky')).toBeVisible()
  expect(attempts).toBe(0)
  try {
    const pending = p.waitForRequest(image)
    await approve()
    await pending
    await click(p, 'Cancel')
    await expect(button(p, 'Open sky')).toBeEnabled()
  } finally {
    release()
  }
  await approve()
  await expect(p.getByRole('alert')).toBeVisible(until)
  await expect(clock(p)).toHaveAttribute('datetime', prior!)
  await click(p, 'Retry', 'Discard and continue', 'Discard and continue')
  await expect(p.getByRole('dialog')).toHaveCount(0, until)
  await click(p, 'Sky map 13 Aug 2026')
  await openSubject(p, 'Atmosphere')
  await expect(button(p, 'Sky conditions')).toContainText('Mountain Valley')
  await expect(button(p, 'Leave example')).toHaveCount(0)
  expect((await rows(p)).skies).toHaveLength(2)
})

test('saving an imported sky parked behind a guide never substitutes the guide camera or clock', async ({
  page: p,
}) => {
  const opening: Scenario['opening'] = {
    ...file.scenario.opening,
    time: { kind: 'relative', offsetMs: -1112.5 },
  }
  await list(p)
  await choose(p, { ...file, scenario: { ...file.scenario, opening } })
  await activate(p)
  await p.keyboard.press('t')
  await click(p, 'Forward 10 seconds')
  await p.keyboard.press('ArrowLeft')
  await click(p, 'Explore', 'Watch Geminids')
  await expect(p.getByRole('dialog')).toHaveCount(0)
  await click(p, 'Pause')
  await list(p)
  await choose(p, reviewSavedSky('Another night', guideScenario()))
  await click(p, 'Open sky')
  await expect(p.getByRole('dialog')).toContainText('previous observation')
  await click(p, 'Save and continue')
  await expect(p.getByRole('textbox', { name: 'Name' })).toHaveValue(name)
  await expect(p.getByRole('checkbox', { name: 'Use current time and view' })).toHaveCount(0)
  await nameSky(p, 'Parked summer')
  const saved = await rows(p)
  expect(saved.skies[0]?.scenario.opening).toEqual(opening)
  expect(saved.skies[0]?.scenario.sky.shower.id).toBe('PER')
  expect(saved.skies[0]?.scenario.presentation.paths).toBe(!file.scenario.presentation.paths)
  await click(p, 'Explore')
  await expect(p.getByRole('dialog')).toContainText('Another night')
})

test('canceling experiment replacement keeps the trial and the import preview', async ({
  page: p,
}) => {
  await click(p, 'Explore', 'Inspect a Geminid', 'Edit experiment')
  const mass = p.getByRole('spinbutton', { name: 'Mass', exact: true })
  await mass.fill('316')
  await mass.press('Enter')
  await expect(button(p, 'Loop experiment')).toBeEnabled(until)
  await click(p, 'Close panel', 'View example sky')
  await expect
    .poll(async () => (await rows(p)).unnamed[0]?.snapshot.previous?.flight.trial?.massMg, until)
    .toBe(316)
  await list(p)
  await choose(p)
  await click(p, 'Open sky')
  const confirmation = p.getByRole('dialog', { name: 'Change the observation?' })
  await expect(confirmation).toBeVisible()
  await confirmation.getByRole('button', { name: 'Cancel', exact: true }).click()
  await expect(confirmation).toHaveCount(0)
  await expect(button(p, 'Open sky')).toBeEnabled()
  await click(p, 'Cancel', 'Close library')
  await expect(button(p, 'Explore')).toContainText('Geminids')
  const panel = button(p, 'Geminids activity')
  if ((await panel.getAttribute('aria-expanded')) === 'false') await panel.click()
  await click(p, 'Restore last experiment')
  await expectFlightModel(p, 'experiment', until)
  await click(p, 'Edit experiment')
  await expect(mass).toHaveValue('316')
})

test('fast numerical autoplay is reviewed explicitly and preserves the requested sky model', async ({
  page: p,
}) => {
  const { sky, presentation, opening } = guideScenario()
  const target = createScenario({
    sky: { ...sky, model: 'thermal', minimumMg: 100 },
    presentation,
    opening: { ...opening, rate: 10, autoplay: true },
  })
  if (!target.ok) throw Error('Missing Thermal scenario')
  await list(p)
  await choose(p, reviewSavedSky('Fast', target.scenario))
  await expect(p.getByRole('dialog')).toContainText('Autoplay hides Thermal flights')
  await activate(p)
  await click(p, 'Pause', 'Geminids activity')
  await expect(p.getByLabel('Sky model', { exact: true })).toHaveValue('thermal')
  await expect(p.getByLabel('Playback speed', { exact: true })).toHaveValue('10')
  await expect(p.getByLabel('Night sky', { exact: true })).toHaveAttribute(
    'aria-busy',
    'false',
    until,
  )
  await click(p, 'Explore', 'Save a copy')
  await nameSky(p, 'Speed')
  expect((await rows(p)).skies[0]?.scenario).toEqual(target.scenario)
})

test('the atmospheric upgrade forks the stored sky, leaving the active workspace and edits alone', async ({
  page: p,
}) => {
  await list(p)
  await choose(p)
  await activate(p)
  await click(p, 'Explore', 'Save a copy')
  await nameSky(p, 'Archive')
  const old = (await rows(p)).skies[0]!
  expect(old.scenario).toEqual(file.scenario)
  await p.keyboard.press('t')
  await expect
    .poll(async () => (await rows(p)).named[0]?.snapshot.scenario.presentation.paths)
    .toBe(!old.scenario.presentation.paths)
  const before = await rows(p)
  await click(p, 'Explore', 'Save a copy')
  await p.getByRole('checkbox', { name: 'Use new atmosphere' }).check()
  await expect(p.getByRole('dialog')).toContainText('last saved sky')
  await nameSky(p, 'Modern')
  const next = await rows(p)
  expect(next.skies).toHaveLength(2)
  expect(next.skies.find((r) => r.id === old.id)).toEqual(old)
  expect(next.skies.find((r) => r.name === 'Modern')?.scenario).toEqual({
    ...old.scenario,
    formatVersion: 4,
    sky: { ...old.scenario.sky, atmosphere: 2 },
  })
  expect(next.named).toEqual(before.named)
  await click(p, 'Explore', 'Save a copy')
  await expect(p.getByRole('checkbox', { name: 'Use new atmosphere' })).not.toBeChecked()
  await nameSky(p, 'Live')
  const ordinary = await rows(p)
  expect(ordinary.skies.find((r) => r.name === 'Live')?.scenario).toMatchObject({
    formatVersion: 1,
    presentation: { paths: !old.scenario.presentation.paths },
  })
})

test('rail library keeps the reviewed import and its hold through cancellation and discard', async ({
  page: p,
}) => {
  await p.keyboard.press('t')
  await click(p, 'Play', 'Explore', 'Go to Library')
  const held = await clock(p).getAttribute('datetime')
  await choose(p)
  const review = p.getByRole('dialog', { name: 'Open scenario file' })
  await expect(review).toContainText(name)
  await click(p, 'Open sky')
  await expect(button(p, 'Cancel')).toBeFocused()
  await click(p, 'Cancel')
  await expect(review).toContainText(name)
  await expect(button(p, 'Open sky')).toBeEnabled()
  await expect(clock(p)).toHaveAttribute('datetime', held!)
  await click(p, 'Open sky', 'Save and continue')
  await expect(p.getByRole('textbox', { name: 'Name', exact: true })).toBeVisible()
  await expect(p.getByRole('navigation', { name: 'Workspace destinations' })).toHaveCount(0)
  await click(p, 'Cancel')
  await expect(review).toContainText(name)
  await expect(clock(p)).toHaveAttribute('datetime', held!)
  await click(p, 'Open sky', 'Discard and continue')
  await expect(p.getByRole('dialog')).toHaveCount(0, until)
  await expect(button(p, 'Explore')).toContainText('Perseids')
  expect((await rows(p)).skies).toHaveLength(0)
})
