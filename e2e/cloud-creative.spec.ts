import { expect, test, type Page } from '../tools/release/browser'
import { scanAccessibility } from '../tools/release/accessibility'
import { openSubject } from './observationRoutes'
import { waitForSurvey } from './tools'
import { cloudBrowser } from './fixtures/cloudWeather'

cloudBrowser()
const b = (p: Page, name: string) => p.getByRole('button', { name, exact: true })
const label = (p: Page, name: string) => p.getByLabel(name, { exact: true })
const field = (p: Page, name: string) => p.getByRole('slider', { name, exact: true })
const editor = (p: Page) => p.getByRole('region', { name: 'Cloud controls' })
const place = (p: Page) => p.getByRole('region', { name: 'Cloud placement' })
const timeout = { timeout: 30000 }
async function captured(p: Page) {
  const snapshot = await p.evaluate(() => window.scenarios.captureScenario())
  if (!snapshot.ok) throw Error(snapshot.message)
  return snapshot.scenario
}
async function edit(p: Page, active = true) {
  await p.goto('/e2e/fixtures/scenario.html')
  await b(p, 'Pause').click()
  await waitForSurvey(p)
  await openSubject(p, 'Atmosphere')
  if (active) {
    await label(p, 'Clouds').click()
    await expect(label(p, 'Cloud preset')).toHaveValue('scattered', timeout)
  }
  await b(p, 'Edit clouds').click()
  await expect(editor(p)).toBeVisible()
}

test('a continuous drag previews the bank, then commits once, including keyboard, regeneration and undo', async ({
  page: p,
}) => {
  test.slow()
  await edit(p)
  const first = await captured(p)
  const slider = field(p, 'Coverage')
  const box = (await slider.boundingBox())!
  await p.mouse.move(box.x + box.width / 2, box.y + box.height / 2)
  await p.mouse.down()
  await p.mouse.move(box.x + box.width * 0.85, box.y + box.height / 2, { steps: 6 })
  expect(Number(await slider.inputValue())).toBeGreaterThan(52)
  expect(await captured(p)).toEqual(first)
  await p.mouse.up()
  await expect(label(p, 'Weather preset')).toHaveValue('')
  await b(p, 'Undo weather edit').click()
  await expect(slider).toHaveValue('37')
  expect(await captured(p)).toEqual(first)
  // Escape during an active pointer gesture discards the entire drag,
  // including subsequent pointermove samples before release.
  await slider.focus()
  await p.mouse.move(box.x + box.width / 2, box.y + box.height / 2)
  await p.mouse.down()
  await p.mouse.move(box.x + box.width * 0.7, box.y + box.height / 2)
  await p.keyboard.press('Escape')
  await p.mouse.move(box.x + box.width * 0.85, box.y + box.height / 2)
  await p.mouse.up()
  await expect(slider).toHaveValue('37')
  expect(await captured(p)).toEqual(first)
  const wind = field(p, 'Wind speed')
  await wind.press('ArrowRight')
  await expect(wind).toHaveValue('13')
  await expect(wind).toBeFocused()
  await b(p, 'Regenerate').click()
  await expect.poll(async () => (await captured(p)).clouds?.seed).not.toBe(first.clouds!.seed)
  await b(p, 'Undo weather edit').click()
  expect((await captured(p)).clouds).toMatchObject({ seed: first.clouds!.seed, speed: 13 })
  await p.locator('summary').filter({ hasText: 'Weather seed' }).click()
  const seed = editor(p).getByRole('textbox', { name: 'Weather seed' })
  await seed.fill('1000000')
  await expect(seed).toHaveAttribute('aria-invalid', 'true')
  await seed.press('Escape')
  await expect(seed).toHaveValue(String(first.clouds!.seed))
  await seed.fill('413')
  await seed.press('Enter')
  await expect.poll(async () => (await captured(p)).clouds?.seed).toBe(413)
  await p.locator('summary').filter({ hasText: 'Conditions' }).filter({ visible: true }).click()
  await expect(editor(p)).toContainText('Center transmission')
  await scanAccessibility(p, 'Cloud weather')
})

test('cancel restores the original camera and unconfigured sky, placing keeps new framing with one selected cloud', async ({
  page: p,
}) => {
  test.slow()
  await edit(p, false)
  await b(p, 'Placements').click()
  const initial = await captured(p)
  const add = b(p, 'Add cloud')
  await add.click()
  await expect(b(p, 'Place')).toBeEnabled(timeout)
  await expect(place(p).getByRole('checkbox', { name: 'Follow wind' })).toBeChecked()
  await expect(label(p, 'Aim placement')).toBeFocused()
  await p.keyboard.press('ArrowLeft')
  await p.keyboard.press('+')
  await p.mouse.click(546, 286)
  expect(await captured(p)).toEqual(initial)
  await scanAccessibility(p, 'Cloud placement')
  await p.keyboard.press('Escape')
  await expect(add).toBeFocused()
  expect(await captured(p)).toEqual(initial)
  await add.click()
  await expect(b(p, 'Place')).toBeEnabled(timeout)
  await p.keyboard.press('ArrowLeft')
  await p.keyboard.press('Enter')
  await expect(b(p, 'Locate')).toBeVisible()
  const first = await captured(p)
  expect(first.opening.view.azimuth).not.toBe(initial.opening.view.azimuth)
  expect(first.clouds).toMatchObject({
    enabled: true,
    coverage: 0,
    regions: [{ id: 1, drift: true, kind: 'cloud' }],
  })
  await b(p, 'Clear a gap').click()
  await expect(place(p).getByRole('checkbox', { name: 'Follow wind' })).not.toBeChecked()
  await b(p, 'Place').click()
  await expect(editor(p)).toContainText('Clearing 2')
  const pair = await captured(p)
  expect(pair.clouds?.regions[1]?.drift).toBe(false)
  await editor(p)
    .getByRole('button', { name: /Cloud 1/ })
    .click()
  await expect(editor(p)).toContainText('A clearing covers')
  await b(p, 'Move').click()
  await p.mouse.click(948, 312)
  await b(p, 'Apply move').click()
  await expect(place(p)).toHaveCount(0)
  const moved = await captured(p)
  expect(moved.clouds?.regions[0]?.ray).not.toEqual(first.clouds?.regions[0]?.ray)
  expect(moved.clouds?.regions[0]?.shapeSeed).toBe(first.clouds?.regions[0]?.shapeSeed)
  await b(p, 'Locate').click()
  await expect(b(p, 'Back to view')).toBeVisible()
  await b(p, 'Back to view').click()
  await b(p, 'Remove').click()
  await expect(editor(p)).toContainText('1 / 8')
  await b(p, 'Undo weather edit').click()
  await expect(editor(p)).toContainText('2 / 8')
  expect((await captured(p)).clouds).toEqual(moved.clouds)
})

test.describe('compact interaction', () => {
  test.use({ hasTouch: true, viewport: { width: 390, height: 844 } })
  test('tap and rotate preserve the target, and a playing observer holds only while aiming', async ({
    page: p,
  }) => {
    test.slow()
    await edit(p)
    await b(p, 'Play').tap()
    await b(p, 'Placements').tap()
    await b(p, 'Clear a gap').tap()
    await expect(b(p, 'Place')).toBeEnabled(timeout)
    const before = await captured(p)
    await p.touchscreen.tap(130, 285)
    const target = await place(p).locator('.numbers').innerText()
    await p.setViewportSize({ width: 568, height: 320 })
    await expect(place(p).locator('.numbers')).toHaveText(target)
    expect(await captured(p)).toEqual(before)
    await b(p, 'Place').tap()
    await expect(b(p, 'Pause')).toBeVisible()
    await expect.poll(async () => (await captured(p)).opening.time).not.toEqual(before.opening.time)
    await b(p, 'Pause').tap()
    expect((await captured(p)).clouds?.regions[0]?.drift).toBe(false)
    await expect(editor(p)).toContainText('Pinned')
    expect(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true)
  })
})
test('eight placements remain manageable, including manual-only weather, off, reset and undo', async ({
  page: p,
}) => {
  test.slow()
  await edit(p, false)
  await b(p, 'Placements').click()
  await b(p, 'Clear a gap').click()
  await expect(place(p)).toContainText('already clear')
  await b(p, 'Place').click()
  for (let i = 1; i < 8; i++) {
    await b(p, 'Add cloud').click()
    await p.keyboard.press('ArrowRight')
    await b(p, 'Place').click()
  }
  const cfg = (await captured(p)).clouds!
  expect(cfg.coverage).toBe(0)
  expect(cfg.regions.length).toBe(8)
  await expect(b(p, 'Add cloud')).toBeDisabled()
  await expect(b(p, 'Clear a gap')).toBeDisabled()
  await expect(editor(p).getByRole('button', { name: /Cloud 8/ })).toBeFocused()
  await b(p, 'Weather').click()
  await label(p, 'Weather preset').selectOption('heavy')
  await expect(b(p, 'Regenerate')).toBeEnabled()
  await b(p, 'Regenerate').click()
  expect((await captured(p)).clouds!.regions.map((r) => r.shapeSeed)).toEqual(
    cfg.regions.map((r) => r.shapeSeed),
  )
  await b(p, 'Placements').click()
  await editor(p).getByRole('checkbox', { name: 'Enable clouds' }).uncheck()
  await expect(field(p, 'Strength')).toBeHidden()
  await editor(p).getByRole('checkbox', { name: 'Enable clouds' }).check()
  await b(p, 'Clear all placements').click()
  await b(p, 'Remove placements').click()
  await expect(b(p, 'Add cloud')).toBeEnabled()
  await b(p, 'Undo weather edit').click()
  await expect(b(p, 'Add cloud')).toBeDisabled()
  await b(p, 'Weather').click()
  await editor(p).getByRole('button', { name: 'Reset clouds' }).click()
  await editor(p).getByRole('button', { name: 'Remove settings' }).click()
  expect((await captured(p)).clouds).toBeUndefined()
  await b(p, 'Undo weather edit').click()
  await expect(editor(p).getByRole('checkbox', { name: 'Enable clouds' })).toBeChecked()
  await expect(label(p, 'Weather preset')).toHaveValue('heavy', timeout)
  expect((await captured(p)).clouds?.regions.length).toBe(8)
})

test('switching quality reuses one paused composition and persists only on this device', async ({
  page: p,
}) => {
  test.slow()
  await edit(p)
  const previous = await captured(p)
  await b(p, 'Cloud quality').click()
  const quality = p.getByRole('combobox', { name: 'Cloud quality' })
  const crop = () => p.screenshot({ clip: { x: 521, y: 130, width: 720, height: 490 } })
  await expect(quality).toHaveValue('balanced')
  const pixels = await crop()
  for (const profile of ['linear', 'detail', 'high', 'balanced', 'high']) {
    await quality.selectOption(profile)
    await expect(quality).toHaveValue(profile)
    expect(await captured(p)).toEqual(previous)
    expect((await crop()).equals(pixels)).toBe(profile === 'balanced')
  }
  await p.reload()
  await b(p, 'Pause').click()
  await openSubject(p, 'Stars & planets')
  await b(p, 'Sky display').click()
  await expect(quality).toHaveValue('high')
  expect((await captured(p)).clouds).toBeUndefined()
})
