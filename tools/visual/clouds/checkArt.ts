// Compare each side against a complete solo render, never against another
// split. In particular, the sharp sources must use the correct cloud field.
import assert from 'node:assert/strict'
import { mkdir, writeFile } from 'node:fs/promises'
import { join, resolve, dirname } from 'node:path'
import { parseArgs } from 'node:util'
import { chromium, webkit, expect } from '@playwright/test'
import { sha256 } from '../../release/artifact.ts'
import { artNames, type Art } from './art.ts'
import { checkArtField } from './checkArtField.ts'
import { button, scene, select, settle, hash } from './comparisonChecks.ts'
import { chromiumOptions } from './playbackTrial.ts'

const { values } = parseArgs({
  options: {
    url: { type: 'string', default: 'http://127.0.0.1:5196/' },
    out: { type: 'string' },
    engine: { type: 'string', default: 'chromium' },
  },
})
const url = new URL(values.url)
assert(
  url.protocol === 'http:' &&
    ['127.0.0.1', 'localhost'].includes(url.hostname) &&
    !url.username &&
    !url.password,
)
assert(
  values.out && ['chromium', 'webkit'].includes(values.engine),
  'Use --out <new directory> [--engine chromium|webkit]',
)
const out = resolve(values.out)
await mkdir(dirname(out), { recursive: true })
await mkdir(out)
const browser =
  values.engine === 'webkit' ? await webkit.launch() : await chromium.launch(chromiumOptions)
try {
  const p = await browser.newPage({
    viewport: { width: 1280, height: 800 },
    reducedMotion: 'reduce',
  })
  p.setDefaultTimeout(10000)
  const errors: string[] = [],
    warnings = new Set<string>()
  p.on('pageerror', (e) => errors.push(e.message))
  p.on('console', (m) => {
    if (m.type() === 'error') errors.push(m.text())
    if (m.type() === 'warning') warnings.add(m.text())
  })
  p.on('response', (r) => {
    if (r.status() >= 400) errors.push(r.url())
  })
  const b = (n: string) => button(p, n)
  const snap = async (name: string) => {
    await settle(p)
    return p.screenshot({ path: join(out, name + '.png') })
  }
  const press = async (k: string) => {
    await p.locator('canvas[aria-label="Night sky"]').focus()
    await p.keyboard.press(k)
    await settle(p)
  }
  const get = async () => {
    await settle(p)
    return p.evaluate(() => {
      const s = window.cloudStudy
      return {
        scene: s.scene.id,
        art: s.settings.art,
        field: s.settings.field!,
        structure: s.settings.structure,
        utc: s.utcMs,
        view: { ...s.view },
        playing: s.playing,
        split: s.settings.artSplit,
      }
    })
  }
  async function open(search: string) {
    url.search = search
    await p.goto(url.href)
    await expect(p).toHaveURL(url.href)
    await p.waitForFunction(() => window.cloudStudy?.ready || window.cloudStudy?.error)
    await settle(p)
    await expect(p.locator('vite-error-overlay')).toHaveCount(0)
    assert.deepEqual(errors, [])
  }
  await open('?phase=d15')
  await expect(p).toHaveTitle(/D\.1\.5/)
  await expect(p.getByRole('main', { name: /D\.1\.5/ })).toBeVisible()
  const initial = await get()
  assert.equal(initial.scene, 'CL02')
  assert.equal(initial.art, 'evolved')
  assert(!initial.playing)
  const dimensions = async () => {
    await settle(p)
    return p.evaluate(() => window.cloudResources!().dimensions)
  }
  assert.deepEqual(await dimensions(), [[448, 280]])
  await snap('opening')
  await b('Adjust clouds').click()
  await b('Lab').click()
  const quality = select(p, 'Rendering quality')
  await expect(quality).toHaveValue('balanced')
  await quality.selectOption({ label: 'High 640' })
  assert.deepEqual(await dimensions(), [[640, 400]])
  assert.deepEqual(await get(), initial)
  await b('Compare quality live').click()
  await select(p, 'Right rendering').selectOption('balanced')
  assert.deepEqual(await dimensions(), [
    [640, 400],
    [448, 280],
  ])
  await b('Close panel').click()
  await snap('high-balanced')
  await b('Swap sides').click()
  assert.deepEqual(await dimensions(), [
    [448, 280],
    [640, 400],
  ])
  await b('Close comparison').click()
  await b('Original B').click()
  await press('h')
  const native = await hash(p)
  await press('h')
  const selectArt = async (art: Art) => {
    await b(artNames[art]).click()
    await settle(p)
  }
  // Leave a small safety margin for the clip seam at fractional DPR.
  const side = (right: boolean) =>
    p.screenshot({ clip: { x: right ? 644 : 0, y: 0, width: 636, height: 800 } }).then(sha256)
  async function compare(left: Art, right: Art) {
    const id = (await get()).scene
    await selectArt(left)
    await press('h')
    const a = await side(false)
    await press('h')
    await selectArt(right)
    await press('h')
    const other = await side(true)
    await press('h')
    await selectArt(left)
    const at = await get()
    await b('Compare candidates').click()
    await select(p, 'Right candidate').selectOption(right)
    await settle(p)
    await snap(id + '-pair')
    await press('h')
    assert.equal(await side(false), a, id + ' left frame')
    assert.equal(await side(true), other, id + ' right frame')
    await press('h')
    const slider = p.getByRole('slider', { name: 'Comparison divider' })
    await slider.press('ArrowRight')
    await expect(slider).toHaveAttribute('aria-valuenow', '51')
    await slider.press('ArrowLeft')
    assert.deepEqual(await get(), { ...at, split: true })
    await b('Swap candidates').click()
    assert.equal((await get()).art, right)
    await press('Space')
    await p.waitForFunction(() => window.cloudStudy.playing && !window.cloudStudy.settings.artSplit)
    await press('Space')
    assert.equal((await get()).art, right)
  }
  await compare('original-b', 'evolved')
  await scene(p, 'CL06')
  await compare('current', 'evolved')
  await scene(p, 'CL02')
  await selectArt('evolved')
  await b('Adjust clouds').click()
  await select(p, 'Weather preset').selectOption('clear')
  await b('Regions').click()
  for (const label of ['Add cloud', 'Clear a gap']) {
    await b(label).click()
    await b('Place at center').click()
  }
  await p.getByLabel('Follow wind').uncheck()
  const placed = await get()
  assert.equal(placed.field.low.coverage, 0)
  assert.equal(placed.field.regions.length, 2)
  await b('Weather').click()
  await select(p, 'Weather preset').selectOption('heavy')
  await b('Regenerate weather').click()
  const edit = await get()
  assert.notEqual(edit.field.seed, placed.field.seed)
  assert.deepEqual(
    edit.field.regions.map((r) => [r.kind, r.drift]),
    [
      ['cloud', true],
      ['clearing', false],
    ],
  )
  await b('Close panel').click()
  await selectArt('original-b')
  await p.evaluate(() => window.cloudStudy.seek(18000))
  await selectArt('evolved')
  const restored = await get()
  assert.equal(restored.utc, initial.utc + 10000)
  assert.deepEqual(restored.field, edit.field)
  await b('Adjust clouds').click()
  await b('Lab').click()
  await b('Compare quality live').click()
  await b('Close panel').click()
  await press('Space')
  assert(await p.evaluate(() => window.cloudStudy.playing && window.cloudStudy.settings.split))
  await press('Space')
  await b('Close comparison').click()
  await scene(p, 'CL22')
  await b('Adjust clouds').click()
  await b('Readings').click()
  await b('Measure meteor').click()
  await expect(b('Cloudy peak')).toBeEnabled()
  await b('Cloudy peak').click()
  const peak = await get()
  await b('Lab').click()
  await quality.selectOption('high')
  assert.deepEqual(await dimensions(), [[640, 400]])
  await b('Readings').click()
  await expect(b('Cloudy peak')).toHaveAttribute('data-utc', String(peak.utc))
  await snap('peak')
  await b('Close panel').click()
  await press('h')
  const peakHash = await hash(p)
  await p.evaluate(() => window.cloudStudy.seek(10800000))
  await settle(p)
  await p.evaluate(
    (utc) => window.cloudStudy.seek(utc - window.cloudStudy.scene.startUtcMs),
    peak.utc,
  )
  await settle(p)
  assert.equal(await hash(p), peakHash)
  await press('h')
  await selectArt('revived')
  await b('Adjust clouds').click()
  await b('Readings').click()
  await expect(b('Cloudy peak')).toHaveCount(0)
  await b('Close panel').click()
  const probe = await checkArtField(p)
  for (const [width, height] of [
    [390, 844],
    [568, 320],
  ] as const) {
    await p.setViewportSize({ width, height })
    await scene(p, 'CL02')
    await selectArt('evolved')
    await snap('sky-' + width)
    await b('Adjust clouds').click()
    await expect(select(p, 'Weather preset')).toBeVisible()
    await snap('weather-' + width)
    await b('Close panel').click()
    await b('Compare candidates').click()
    await expect(select(p, 'Right candidate')).toBeVisible()
    await snap('compare-' + width)
    await b('Close comparison').click()
    assert(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth))
  }
  await p.setViewportSize({ width: 1280, height: 800 })
  await open('')
  await scene(p, 'CL02')
  await press('h')
  assert.equal(await hash(p), native, 'Native B changed')
  assert.deepEqual(errors, [])
  const result = {
    url: url.origin + '/?phase=d15',
    native,
    peakHash,
    probe,
    warnings: [...warnings],
    errors,
  }
  await writeFile(join(out, 'results.json'), JSON.stringify(result, null, 2))
  console.log(result)
} finally {
  await browser.close()
}
