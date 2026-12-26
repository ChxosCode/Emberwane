// Run this separately from the GPU timing sweep. Captures never advance the study clock.
import assert from 'node:assert/strict'
import { mkdir, writeFile } from 'node:fs/promises'
import { resolve, dirname, join } from 'node:path'
import { parseArgs } from 'node:util'
import { chromium, webkit, expect, type Page } from '@playwright/test'
import { sha256 } from '../../release/artifact.ts'
import { diagnostics } from './adaptive.ts'
import type { Marcher } from '../../../src/renderer/clouds/adaptive.ts'
import type { Settings } from './weather.ts'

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
url.search = '?phase=c542'
assert(
  values.out && ['chromium', 'webkit'].includes(values.engine),
  'Use --out <fresh directory> [--engine chromium|webkit]',
)
const out = resolve(values.out)
await mkdir(dirname(out), { recursive: true })
await mkdir(out)
const viewport = { width: 1280, height: 800 }
const browser =
  values.engine === 'webkit'
    ? await webkit.launch()
    : await chromium.launch({
        args: [
          '--enable-gpu',
          ...(process.platform === 'darwin' ? ['--use-gl=angle', '--use-angle=metal'] : []),
        ],
      })
const warnings = new Set<string>()
const errors: string[] = []
const button = (p: Page, name: string) => p.getByRole('button', { name, exact: true })
const select = (p: Page, name: string) => p.getByLabel(name, { exact: true })
const snap = (p: Page, file: string) => p.screenshot({ path: join(out, file + '.png') })
const settle = (p: Page) => p.evaluate(() => window.cloudStudy.settle())
async function open(dpr: number) {
  const p = await browser.newPage({
    viewport,
    deviceScaleFactor: dpr,
    hasTouch: true,
    reducedMotion: 'reduce',
  })
  p.setDefaultTimeout(15000)
  p.on('pageerror', (e) => errors.push(e.message))
  p.on('console', (msg) => {
    if (msg.type() === 'warning') warnings.add(msg.text())
    if (msg.type() === 'error') errors.push(msg.text())
  })
  p.on('response', (response) => {
    if (response.status() >= 400) errors.push(response.status() + ' ' + response.url())
  })
  await p.goto(url.href)
  await expect(p).toHaveURL(url.href)
  await expect(p).toHaveTitle(/Cloud study/)
  await expect(p.locator('vite-error-overlay')).toHaveCount(0)
  await expect(p.getByRole('main', { name: 'Adaptive cloud sampling study' })).toBeVisible()
  await p.waitForFunction(() => window.cloudStudy?.ready || window.cloudStudy?.error)
  await button(p, 'Pause at key moment').click()
  await settle(p)
  await expect(select(p, 'Scene')).toHaveValue('CL02')
  await expect(select(p, 'Scene').locator('option')).toHaveCount(35)
  await expect(select(p, 'Left sampler')).toHaveValue('fixed')
  await expect(select(p, 'Right sampler')).toHaveValue('combined')
  assert.deepEqual(
    await p.evaluate(() => {
      const s = window.cloudStudy.settings
      return [s.filterLeft, s.filterRight, s.lightingLeft]
    }),
    ['linear', 'linear', { light: 'analytical', air: 'transport' }],
  )
  return p
}
async function scene(p: Page, id: string) {
  await p.evaluate(async (id) => {
    const s = window.cloudStudy
    await s.select(id)
    if (!s.ready || s.scene.id !== id) throw Error(s.error || id)
    s.resetView()
    s.seek(s.scene.peakMs)
    await s.settle()
  }, id)
}
async function change(p: Page, settings: Partial<Settings>) {
  return p.evaluate(async (settings) => {
    const study = window.cloudStudy
    Object.assign(study.settings, settings)
    await study.settle()
    return {
      utc: study.utcMs,
      view: { ...study.view },
      weather: study.settings.field,
      light: study.settings.lightingLeft,
    }
  }, settings)
}
const hash = async (p: Page) => sha256(await p.screenshot())

// Each half must equal an independent solo render, even with an off-center
// divider. Keep the clip edges integral at both pixel ratios.
async function pairs(p: Page, byte: boolean) {
  await button(p, 'Hide controls').click()
  await expect(p.locator('.study-controls')).toBeHidden()
  if (!byte) {
    // Export the key diagnostic views without the control panel covering
    // the right half. Keep the same cut and camera for all maps.
    await scene(p, 'CL24')
    for (const samplingDiagnostic of Object.keys(diagnostics) as Settings['samplingDiagnostic'][]) {
      await change(p, { samplingDiagnostic })
      await snap(p, 'CL24-' + samplingDiagnostic)
    }
    await change(p, { samplingDiagnostic: 'final' })
  }
  const cut = byte ? 544 : 736
  const part = async (x: number, width: number) =>
    sha256(await p.screenshot({ clip: { x, y: 0, width, height: viewport.height } }))
  const results = []
  for (const [id, left, right] of [
    ['CL24', 'fixed', 'distance'],
    ['CL31', 'adaptive', 'fixed'],
    ['CL32', 'combined', 'fixed'],
    ['CL33', 'skip', 'fixed'],
  ] as const) {
    await scene(p, id)
    const set = (marchLeft: Marcher, split: boolean) =>
      change(p, {
        marchLeft,
        marchRight: right,
        split,
        divide: (100 * cut) / viewport.width,
        precision: byte ? 'byte' : 'auto',
      })
    const at = await set(left, false)
    const a = await part(0, cut)
    const solo = await hash(p)
    assert.deepEqual(await set(right, false), at)
    const b = await part(cut, viewport.width - cut)
    if (id === 'CL33') assert.equal(await hash(p), solo, 'Skipping changed a placed cloud')
    else assert.notEqual(await hash(p), solo, 'No visible sampling difference in ' + id)
    assert.deepEqual(await set(left, true), at)
    assert.equal(await part(0, cut), a, id + ' left')
    assert.equal(await part(cut, viewport.width - cut), b, id + ' right')
    const resources = await p.evaluate(() => window.cloudResources!())
    assert.equal(resources.targets, 2)
    assert.equal(resources.diffuseFormat, byte || !resources.floatSupported ? 'RGBA8' : 'RGBA16F')
    const original = await hash(p)
    await p.evaluate(async () => {
      const s = window.cloudStudy
      s.seek(100000)
      s.view.azimuth += 31
      await s.settle()
      s.resetView()
      s.seek(s.scene.peakMs)
      await s.settle()
    })
    assert.equal(await hash(p), original, 'Rewind mismatch in ' + id)
    results.push({ id, left, right, a, b, original, resources })
  }
  await scene(p, 'CL26')
  const shared = []
  for (const special of [
    { isolation: 'high' },
    { method: 'C' },
    { method: 'A', diagnostic: 'transmission' },
  ] as const) {
    await change(p, {
      method: 'B',
      diagnostic: 'final',
      isolation: 'both',
      split: false,
      marchLeft: 'fixed',
      ...special,
    })
    const before = await hash(p)
    await change(p, { marchLeft: 'combined', patternLeft: 'world' })
    assert.equal(await hash(p), before, 'Shared display changed ' + JSON.stringify(special))
    await change(p, { patternLeft: 'screen' })
    shared.push(before)
  }
  assert.equal(new Set(shared).size, 3)
  await change(p, {
    split: true,
    method: 'B',
    diagnostic: 'final',
    isolation: 'both',
    marchLeft: 'fixed',
    marchRight: 'combined',
    divide: 50,
  })
  await p.keyboard.press('h')
  return { results, shared }
}

async function controls(p: Page) {
  const b = (n: string) => button(p, n),
    field = (n: string) => select(p, n)
  await scene(p, 'CL24')
  await field('Left sampler').selectOption('distance')
  await b('Adjust clouds').click()
  await field('Left pattern').selectOption('direction')
  await field('Right pattern').selectOption('world')
  await b('Swap sides').press('Enter')
  await expect(field('Left sampler')).toHaveValue('combined')
  await expect(field('Left pattern')).toHaveValue('world')
  await expect(field('Right sampler')).toHaveValue('distance')
  await expect(field('Right pattern')).toHaveValue('direction')
  await field('Maximum samples').press('Home')
  await field('Target spacing').press('End')
  await expect(field('Maximum samples')).toHaveValue('18')
  await expect(field('Target spacing')).toHaveValue('1200')
  await b('Reset sampling').click()
  await expect(field('Maximum samples')).toHaveValue('64')
  await expect(field('Target spacing')).toHaveValue('350')
  const resources = async () => {
    await settle(p)
    return p.evaluate(() => window.cloudResources!())
  }
  const bounds = (await resources()).boundsBytes
  assert(bounds > 0)
  await field('Use occupancy hierarchy').uncheck()
  assert.equal((await resources()).boundsBytes, 0)
  await field('Use occupancy hierarchy').check()
  assert.equal((await resources()).boundsBytes, bounds)
  await b('Lab').click()
  await expect(p.locator('aside')).toContainText('Occupancy hierarchy')
  await expect(p.locator('aside')).toContainText('Linear')
  await snap(p, 'lab')
  await b('Sampling').click()
  const images = new Set<string>()
  for (const name of Object.keys(diagnostics)) {
    await field('Sampling diagnostic').selectOption(name)
    await settle(p)
    await expect(field('Sampling diagnostic')).toHaveValue(name)
    images.add(sha256(await p.screenshot({ clip: { x: 16, y: 112, width: 810, height: 495 } })))
  }
  // Occupancy, skipping and budget can coincide in fully clear/opaque regions.
  assert(images.size >= 6, 'Diagnostic views were not distinct')
  await field('Sampling diagnostic').selectOption('rendered')
  await b('Light').click()
  await field('Diagnostic view').selectOption('direct')
  assert.equal(await p.evaluate(() => window.cloudStudy.settings.samplingDiagnostic), 'final')
  await b('Sampling').click()
  await field('Sampling diagnostic').selectOption('count')
  assert.equal(await p.evaluate(() => window.cloudStudy.settings.diagnostic), 'final')
  await snap(p, 'sampling')
  await b('Close panel').click()
  const divider = p.getByRole('slider', { name: 'Comparison divider' })
  const start = await divider.getAttribute('aria-valuenow')
  await divider.press('ArrowRight')
  assert.notEqual(start, await divider.getAttribute('aria-valuenow'))
  await p.keyboard.press('t')
  assert.equal((await resources()).boundsBytes, 0)
  await p.keyboard.press('c')
  assert.equal((await resources()).boundsBytes, 0)
  await p.keyboard.press('o')
  assert.equal((await resources()).bytes, 0)
  await p.keyboard.press('b')
  assert.equal((await resources()).boundsBytes, bounds)
  assert.equal(await p.evaluate(() => window.cloudStudy.settings.samplingDiagnostic), 'final')
  await b('Close comparison').click()
  await expect(field('Sampler')).toHaveValue('fixed')
  assert.equal((await resources()).boundsBytes, 0)
  await b('Split view').click()
  await snap(p, 'towers')

  await scene(p, 'CL33')
  await b('Adjust clouds').click()
  await b('Regions').click()
  await b('Clear a gap').click()
  await b('Place at center').click()
  await expect(field('Selected region').locator('option')).toHaveCount(2)
  const kinds = () => p.evaluate(() => window.cloudStudy.settings.field!.regions.map((r) => r.kind))
  assert.deepEqual(await kinds(), ['cloud', 'clearing'])
  await b('Weather').click()
  await field('Weather preset').selectOption('broken')
  assert.deepEqual(await kinds(), ['cloud', 'clearing'])
  await b('Regions').click()
  await b('Reset local edits').click()
  assert.deepEqual(await kinds(), [])
  await b('Undo reset').click()
  assert.deepEqual(await kinds(), ['cloud', 'clearing'])
  await b('Close panel').click()

  const peaks = []
  for (const id of ['CL06', 'CL22']) {
    await scene(p, id)
    await b('Adjust clouds').click()
    await b('Readings').click()
    await b('Measure meteor').click()
    await expect(b('Cloudy peak')).toBeEnabled()
    const times = []
    for (const name of ['Emission peak', 'Clear peak', 'Cloudy peak']) {
      const utc = Number(await b(name).getAttribute('data-utc'))
      await b(name).click()
      await settle(p)
      assert.deepEqual(
        await p.evaluate(() => [window.cloudStudy.utcMs, window.cloudStudy.playing]),
        [utc, false],
      )
      times.push(utc)
    }
    assert.equal(times[2]! - times[1]!, id === 'CL06' ? -3.25 : -78.15625)
    peaks.push({ id, times })
    await b('Swap sides').click()
    await b('Sampling').click()
    await field('Left pattern').selectOption('midpoint')
    await b('Readings').click()
    await expect(b('Cloudy peak')).toHaveAttribute('data-utc', String(times[2]))
    await b('Step forward').tap()
    assert.equal(await p.evaluate(() => window.cloudStudy.utcMs), times[2]! + 10)
    await p.keyboard.press('[')
    assert.equal(await p.evaluate(() => window.cloudStudy.utcMs), times[2])
    await snap(p, id + '-peak')
    await b('Close panel').click()
  }
  await scene(p, 'CL32')
  for (const [width, height] of [
    [390, 844],
    [568, 320],
    [320, 568],
  ] as const) {
    await p.setViewportSize({ width, height })
    await settle(p)
    const before = await field('Left sampler').inputValue()
    await b('Swap sides').tap()
    await expect(field('Right sampler')).toHaveValue(before)
    await snap(p, 'view-' + width)
    await b('Adjust clouds').tap()
    await b('Sampling').tap()
    await field('Sampling diagnostic').selectOption('rendered')
    await expect(field('Sampling diagnostic')).toHaveValue('rendered')
    await snap(p, 'panel-' + width)
    assert(await p.locator('aside').evaluate((el) => el.scrollWidth <= el.clientWidth + 1))
    await field('Cloud precision').selectOption('byte')
    assert.equal((await resources()).diffuseFormat, 'RGBA8')
    await b('Close panel').tap()
  }
  return { peaks, bounds, diagnostics: images.size }
}
try {
  const page = await open(1)
  await snap(page, 'default')
  const normal = await pairs(page, false)
  console.log('Standard split and solo, direct beam, high layer, skip and seek passed')
  const journey = await controls(page)
  await page.close()
  const fractional = await open(1.25)
  const reduced = await pairs(fractional, true)
  await fractional.close()
  assert.deepEqual(errors, [])
  await writeFile(
    join(out, 'checks.json'),
    JSON.stringify(
      {
        engine: values.engine,
        version: browser.version(),
        journey,
        normal,
        reduced,
        warnings: [...warnings],
      },
      null,
      2,
    ),
  )
  console.log('Sampling diagnostics, controls, meteor peaks, 8-bit at 1.25× and touch passed', [
    ...warnings,
  ])
} finally {
  await browser.close()
}
