import { openObservationSettings, setupTab } from './setupRoutes'
import { showModels, flightPreview } from './tools'
import { openActivity, openSubject } from './observationRoutes'
import { test, expect, type Page } from '../tools/release/browser'

const button = (page: Page, name: string) => page.getByRole('button', { name, exact: true })
const label = (page: Page, name: string) => page.getByLabel(name, { exact: true })
const click =
  (page: Page) =>
  async (...names: string[]) => {
    for (const name of names) await button(page, name).click()
  }
async function open(page: Page, phone = false, ref = false) {
  await page.goto('/')
  await expect(page).toHaveTitle(/Emberwane/)
  const run = click(page)
  await run('Pause')
  await openObservationSettings(page)
  await label(page, 'Start time (UTC)').fill('08:01:26')
  await setupTab(page, 'Meteors')
  await label(page, 'Show Geminid flights').check()
  await page.getByRole('dialog').getByLabel('Sky model').selectOption('thermal')
  await run('Restart observation')
  if (phone) await run('Geminids activity')
  else {
    await openSubject(page, 'Meteors')
    await openActivity(page)
    await expect(label(page, 'Meteor optics')).toHaveValue('refined')
    if (ref) await label(page, 'Meteor optics').selectOption('reference')
  }
  await run('Inspect flight', 'Models', 'Jump to thermal emission peak', 'Watch')
  await expect(label(page, 'Flight time')).toHaveAttribute('aria-valuetext', '08:01:27.711 UTC')
}
test.afterEach(async ({ page }) => {
  expect(await page.pageErrors()).toEqual([])
  expect(
    (await page.consoleMessages()).filter((m) => m.type() === 'error').map((m) => m.text()),
  ).toEqual([])
  await expect(page.locator('vite-error-overlay')).toHaveCount(0)
})

// Compare only the centered meteor. Each control must preserve the detector
// projection and UTC. Two frames allow paused WebGL and DOM updates to settle.
async function frame(p: Page) {
  // The thermal worker's preparation banner overlaps the top of this crop.
  await expect(p.locator('.sky-status')).toBeHidden()
  await p.evaluate(
    () =>
      new Promise<void>((done) => requestAnimationFrame(() => requestAnimationFrame(() => done()))),
  )
  const { x, y } = await flightPreview(p)
  return p.screenshot({ clip: { x: x - 75, y: y - 148, width: 150, height: 232 }, scale: 'css' })
}
async function litLength(p: Page, b: Buffer) {
  return p.evaluate(async (bytes) => {
    const bitmap = await createImageBitmap(new Blob([new Uint8Array(bytes)], { type: 'image/png' }))
    const ctx = new OffscreenCanvas(bitmap.width, bitmap.height).getContext('2d')!
    ctx.drawImage(bitmap, 0, 0)
    const { data, width, height } = ctx.getImageData(0, 0, bitmap.width, bitmap.height)
    bitmap.close()
    let longest = 0,
      consecutive = 0
    for (let y = 0; y < height; y++) {
      let bright = false
      for (let x = 0; x < width; x++) if (data[(y * width + x) * 4 + 1]! > 72) bright = true
      consecutive = bright ? consecutive + 1 : 0
      longest = Math.max(longest, consecutive)
    }
    return longest
  }, Array.from(b))
}

for (const dpr of [1, 2]) {
  test.describe('Detector at ' + dpr + '×', () => {
    test.use({ deviceScaleFactor: dpr, viewport: { width: 1280, height: 800 } })
    test('a fast sweep is continuous, and tracking isolates coincident heads', async ({ page }) => {
      const run = click(page)
      await open(page)
      await run(
        'Edit experiment',
        'Breakup',
        'Try 8 fragments at +1.15 s',
        'Inspect trial emission peak',
        'Tools',
        'Emission',
        'Composition',
        'Na 4×',
      )
      await page.keyboard.press('a')
      await run('Clean preview')
      await page
        .getByRole('region', { name: 'Appearance', exact: true })
        .getByRole('button', { name: 'Enhanced', exact: true })
        .click()
      await run('Inspect at 1 degree', '16 ms', 'Measure')
      await expect(page.locator('.peak-guide,.head-ring,.paths')).toHaveCount(0)
      await expect(page.getByTestId('instantDeg')).toHaveText('0.00″')
      await expect(page.getByTestId('exposureDeg')).toHaveText(/12\.5\d′/)
      const at = await label(page, 'Flight time').inputValue()
      const continuous = await frame(page)
      expect(await litLength(page, continuous)).toBeGreaterThan(80)
      await page.keyboard.press('b')
      await expect(button(page, 'Appearance B')).toHaveAttribute('aria-pressed', 'true')
      await expect(page.getByTestId('exposureDeg')).toHaveText('0.00″')
      const point = await frame(page)
      expect(await litLength(page, point)).toBeLessThan(60)
      await run('Exposure', '16 ms')
      await label(page, 'Track motion').check()
      await run('Measure')
      await expect(page.getByTestId('exposureDeg')).toHaveText('0.00″')
      expect(await litLength(page, await frame(page))).toBeLessThan(60)
      await run('Appearance A')
      expect((await frame(page)).equals(continuous)).toBe(true)
      await run('Back 10 milliseconds', 'Forward 10 milliseconds')
      expect((await frame(page)).equals(continuous)).toBe(true)
      await expect(label(page, 'Flight time')).toHaveValue(at)
      await showModels(page)
      await expect(button(page, 'Experiment')).toContainText('2,915 W')
      await run('Tools', 'Emission')
      await expect(page.getByTestId('emission-power')).toHaveText('2,915 W')
      await run('Back to observation')
      await expect(label(page, 'Field of view')).toHaveValue('72')
    })
  })
}

test('late erosion, grain markers and branch measurements survive tracked exposure', async ({
  page,
}) => {
  await open(page)
  const run = click(page)
  await run('Edit experiment', 'Breakup')
  await label(page, 'Breakup mechanism').selectOption('erosion')
  await run(
    'Inspect trial emission peak',
    'Tools',
    'Appearance',
    'Inspect at 2 degrees',
    'Clean preview',
  )
  const time = label(page, 'Flight time')
  await time.press('Home')
  for (let i = 0; i < 10; i++) await time.press('PageUp')
  await time.press('Shift+ArrowRight')
  await time.press('Shift+ArrowRight')
  await time.press('ArrowLeft')
  await time.press('ArrowLeft')
  await expect(time).toHaveValue('1018')
  await run('16 ms')
  await label(page, 'Track motion').check()
  await run('Measure')
  await expect(page.getByTestId('instantDeg')).toHaveText('3.09′')
  await expect(page.getByTestId('exposureDeg')).toHaveText('3.24′')
  await run('Mark groups')
  await expect(page.locator('.component-point')).toHaveCount(6)
  await label(page, 'Camera target').selectOption('centroid')
  await label(page, 'Appearance component').selectOption({ index: 1 })
  await expect(page.getByText('No visible light in this exposure.')).toBeVisible()
  await label(page, 'Appearance component').selectOption('')
  await expect(page.getByTestId('instantDeg')).toHaveText('3.09′')
  await run('Clean preview')
  await expect(page.locator('.component-point')).toHaveCount(0)
  await page
    .getByRole('region', { name: 'Appearance', exact: true })
    .getByRole('button', { name: 'Frame flight', exact: true })
    .click()
  await expect(
    page
      .getByRole('region', { name: 'Appearance', exact: true })
      .getByRole('button', { name: 'Follow', exact: true }),
  ).toHaveAttribute('aria-pressed', 'false')
})

test('glare steps through 3.5% and preserves an explicit 1% train edit on restore', async ({
  page,
}) => {
  await open(page)
  const run = click(page)
  await run('Tools', 'Appearance', 'Optics')
  const glare = label(page, 'Glare')
  await expect(glare).toHaveValue('1')
  await expect(glare).toHaveAttribute('step', '0.5')
  await expect(glare).toHaveAccessibleDescription(/Train glare defaults to 3.5%/)
  await expect(page.getByText('Core 89%', { exact: true })).toBeVisible()
  for (let i = 0; i < 5; i++) await glare.press('ArrowRight')
  await expect(glare).toHaveValue('3.5')
  await expect(glare).toHaveAttribute('aria-valuetext', '3.5 percent')
  await expect(
    page.getByRole('img', { name: /Core 86\.5%, envelope 10%, glare 3\.5%/ }),
  ).toBeVisible()
  for (let i = 0; i < 5; i++) await glare.press('ArrowLeft')
  await expect(glare).toHaveAccessibleDescription(/Train glare is set to 1%/)
  await run('To B · Copy appearance', 'Appearance B')
  await expect(glare).toHaveAccessibleDescription(/Train glare is set to 1%/)
  await run('Reset appearance')
  await expect(glare).toHaveAccessibleDescription(/Train glare defaults to 3.5%/)
  await run(
    'Appearance A',
    'Back to observation',
    'Restore last experiment',
    'Tools',
    'Appearance',
    'Optics',
  )
  await expect(glare).toHaveValue('1')
  await expect(glare).toHaveAccessibleDescription(/Train glare is set to 1%/)
  await run('Reset appearance')
  await expect(glare).toHaveAccessibleDescription(/Train glare defaults to 3.5%/)
})

test('custom exposure and optics stay local to the inspector and copies detach', async ({
  page,
}) => {
  await open(page, false, true)
  const run = click(page)
  await run('Tools', 'Appearance', 'Clean preview', 'Inspect at 5 degrees', 'Optics')
  await expect(button(page, 'Reference')).toHaveAttribute('aria-pressed', 'true')
  const reference = await frame(page)
  await run('Refined')
  expect((await frame(page)).equals(reference)).toBe(false)
  await label(page, 'Glare').press('End')
  await label(page, 'Envelope').press('End')
  await label(page, 'Core width').press('End')
  await expect(label(page, 'Core width')).toHaveAttribute('aria-valuetext', '2 pixels')
  await expect(page.getByText('Core 30%', { exact: true })).toBeVisible()
  await run('Exposure')
  await label(page, 'Light share').press('End')
  await label(page, 'Wake decay').press('End')
  await label(page, 'Taper shutter').uncheck()
  await label(page, 'Shutter duration').press('End')
  await expect(page.getByText(/Shutter · Custom/)).toBeVisible()
  const custom = await frame(page)
  await run('To B · Copy appearance', 'Appearance B')
  expect((await frame(page)).equals(custom)).toBe(true)
  await run('Instant')
  await expect(label(page, 'Light share')).toBeDisabled()
  await expect(label(page, 'Wake decay')).toHaveAttribute('aria-valuetext', 'Unavailable')
  await expect(button(page, 'To A · Copy appearance')).toHaveAccessibleDescription('From B to A')
  await run('Appearance A')
  await expect(label(page, 'Wake decay')).toHaveValue('100')
  await expect(label(page, 'Shutter duration')).toHaveValue('180')
  await expect(label(page, 'Shutter duration')).toHaveAttribute(
    'aria-valuetext',
    '180 milliseconds',
  )
  await expect(label(page, 'Light share')).toHaveAttribute('aria-valuetext', '60 percent')
  expect((await frame(page)).equals(custom)).toBe(true)
  await run('Reset appearance')
  expect((await frame(page)).equals(reference)).toBe(true)
  await run('Loop preview')
  await expect(button(page, 'Pause preview')).toBeEnabled()
  await run('Appearance B')
  await expect(button(page, 'Loop preview')).toBeVisible()
  const held = await label(page, 'Flight time').inputValue()
  await run('Appearance A')
  await expect(label(page, 'Flight time')).toHaveValue(held)
  await run('Continue from here')
  await expect(label(page, 'Meteor optics')).toHaveValue('reference')
  await expect(label(page, 'Field of view')).toHaveValue('72')
})

test('sudden dust and combined breakups keep their calibrated power as the shutter changes', async ({
  page,
}) => {
  await open(page)
  const run = click(page)
  for (const [mode, peak] of [
    ['dust', '10,046 W'],
    ['combined', '3,514 W'],
  ] as const) {
    await run('Edit experiment', 'Breakup')
    if (await button(page, 'Configure').isVisible()) await run('Configure')
    await label(page, 'Breakup mechanism').selectOption(mode)
    await run('Inspect trial emission peak', 'Tools', 'Appearance')
    if ((await button(page, 'Clean preview').getAttribute('aria-pressed')) === 'false')
      await run('Clean preview')
    await run('Inspect at 5 degrees', 'Observation')
    const exposed = await frame(page)
    await run('1 ms')
    expect((await frame(page)).equals(exposed)).toBe(false)
    await showModels(page)
    await expect(button(page, 'Experiment')).toContainText(peak)
  }
})

test.describe('Phone', () => {
  test.use({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true })
  test('clean preview retains the controls and releases the narrow camera on return', async ({
    page,
  }) => {
    await open(page, true)
    const tap = (name: string) => button(page, name).tap()
    for (const n of [
      'Tools',
      'Appearance',
      'Clean preview',
      'Inspect at 2 degrees',
      '1 ms',
      'Measure',
    ])
      await tap(n)
    await expect(page.getByTestId('inspection-fov')).toHaveText('2°')
    await expect(page.getByTestId('exposureDeg')).toHaveText(/46\.\d+″/)
    await tap('Appearance B')
    await expect(page.getByTestId('exposureDeg')).toHaveText('0.00″')
    await tap('Close panel')
    await expect(label(page, 'Flight time')).toBeVisible()
    await tap('Back to observation')
    await expect(label(page, 'Field of view')).toHaveValue('72')
  })
})
