import { test, expect } from '../tools/release/browser'
import { scanAccessibility } from '../tools/release/accessibility'
import { openTool, waitForSurvey } from '../e2e/tools'
import { lightingPeakMs } from '../e2e/fixtures/lighting'
import { openingAt } from '../src/scenarios'
import { click, start } from '../e2e-durability/profile'
import { button, crop, open, recoverGraphics, setFlashes } from '../e2e-authored/observation'
import { terrainFrame, offAxis, sampleTerrain } from '../e2e-authored/terrain'
import { curtains, overlap } from './skies'

test.beforeEach(async ({ page }) => {
  await start(page)
  await waitForSurvey(page)
  expect(await page.title()).toContain('Emberwane')
  expect(new URL(page.url()).pathname).toBe('/')
  await expect(page.locator('vite-error-overlay')).toHaveCount(0)
})

for (const landscapeId of ['open-prairie', 'mountain-valley'] as const) {
  test('Off-camera twins under curtains · ' + landscapeId, async ({ page: p }, info) => {
    const { sky, presentation, meteors } = overlap('D02', 0).scenario
    const visit = (events = meteors!) =>
      open(
        p,
        overlap('D02', 0, {
          sky: { ...sky, landscapeId, minimumMg: 1000 },
          presentation: { ...presentation, milkyWay: false, twinkling: false, grassMotion: false },
          opening: openingAt(lightingPeakMs, offAxis),
          meteors: events,
        }),
      )
    await visit()
    const both = await terrainFrame(p)
    const read = (image: Buffer) => sampleTerrain(p, landscapeId, image)
    const pair = await read(both)
    await setFlashes(p, false)
    const baseline = await terrainFrame(p)
    const dim = await read(baseline)
    await setFlashes(p, true)
    const singles = []
    for (const event of meteors!) {
      await visit([event])
      const source = await read(await terrainFrame(p))
      for (const patch of ['sky', 'terrain'] as const) {
        expect(source[patch] - dim[patch]).toBeGreaterThan(0.1)
        expect(pair[patch]).toBeGreaterThan(source[patch])
      }
      singles.push({ id: event.id, ...source })
    }
    await visit()
    await click(p, 'Forward 10 seconds', 'Rewind 10 seconds')
    expect((await terrainFrame(p)).equals(both), 'both lights at the original UTC').toBe(true)
    if (info.project.name === 'chromium') {
      await recoverGraphics(p)
      await expect.poll(async () => (await terrainFrame(p)).equals(both)).toBe(true)
    }
    await info.attach('Flashes enabled', { body: both, contentType: 'image/png' })
    await info.attach('Aurora alone', { body: baseline, contentType: 'image/png' })
    info.annotations.push({
      type: 'illumination',
      description: JSON.stringify({ landscapeId, utcMs: lightingPeakMs, dim, singles, pair }),
    })
  })
}

test('A faint crossing separates simulated light from tint and quality', async ({
  page: p,
}, info) => {
  const samples = []
  let lowQuality: Buffer | undefined
  for (const [change, outcome, seen, quality] of [
    [{}, 'Missed', '0', false],
    [{}, 'Missed', '0', true],
    [{ palette: 'custom', primaryColor: '#2344ff' }, 'Missed', '0'],
    [{ brightness: 0.01 }, 'Seen', '1'],
    [{ seed: 311 }, 'Seen', '1'],
  ] as const) {
    await open(p, curtains('AF11', change))
    if (quality) {
      await click(p, 'Explore', 'Aurora')
      await p
        .getByRole('group', { name: 'Aurora controls' })
        .getByText('Color and appearance', { exact: true })
        .click()
      await p.getByLabel('Aurora quality', { exact: true }).selectOption('low')
      await click(p, 'Back to sky map', 'Sky map 14 Dec 2026')
    }
    const image = await crop(p)
    if ('palette' in change)
      expect(image.equals(lowQuality!), 'tint must affect the rendered image').toBe(false)
    if (quality) lowQuality = image
    const panel = button(p, 'Geminids activity')
    if ((await panel.getAttribute('aria-expanded')) === 'false') await panel.click()
    if (await button(p, 'All sky').isVisible()) await click(p, 'All sky')
    await expect(p.getByTestId('sightings').locator('dd').last()).toHaveText(seen)
    await button(p, 'Inspect nearest candidate').press('Enter')
    await expect(p.getByTestId('reference')).toHaveText(outcome)
    await expect(p.getByTestId('received-mag')).toHaveText('+4.49')
    await openTool(p, 'Overview')
    await click(p, 'Observation')
    const chances = p.getByTestId('aurora-contrast').locator('dd')
    await expect(chances.last()).toHaveText('9.88%')
    const chance = await chances.first().innerText()
    if ('brightness' in change) expect(parseFloat(chance)).toBeGreaterThan(6.46)
    else expect(chance).toBe('seed' in change ? '9.88%' : '6.46%')
    samples.push({
      change,
      quality,
      chance,
      seen,
      outcome,
      magnitude: await p.getByTestId('received-mag').innerText(),
    })
    await click(p, 'Back to observation')
  }
  info.annotations.push({ type: 'contrast', description: JSON.stringify(samples) })
})

test('Bright sky, keyboard preview and a rejected import preserve the original', async ({
  page: p,
}, info) => {
  const storm = curtains('AF12')
  await open(p, storm)
  const sky = await crop(p)
  await info.attach('Storm', { body: await p.screenshot(), contentType: 'image/png' })
  await button(p, 'Explore').press('Enter')
  await button(p, 'Scenario').press('Enter')
  await button(p, 'Edit opening').press('Enter')
  await expect(button(p, 'Play preview')).toBeEnabled()
  await p.getByRole('group', { name: 'Preview sky' }).press('ArrowLeft')
  await scanAccessibility(p, 'Bright preview')
  await p.keyboard.press('Escape')
  await p.keyboard.press('Escape')
  await expect(button(p, 'Explore')).toBeFocused()
  expect((await crop(p)).equals(sky)).toBe(true)
  await click(p, 'Explore', 'My scenarios')
  const picker = p.waitForEvent('filechooser')
  await click(p, 'Open scenario file')
  const invalid = {
    ...storm,
    scenario: { ...storm.scenario, aurora: { ...storm.scenario.aurora, revision: 99 } },
  }
  await (
    await picker
  ).setFiles({
    name: 'future.emberwane.json',
    mimeType: 'application/json',
    buffer: Buffer.from(JSON.stringify(invalid)),
  })
  await expect(p.getByText(/different aurora model revision/)).toBeVisible()
  await click(p, 'Close library')
  expect((await crop(p)).equals(sky)).toBe(true)
})

test('The opening curtain reappears after turning away and seeking', async ({ page: p }, info) => {
  // Match the transferred pair before either fireball appears. Subtract
  // the clear control in the same engine to isolate the broad auroral shape.
  const { presentation } = overlap('D02', 4297).scenario
  const scene = overlap('D02', 4297, {
    presentation: { ...presentation, milkyWay: false, twinkling: false, grassMotion: false },
  })
  const frame = () => crop(p, { x: 128, y: 48, width: 1024, height: 384 })
  await open(p, {
    ...scene,
    scenario: { ...scene.scenario, aurora: { ...scene.scenario.aurora!, enabled: false } },
  })
  const control = await frame()
  await open(p, scene)
  const active = await frame()
  expect(active.equals(control)).toBe(false)
  const tiles = await p.evaluate(
    async ([on, off]) => {
      const ctx = document.createElement('canvas').getContext('2d')!
      ctx.canvas.width = 1024
      ctx.canvas.height = 384
      async function read(encoded: string) {
        const bytes = Uint8Array.from(atob(encoded), (c) => c.charCodeAt(0))
        const image = await createImageBitmap(new Blob([bytes], { type: 'image/png' }))
        ctx.drawImage(image, 0, 0)
        image.close()
        return ctx.getImageData(0, 0, 1024, 384).data
      }
      const a = await read(on!),
        b = await read(off!)
      const delta = Array<number>(16 * 6).fill(0)
      for (let y = 0; y < 384; y++)
        for (let x = 0; x < 1024; x++) {
          const i = (y * 1024 + x) * 4
          const k = (y >> 6) * 16 + (x >> 6)
          delta[k] = delta[k]! + Math.max(0, a[i + 1]! - b[i + 1]!) / 4096
        }
      return delta
    },
    [active.toString('base64'), control.toString('base64')],
  )
  expect(Math.max(...tiles)).toBeGreaterThan(5)
  await button(p, 'Play').press('ArrowRight')
  await expect.poll(async () => !(await frame()).equals(active)).toBe(true)
  await click(p, 'Forward 10 seconds', 'Rewind 10 seconds', 'Reset view')
  await expect.poll(async () => (await frame()).equals(active)).toBe(true)
  await info.attach('Curtain at opening', { body: active, contentType: 'image/png' })
  info.annotations.push({ type: 'curtain', description: JSON.stringify(tiles) })
})
