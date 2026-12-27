import { openConditions } from './observationRoutes'
import { readFile } from 'node:fs/promises'
import { test, expect, type Page } from '../tools/release/browser'
import { scanAccessibility } from '../tools/release/accessibility'
import { nameSky, openSky, rows } from './fixtures/workspaceRows'
import { winterSky } from '../src/observer/winterSky'
import { guideScenario } from './fixtures/guideScenario'
import { reviewSavedSky, type ScenarioFile } from '../src/scenarios/file'
import { createScenario, type Scenario } from '../src/scenarios'
import { createMeteor } from '../src/scenarios/meteors'
import { valid } from '../src/scenarios/meteors/fixture'
import { references, revised } from './fixtures/authored'
import { waitForSurvey } from './tools'

const button = (page: Page, name: string) => page.getByRole('button', { name, exact: true })
const field = (page: Page, name: string) => page.getByRole('textbox', { name, exact: true })
const dialog = (page: Page) => page.getByRole('dialog', { name: 'Scenario', exact: true })
const time = (page: Page) => page.getByLabel('Simulation UTC')
async function click(page: Page, ...names: string[]) {
  for (const name of names) await button(page, name).click()
}
async function begin(page: Page) {
  await page.goto('/')
  await click(page, 'Pause', 'Rewind 10 seconds')
  await waitForSurvey(page)
}
async function openFile(page: Page, sky: Scenario | Buffer) {
  await click(page, 'Explore', 'My scenarios')
  const file = page.waitForEvent('filechooser')
  await click(page, 'Open scenario file')
  await (
    await file
  ).setFiles({
    name: 'guide.emberwane.json',
    mimeType: 'application/json',
    buffer: Buffer.isBuffer(sky)
      ? sky
      : Buffer.from(JSON.stringify(reviewSavedSky('Shared night', sky))),
  })
  await click(page, 'Open sky')
  await expect(page.getByRole('dialog')).toHaveCount(0, { timeout: 15000 })
}
async function download(page: Page) {
  const event = page.waitForEvent('download')
  await click(page, 'Download file')
  const bytes = await readFile(await (await event).path())
  return { bytes, file: JSON.parse(bytes.toString('utf8')) as ScenarioFile }
}

test.use({ viewport: { width: 1280, height: 800 }, reducedMotion: 'reduce' })
test.beforeEach(async ({ page }) => begin(page))
test.afterEach(async ({ page }) => {
  expect(await page.pageErrors()).toEqual([])
  await expect(page.locator('vite-error-overlay')).toHaveCount(0)
})

test('temporary preview preserves the held observation and remains keyboard accessible', async ({
  page,
}) => {
  test.slow()
  const initial = await time(page).getAttribute('datetime')
  const before = await rows(page)
  await click(page, 'Explore', 'Scenario')
  await expect(dialog(page)).toContainText('Apply to sky')
  await scanAccessibility(page, 'Scenario overview')
  await button(page, 'Edit opening').press('Enter')
  await expect(button(page, 'Play preview')).toBeEnabled()
  await scanAccessibility(page, 'Opening editor')
  await field(page, 'Date (UTC)').fill('2026-02-30')
  await expect(button(page, 'Apply opening')).toBeDisabled()
  await expect(field(page, 'Date (UTC)')).toHaveAttribute('aria-invalid', 'true')
  await click(page, 'Copy live time', 'From start')
  await field(page, 'Seconds from start').fill('-4.875')
  await click(page, 'Camera')
  await field(page, 'Azimuth').fill('52')
  await click(page, 'Portrait', 'Play preview')
  await expect(page.getByRole('slider', { name: 'Preview position' })).not.toHaveValue('0')
  await click(page, 'Pause preview')
  await page.getByRole('group', { name: 'Preview sky' }).press('ArrowRight')
  await expect(dialog(page)).toContainText('Looking around')
  await expect(field(page, 'Azimuth')).toHaveValue('52')
  await click(page, 'Use preview camera')
  await expect(field(page, 'Azimuth')).not.toHaveValue('52')
  await click(page, 'Hide preview controls')
  await expect(button(page, 'Show controls')).toBeFocused()
  await page.keyboard.press('Escape')
  await expect(button(page, 'Hide preview controls')).toBeVisible()
  await page.keyboard.press('Escape')
  await expect(button(page, 'Keep editing')).toBeFocused()
  await click(page, 'Discard edit')
  await expect(button(page, 'Edit opening')).toBeVisible()
  await page.keyboard.press('Escape')
  await expect(time(page)).toHaveAttribute('datetime', initial!)
  await expect(button(page, 'Play')).toBeVisible()
  await expect.poll(() => rows(page)).toEqual(before)
})

test('an explicit opening survives a save and restart while ordinary updates, looking around and Replay keep its rule', async ({
  page,
}) => {
  test.slow()
  await click(page, 'Explore', 'Save current sky')
  await nameSky(page, 'First night')
  const initial = (await rows(page)).skies[0]!
  await click(page, 'Explore', 'Scenario', 'Edit opening', 'From start')
  await field(page, 'Seconds from start').fill('5.876')
  await click(page, 'Camera')
  await field(page, 'Azimuth').fill('95')
  await field(page, 'Altitude').fill('12')
  await field(page, 'Vertical FOV').fill('66')
  await click(page, 'Time')
  await page.getByRole('combobox', { name: 'Opening speed' }).selectOption('0.25')
  await click(page, 'Apply opening')
  await expect(dialog(page)).toContainText('Unsaved changes')
  expect((await rows(page)).skies[0]).toEqual(initial)
  await click(page, 'Save changes')
  await expect(dialog(page)).toHaveCount(0)
  const opening = {
    view: { azimuth: 95, altitude: 12, fov: 66 },
    time: { kind: 'relative', offsetMs: 5876 },
    rate: 0.25,
    autoplay: false,
  }
  await expect.poll(async () => (await rows(page)).skies[0]?.scenario.opening).toEqual(opening)
  await click(page, 'Forward 10 seconds')
  await page.keyboard.press('t')
  await click(page, 'Explore', 'Save changes')
  await expect(page.getByRole('dialog')).toHaveCount(0)
  expect((await rows(page)).skies[0]!.scenario.opening).toEqual(opening)
  await begin(page)
  await openSky(page, 'First night')
  await expect(button(page, 'Play')).toBeVisible()
  await expect(page.getByTestId('azimuth')).toHaveText('095°')
  await click(page, 'Forward 10 seconds', 'Explore', 'Scenario', 'Replay opening')
  await expect(button(page, 'Pause')).toBeVisible()
  await expect(page.getByLabel('Playback speed')).toHaveValue('0.25')
  await expect(time(page)).toHaveAttribute('datetime', /08:01:2[56]/)
})

// The original 316 mg crossing and a second copy placed over the observer, 15 s later.
function twoGeminids() {
  const basis = references.A01()
  const source = basis.meteors![0]!
  const { compatibility: _compatibility, version: _version, ...values } = source
  const { latitudeDeg, longitudeDeg } = basis.sky.site
  const copy = valid(
    createMeteor(
      {
        ...values,
        id: 'authored:overhead',
        role: 'addition',
        placement: { latitudeDeg, longitudeDeg },
        time: { kind: 'absolute', utcMs: source.source.utcMs + 15_000 },
      },
      basis.sky.epochUtcMs,
    ),
  )
  return revised(basis, { meteors: [source, copy.definition] })
}

test('one framing command respects the lead, the parked draft and the last successful opening', async ({
  page,
}) => {
  await openFile(page, twoGeminids())
  await click(page, 'Scenario overview', 'Edit opening', 'Meteor')
  await expect(button(page, 'Play preview')).toBeEnabled()
  const lead = page.getByLabel('Lead time (s)', { exact: true })
  const frame = button(page, 'Frame for opening')
  const cue = page.getByRole('group', { name: 'Event sequence' }).getByRole('status')
  await expect(frame).toHaveCount(1)
  await lead.fill('7')
  await frame.click()
  const stamp = dialog(page).locator('.readout strong')
  await expect(stamp).toHaveText('08:01:34.997 UTC')
  await expect(cue).toContainText('7 s before first light')
  await lead.fill('4.125')
  await expect(cue).not.toContainText('7 s before first light')
  await expect(dialog(page)).toContainText('Lead not applied')
  await click(page, 'Go to Library', 'Go to Opening')
  await expect(lead).toHaveValue('4.125')
  await expect(stamp).toHaveText('08:01:34.997 UTC')
  await expect(dialog(page)).toContainText('Lead not applied')
  await frame.click()
  await expect(stamp).toHaveText('08:01:37.872 UTC')
  await lead.fill('0')
  await frame.click()
  await expect(stamp).toHaveText('08:01:41.997 UTC')
  for (const invalid of ['', 'bad', '3.0001', '-1', '999999999999999']) {
    await lead.fill(invalid)
    await expect(frame).toBeDisabled()
    await expect(lead).toHaveAttribute('aria-invalid', 'true')
    await expect(stamp).toHaveText('08:01:41.997 UTC')
  }
  await lead.press('Escape')
  await expect(lead).toHaveValue('0')
  await lead.fill('7')
  await frame.click()
  await lead.fill('oops')
  await expect(button(page, 'Apply opening')).toHaveAccessibleDescription(/08:01:34.997 UTC/)
  await click(page, 'Apply opening')
  await expect(dialog(page)).toContainText('08:01:34.997 UTC')
})

test('received peak feedback uses the rehearsal camera and follows the preview shape', async ({
  page,
}) => {
  await openFile(page, twoGeminids())
  await click(page, 'Scenario overview', 'Edit opening', 'Meteor')
  await expect(button(page, 'Play preview')).toBeEnabled()
  const strip = page.getByRole('group', { name: 'Event sequence' })
  const status = strip.getByRole('status')
  const preview = page.getByRole('group', { name: 'Preview sky' })
  const event = strip.getByRole('button', { name: /^Go to .*Event 2/ })
  const camera = await preview.textContent()
  await event.click()
  await expect(status).toContainText('Outside this frame')
  await expect(preview).toHaveText(camera!)
  await click(page, 'Camera')
  await field(page, 'Altitude').fill('50')
  await click(page, 'Landscape')
  await event.click()
  await expect(status).toContainText('Peak ')
  await expect(status).not.toContainText('Outside this frame')
  const cursor = page.getByLabel('Preview position')
  const at = await cursor.inputValue()
  await preview.press('ArrowDown')
  await expect(status).toContainText('Outside this frame')
  await expect(cursor).toHaveValue(at)
  await expect(field(page, 'Altitude')).toHaveValue('50')
  // Looking across the near-zenith track, the same peak fits a wider camera
  // but falls outside the narrow portrait crop.
  await field(page, 'Azimuth').fill('90')
  await field(page, 'Altitude').fill('90')
  await field(page, 'Vertical FOV').fill('16')
  await click(page, 'Meteor', 'Preview peak')
  await expect(status).toContainText('Peak ')
  await expect(status).not.toContainText('Outside this frame')
  const looking = await preview.textContent()
  await click(page, 'Portrait')
  await expect(status).toContainText('Outside this frame')
  await expect(cursor).toHaveValue(at)
  await expect(preview).toHaveText(looking!)
  await click(page, 'Landscape')
  await expect(status).not.toContainText('Outside this frame')
})

test('a hidden meteor explains why the rehearsal did not seek', async ({ page }) => {
  await openFile(page, references.A07())
  await click(page, 'Scenario overview', 'Edit opening', 'Meteor')
  await expect(button(page, 'Play preview')).toBeEnabled()
  const strip = page.getByRole('group', { name: 'Event sequence' })
  await strip.getByRole('button', { name: /^Go to .*Event 1/ }).click()
  await expect(strip.getByRole('status')).toHaveText('No emitted light')
  await expect(button(page, 'Frame for opening')).toBeDisabled()
  await expect(page.getByLabel('Preview position')).toHaveValue('0')
})

test('attached opening makes room for the selection and correction without losing the timeline', async ({
  page,
}) => {
  await openFile(page, twoGeminids())
  await click(page, 'Scenario overview', 'Edit opening', 'Meteor', 'Attach timeline')
  const select = page.getByRole('combobox', { name: 'Meteor', exact: true })
  const lead = page.getByLabel('Lead time (s)', { exact: true })
  const strip = page.getByRole('group', { name: 'Event sequence' })
  for (const [width, height] of [
    [390, 844],
    [844, 390],
    [568, 320],
  ] as const) {
    await page.setViewportSize({ width, height })
    await click(page, 'Time', 'Meteor')
    await expect(select).toBeInViewport({ ratio: 1 })
    await lead.fill('-1')
    await expect(lead).toBeInViewport({ ratio: 1 })
    await expect(dialog(page).getByRole('alert')).toBeInViewport({ ratio: 1 })
    const apply = button(page, 'Apply opening')
    await expect(apply).toBeInViewport({ ratio: 1 })
    await expect(apply).toHaveAccessibleDescription(/Lead not applied.*Apply keeps .* UTC/)
    if (height === 320) await expect(apply.getByText(/ UTC$/)).toBeInViewport({ ratio: 1 })
    await lead.press('Escape')
    await click(page, 'Fold panel')
    await expect(strip.locator('.event-frame').first()).toBeVisible()
    await expect(strip.getByRole('button', { name: /^Go to .*Event 2/ })).toHaveAttribute(
      'aria-pressed',
      'true',
    )
    await click(page, 'Reopen panel')
    await expect(button(page, 'Detach timeline')).toBeInViewport()
    await expect(button(page, 'Play preview')).toBeInViewport()
  }
})

test('Winter’s Last Light, alternate-site preview and a separate recipient copy', async ({
  page,
  browser,
}) => {
  test.slow()
  await click(page, 'Explore', 'Winter’s Last Light')
  await expect(page.getByRole('dialog')).toHaveCount(0, { timeout: 15000 })
  await click(page, 'Pause', 'Explore', 'Scenario')
  await click(page, 'All 3')
  await expect(dialog(page).getByRole('article')).toHaveCount(3)
  await expect(dialog(page)).not.toContainText('Unsaved changes')
  const lastLight = dialog(page).getByRole('article', { name: /^Last light/ })
  await lastLight.getByRole('button', { name: 'Frame for opening · 3 s lead' }).click()
  await expect(field(page, 'Seconds from start')).toBeVisible()
  await expect(button(page, 'Play preview')).toBeEnabled()
  await click(page, 'Portrait')
  await lastLight.getByRole('button', { name: 'Preview peak' }).click()
  await expect(dialog(page)).toContainText('Before opening')
  await click(page, 'Cancel', 'Save current sky')
  await nameSky(page, 'Valley')
  const stored = (await rows(page)).skies[0]!
  expect(stored.scenario).toEqual(winterSky())
  await click(page, 'Explore', 'Scenario', 'Share saved sky')
  await field(page, 'Scenario title').fill('A remote night')
  await page.getByLabel('Choose another location').check()
  await field(page, 'Latitude').fill('120')
  await expect(button(page, 'Download file')).toBeDisabled()
  await field(page, 'Latitude').fill('60')
  await field(page, 'Longitude').fill('15')
  await click(page, 'Preview shared sky')
  await expect(button(page, 'Play preview')).toBeEnabled()
  await expect(dialog(page).getByText('Below the horizon', { exact: true })).toHaveCount(3)
  await expect(page.locator('dialog.library[open]')).toHaveCSS('opacity', '0')
  await field(page, 'Azimuth').fill('72')
  await click(page, 'Use in file')
  await expect(field(page, 'Scenario title')).toHaveValue('A remote night')
  await expect(page.getByText(/exact aurora anchor/).first()).toBeVisible()
  const { file, bytes } = await download(page)
  expect(file.title).toBe('A remote night')
  expect(file.scenario).toEqual({
    ...stored.scenario,
    sky: { ...stored.scenario.sky, site: { latitudeDeg: 60, longitudeDeg: 15, elevationM: 180 } },
    opening: { ...stored.scenario.opening, view: { ...stored.scenario.opening.view, azimuth: 72 } },
  })
  expect((await rows(page)).skies[0]).toEqual(stored)
  await click(page, 'Leave example')
  await expect(button(page, 'Play')).toBeVisible()
  const recipient = await browser.newPage()
  try {
    await begin(recipient)
    await openFile(recipient, bytes)
    await expect(button(recipient, 'Pause')).toBeVisible()
    await click(recipient, 'Pause', 'Explore', 'Scenario', 'Save a copy')
    await nameSky(recipient, 'My copy')
    expect((await rows(recipient)).skies[0]?.scenario).toEqual(file.scenario)
    expect((await rows(page)).skies).toEqual([stored])
  } finally {
    await recipient.close()
  }
})

test('canceling a shared preview across landscapes keeps the parked sky, title and camera', async ({
  page,
}) => {
  test.slow()
  const before = await time(page).getAttribute('datetime')
  const camera = await page.getByTestId('azimuth').innerText()
  await click(page, 'Explore', 'Winter’s Last Light')
  await expect(page.getByRole('dialog')).toHaveCount(0, { timeout: 15000 })
  await click(page, 'Explore', 'Save current sky')
  await nameSky(page, 'Snow')
  await click(page, 'Leave example')
  await expect(button(page, 'Play')).toBeVisible()
  await click(page, 'Explore', 'My scenarios', 'Share')
  await field(page, 'Scenario title').fill('My export')
  const stored = await rows(page)
  await click(page, 'Preview shared sky')
  await expect(button(page, 'Play preview')).toBeEnabled()
  await click(page, 'Play preview')
  await page.keyboard.press('Escape')
  await expect(field(page, 'Scenario title')).toHaveValue('My export')
  await expect(button(page, 'Preview shared sky')).toBeFocused()
  await click(page, 'Cancel', 'Close library')
  await expect(time(page)).toHaveAttribute('datetime', before!)
  await expect(page.getByTestId('azimuth')).toHaveText(camera)
  expect(await rows(page)).toEqual(stored)
})

test('omitting an inactive creative display strips only the exported anchor and its settings', async ({
  page,
}) => {
  const winter = winterSky()
  const guide = guideScenario()
  const input = createScenario({
    sky: guide.sky,
    opening: guide.opening,
    presentation: guide.presentation,
    aurora: { ...winter.aurora!, enabled: false },
  })
  if (!input.ok) throw Error('Guide failed')
  await openFile(page, input.scenario)
  await click(page, 'Explore', 'Save a copy')
  await nameSky(page, 'Dark')
  await click(page, 'Explore', 'Scenario', 'Share saved sky')
  const choice = page.getByRole('checkbox', {
    name: 'Exclude inactive aurora settings and anchor from this file',
  })
  await choice.check()
  const { file } = await download(page)
  expect(file.fileVersion).toBe(1)
  expect(file.scenario).toEqual(guide)
  expect((await rows(page)).skies[0]?.scenario).toEqual(input.scenario)
})

test('numerical preview survives rotation, then graphics loss releases the hold and preserves the sky', async ({
  page,
}) => {
  test.slow()
  const guide = guideScenario()
  const newSky = createScenario({
    sky: { ...guide.sky, model: 'thermal' },
    opening: guide.opening,
    presentation: guide.presentation,
  })
  if (!newSky.ok) throw Error('Guide failed')
  await openFile(page, newSky.scenario)
  const before = await time(page).getAttribute('datetime')
  await page.setViewportSize({ width: 390, height: 844 })
  await click(page, 'More', 'Scenario', 'Edit opening')
  await expect(button(page, 'Play preview')).toBeEnabled({ timeout: 15000 })
  await click(page, 'Play preview')
  await page.waitForTimeout(1100)
  await click(page, 'Pause preview')
  await click(page, 'Camera')
  await field(page, 'Altitude').fill('34')
  for (const [width, height] of [
    [320, 568],
    [568, 320],
    [844, 390],
    [390, 844],
  ] as const) {
    await page.setViewportSize({ width, height })
    await expect(field(page, 'Altitude')).toHaveValue('34')
    await expect(button(page, 'Apply opening')).toBeInViewport()
    await expect(button(page, 'Play preview')).toBeInViewport()
    await expect
      .poll(() => dialog(page).evaluate((el) => el.scrollWidth <= el.clientWidth))
      .toBe(true)
  }
  await page.evaluate(
    () =>
      new Promise<void>((resolve, reject) => {
        const canvas = document.querySelector('canvas')!
        const ext = canvas.getContext('webgl2')!.getExtension('WEBGL_lose_context')!
        const timeout = setTimeout(() => reject(Error('Context lost')), 10000)
        canvas.addEventListener(
          'webglcontextlost',
          () => setTimeout(() => ext.restoreContext(), 60),
          { once: true },
        )
        canvas.addEventListener(
          'webglcontextrestored',
          () => {
            clearTimeout(timeout)
            resolve()
          },
          { once: true },
        )
        ext.loseContext()
      }),
  )
  await expect(dialog(page)).toHaveCount(0)
  await expect(time(page)).toHaveAttribute('datetime', before!)
  await expect(button(page, 'Play')).toBeVisible()
})

test('only an applied opening enters private work and restoring it cannot silently replace the saved one', async ({
  page,
}) => {
  test.slow()
  await click(page, 'Explore', 'Save current sky')
  await nameSky(page, 'Star trail')
  const original = (await rows(page)).skies[0]!
  await click(page, 'Explore', 'Scenario', 'Edit opening', 'From start')
  const seconds = field(page, 'Seconds from start')
  await seconds.fill('-')
  await seconds.press('Escape')
  await expect(seconds).toHaveAttribute('aria-invalid', 'false')
  await seconds.fill('-2.5')
  await click(page, 'Apply opening', 'Close scenario')
  const changed = { ...original.scenario.opening, time: { kind: 'relative', offsetMs: -2500 } }
  await expect
    .poll(async () => (await rows(page)).named[0]?.snapshot.scenario.opening, { timeout: 12000 })
    .toEqual(changed)
  await click(page, 'Explore', 'Scenario', 'Edit opening')
  await click(page, 'Camera')
  await field(page, 'Azimuth').fill('56')
  await click(page, 'Play preview', 'Cancel', 'Close scenario')
  await begin(page)
  await click(page, 'Explore', 'My scenarios', 'Resume Observation · Star trail')
  await expect(page.getByRole('dialog')).toHaveCount(0)
  await click(page, 'Explore', 'Scenario')
  await expect(dialog(page)).toContainText('-2.500 s from start')
  await click(page, 'Save changes')
  const opt = page.getByRole('checkbox', {
    name: 'Replace the saved opening with this workspace’s opening',
  })
  await expect(opt).not.toBeChecked()
  expect((await rows(page)).skies[0]).toEqual(original)
  await opt.check()
  await click(page, 'Save changes')
  await expect.poll(async () => (await rows(page)).skies[0]?.scenario.opening).toEqual(changed)
})

test('a retained relative opening follows a new start without replacing the named original', async ({
  page,
}) => {
  const guide = guideScenario()
  const input = {
    ...guide,
    opening: { ...guide.opening, time: { kind: 'relative' as const, offsetMs: 4250 } },
  }
  await openFile(page, input)
  await click(page, 'Explore', 'Save a copy')
  await nameSky(page, 'Original')
  await click(page, 'Explore', 'Scenario')
  await dialog(page)
    .getByRole('button', { name: /Observation settings/ })
    .click()
  await expect(page.getByLabel('Keep scenario opening')).toBeChecked()
  await page.getByLabel('Start time (UTC)', { exact: true }).fill('08:02:20')
  await click(page, 'Restart observation')
  await expect(page.getByRole('dialog')).toHaveCount(0)
  await click(page, 'Explore', 'Scenario')
  await expect(dialog(page)).toContainText('08:02:24.250 UTC')
  await click(page, 'Save current sky')
  await nameSky(page, 'Later sky')
  const results = await rows(page)
  expect(results.skies.find((s) => s.name === 'Original')?.scenario).toEqual(input)
  expect(results.skies.find((s) => s.name === 'Later sky')?.scenario.opening).toEqual(input.opening)
})

test('concurrent opening edits preserve the winning tab and allow an independent variation', async ({
  page,
  context,
}) => {
  test.slow()
  await click(page, 'Explore', 'Save current sky')
  await nameSky(page, 'Original sky')
  const other = await context.newPage()
  try {
    await begin(other)
    await openSky(other, 'Original sky')
    for (const [p, az] of [
      [page, '17'],
      [other, '216'],
    ] as const) {
      await click(p, 'Explore', 'Scenario', 'Edit opening')
      await click(p, 'Camera')
      await field(p, 'Azimuth').fill(az)
      await click(p, 'Apply opening')
    }
    await click(page, 'Save changes')
    await expect
      .poll(async () => (await rows(page)).skies[0]?.scenario.opening.view.azimuth)
      .toBe(17)
    await click(other, 'Save changes')
    // The independently owned checkpoint may also announce its own conflict.
    const conflict = other
      .getByRole('dialog')
      .filter({ has: other.getByRole('button', { name: 'Close library' }) })
    await expect(conflict.getByRole('alert').filter({ hasText: /newer version/ })).toHaveText(
      'A newer version is already saved in this browser.',
    )
    await conflict.getByRole('button', { name: 'Save a copy', exact: true }).click()
    await nameSky(other, 'Second opening')
    const list = await rows(other)
    expect(list.skies.find((s) => s.name === 'Original sky')?.scenario.opening.view.azimuth).toBe(
      17,
    )
    expect(list.skies.find((s) => s.name === 'Second opening')?.scenario.opening.view.azimuth).toBe(
      216,
    )
  } finally {
    await other.close()
  }
})

test('a failed or canceled preview cannot install a borrowed landscape or write the working position', async ({
  page,
}) => {
  test.slow()
  await click(page, 'Explore', 'Winter’s Last Light')
  await expect(page.getByRole('dialog')).toHaveCount(0, { timeout: 15000 })
  await click(page, 'Explore', 'Save current sky')
  await nameSky(page, 'Winter')
  await click(page, 'Leave example')
  await expect(button(page, 'Play')).toBeVisible()
  const stored = await rows(page)
  const before = await time(page).getAttribute('datetime')
  await page.evaluate(() => {
    let calls = 0
    Worker.prototype.postMessage = new Proxy(Worker.prototype.postMessage, {
      apply(send, worker: Worker, args) {
        const job = args[0]
        if (job?.model === 'experiment' && job.entry) {
          calls++
          if (calls === 1) {
            setTimeout(
              () =>
                worker.dispatchEvent(
                  new MessageEvent('message', {
                    data: { serial: job.serial, error: 'Preview failed' },
                  }),
                ),
              10,
            )
            return
          }
          if (calls === 2) return
        }
        return Reflect.apply(send, worker, args)
      },
    })
  })
  await click(page, 'Explore', 'My scenarios', 'Share', 'Preview shared sky')
  await expect(dialog(page).getByRole('alert')).toContainText('could not be calculated')
  await click(page, 'Retry preview')
  await expect(dialog(page).getByRole('status')).toContainText('Preparing meteors')
  await dialog(page).getByRole('button', { name: 'Cancel', exact: true }).click()
  await click(page, 'Preview shared sky')
  await expect(button(page, 'Play preview')).toBeEnabled({ timeout: 12000 })
  await click(page, 'Close scenario', 'Cancel', 'Close library')
  await expect(time(page)).toHaveAttribute('datetime', before!)
  expect(await rows(page)).toEqual(stored)
})

test('two coincident entries remain accessible and report numerical suspension and geographic occlusion separately', async ({
  page,
}) => {
  const winter = winterSky()
  const [first, second] = winter.meteors!
  const candidate = {
    ...winter,
    opening: { ...winter.opening, rate: 10, autoplay: false },
    meteors: [first!, { ...second!, time: first!.time }],
  }
  await openFile(page, candidate)
  await click(page, 'Explore', 'Scenario')
  const popup = dialog(page)
  await expect(popup).toContainText('hides authored flights')
  await expect(popup.getByText('Overlaps another meteor', { exact: true })).toHaveCount(2)
  const strip = popup.getByRole('group', { name: 'Event sequence' })
  await expect(strip.getByRole('button', { name: /^Go to / })).toHaveCount(2)
  await click(page, 'All 2')
  await strip.getByRole('button', { name: /^Go to Through the veil/ }).press('Enter')
  await expect(popup.getByRole('article').last()).toBeFocused()
  await popup
    .getByRole('article')
    .last()
    .getByRole('button', { name: 'Inspect', exact: true })
    .click()
  // The preparation dialog also offers Back while the flight is loading.
  await expect(page.getByRole('dialog')).toHaveCount(0, { timeout: 15000 })
  const flight = page.getByRole('region', { name: 'Flight inspection', exact: true })
  await expect(
    flight.getByRole('button', { name: 'Back to observation', exact: true }),
  ).toBeVisible()
  await expect(
    page.getByText('Through the veil · Authored Geminid 2 of 2', { exact: true }),
  ).toBeVisible()
})

test('the keyboard can cover a portrait preview without hiding the opening field or its error', async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 844 })
  await click(page, 'More', 'Scenario', 'Edit opening')
  await expect(button(page, 'Play preview')).toBeEnabled()
  await click(page, 'Camera')
  const fieldOfView = field(page, 'Vertical FOV')
  await fieldOfView.fill('125')
  await page.evaluate(() => {
    const viewport = window.visualViewport!
    Object.defineProperty(viewport, 'height', { configurable: true, value: 345 })
    viewport.dispatchEvent(new Event('resize'))
  })
  await expect(fieldOfView).toBeInViewport()
  await expect(dialog(page).getByRole('alert')).toBeInViewport()
  await expect(button(page, 'Apply opening')).toBeDisabled()
  await fieldOfView.press('Escape')
  await expect(fieldOfView).toHaveAttribute('aria-invalid', 'false')
  await expect(button(page, 'Apply opening')).toBeEnabled()
  await click(page, 'Cancel', 'Close scenario')
  await expect(button(page, 'Play')).toBeVisible()
})

test('leaving the combined guide restores the previous display and held observation', async ({
  page,
}) => {
  test.slow()
  const map = 'Sky map 14 Dec 2026'
  const appearance = page.getByRole('combobox', { name: 'Sky appearance' })
  const planets = page.getByRole('checkbox', { name: 'Planets', exact: true })
  const milky = page.getByRole('checkbox', { name: 'Milky Way', exact: true })
  const at = await time(page).getAttribute('datetime')
  await click(page, map, 'Atmosphere', 'Sky conditions')
  await appearance.selectOption('detailed')
  await planets.uncheck()
  await milky.uncheck()
  await click(page, 'Done', 'Explore', 'Winter’s Last Light')
  await expect(page.getByRole('dialog')).toHaveCount(0, { timeout: 15000 })
  await click(page, 'Leave example')
  await expect(time(page)).toHaveAttribute('datetime', at!)
  await expect(button(page, 'Play')).toBeVisible()
  await openConditions(page)
  await expect(appearance).toHaveValue('detailed')
  await expect(planets).not.toBeChecked()
  await expect(milky).not.toBeChecked()
})

test.describe('compact scenario controls', () => {
  test.use({ viewport: { width: 390, height: 844 }, hasTouch: true })
  test('touch can frame a meteor, change the shape and return without applying', async ({
    page,
  }) => {
    await button(page, 'Explore').tap()
    await button(page, 'Winter’s Last Light').tap()
    await expect(page.getByRole('dialog')).toHaveCount(0, { timeout: 15000 })
    await button(page, 'Pause').tap()
    const initial = await time(page).getAttribute('datetime')
    await button(page, 'More').tap()
    await button(page, 'Scenario').tap()
    await button(page, 'Expand scenario controls').tap()
    await button(page, 'Show more sky').tap()
    await button(page, 'Frame for opening · 3 s lead').tap()
    await expect(button(page, 'Play preview')).toBeEnabled()
    await button(page, 'Landscape').tap()
    await expect(button(page, 'Landscape')).toHaveAttribute('aria-pressed', 'true')
    await button(page, 'Hide preview controls').tap()
    await button(page, 'Show controls').tap()
    await button(page, 'Cancel').tap()
    await button(page, 'Close scenario').tap()
    await expect(time(page)).toHaveAttribute('datetime', initial!)
    await expect(button(page, 'Play')).toBeVisible()
  })
})
