// Run this separately from the GPU timing sweep. Captures never advance the study clock.
import assert from 'node:assert/strict'
import { mkdir, writeFile } from 'node:fs/promises'
import { resolve, dirname, join } from 'node:path'
import { parseArgs } from 'node:util'
import { chromium, webkit, expect, type Page } from '@playwright/test'
import { sha256 } from '../../release/artifact.ts'
import { control, candidate, views } from './optimization.ts'
import type { OptimizationChoice } from '../../../src/renderer/clouds/optimization.ts'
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
url.search = '?phase=c543'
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
  p.setDefaultTimeout(30000)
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
  await expect(
    p.getByRole('main', { name: 'Cloud illumination and atmospheric optimization study' }),
  ).toBeVisible()
  await p.waitForFunction(() => window.cloudStudy?.ready || window.cloudStudy?.error)
  await button(p, 'Pause at key moment').click()
  await settle(p)
  await expect(select(p, 'Scene')).toHaveValue('CL02')
  await expect(select(p, 'Scene').locator('option')).toHaveCount(35)
  await expect(select(p, 'Left rendering')).toHaveValue('control')
  await expect(select(p, 'Right rendering')).toHaveValue('candidate')
  await expect(select(p, 'Comparison mode')).toHaveValue('combined')
  assert.deepEqual(errors, [])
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
      field: study.settings.left,
    }
  }, settings)
}
const hash = async (p: Page) => sha256(await p.screenshot())

async function pairs(p: Page, byte: boolean) {
  await button(p, 'Hide controls').click()
  await expect(p.locator('.study-controls')).toBeHidden()
  if (!byte) {
    for (const id of ['CL23', 'CL22']) {
      await scene(p, id)
      for (const optView of Object.keys(views) as Settings['optView'][]) {
        if (id === 'CL22' && !['steps', 'air', 'pass', 'final'].includes(optView)) continue
        await change(p, { optView, method: optView === 'transmission' ? 'A' : 'B' })
        await snap(p, id + '-' + optView)
      }
    }
    await change(p, { optView: 'final', method: 'B' })
  }
  const cut = byte ? 544 : 736
  const part = async (x: number, width: number) =>
    sha256(await p.screenshot({ clip: { x, y: 0, width, height: viewport.height } }))
  const reports = []
  const cases: [string, OptimizationChoice, OptimizationChoice][] = [
    ['CL23', control, candidate],
    [
      'CL24',
      { ...control, light: 'adaptive', air: 'incremental' },
      { ...control, light: 'refined' },
    ],
    ['CL18', { ...control, sampler: 'geometry', placement: 'midpoint' }, control],
    ['CL27', { ...control, air: 'distance' }, candidate],
  ]
  for (const [id, left, right] of cases) {
    await scene(p, id)
    const set = (optLeft: OptimizationChoice, split: boolean) =>
      change(p, {
        split,
        optMode: 'combined',
        optLeft,
        optRight: right,
        divide: (100 * cut) / viewport.width,
        precision: byte ? 'byte' : 'auto',
        method: 'B',
        optView: 'final',
      })
    const at = await set(left, false)
    const a = await part(0, cut)
    const solo = await hash(p)
    assert.deepEqual(await set(right, false), at)
    const b = await part(cut, viewport.width - cut)
    assert.notEqual(await hash(p), solo, id + ' inactive comparison')
    assert.deepEqual(await set(left, true), at)
    assert.equal(await part(0, cut), a, id + ' left vs solo')
    assert.equal(await part(cut, viewport.width - cut), b, id + ' right vs solo')
    const split = await hash(p)
    const resources = await p.evaluate(() => window.cloudResources!())
    assert.equal(resources.targets, 2)
    assert.equal(resources.diffuseFormat, byte || !resources.floatSupported ? 'RGBA8' : 'RGBA16F')
    if (id === 'CL24') assert(resources.atlasBytes > 0)
    await p.evaluate(async () => {
      const s = window.cloudStudy
      s.seek(63000)
      s.view.azimuth += 37
      await s.settle()
      s.resetView()
      s.seek(s.scene.peakMs)
      await s.settle()
    })
    assert.equal(await hash(p), split, id + ' rewind')
    reports.push({ id, left, right, a, b, split, resources })
  }
  await scene(p, 'CL26')
  for (const method of ['C', 'A', 'off'] as const) {
    await change(p, { method, split: false, optLeft: control })
    const before = await hash(p)
    await change(p, { optLeft: { ...candidate, light: 'refined', placement: 'midpoint' } })
    assert.equal(await hash(p), before, method + ' should be shared')
  }
  await change(p, {
    method: 'B',
    divide: 50,
    split: true,
    optLeft: control,
    optRight: candidate,
    isolation: 'both',
  })
  await p.keyboard.press('h')
  return reports
}
async function controls(p: Page) {
  const b = (name: string) => button(p, name),
    field = (name: string) => select(p, name)
  const resources = async () => {
    await settle(p)
    return p.evaluate(() => window.cloudResources!())
  }
  const snapshot = () => change(p, {})
  await scene(p, 'CL23')
  const before = await snapshot()
  await snap(p, 'desktop')
  await field('Comparison mode').selectOption('highlights')
  await field('Right rendering').selectOption('shoulder')
  await b('Swap sides').press('Enter')
  await expect(field('Left rendering')).toHaveValue('shoulder')
  await b('Adjust clouds').click()
  await expect(field('Shared atmosphere')).toHaveValue('transport')
  await b('Clean comparison').click()
  await expect(field('Right rendering')).toHaveValue('candidate')
  assert.deepEqual(await snapshot(), before)
  for (const t of [0, 28, 8]) {
    await b(t + ' s').click()
    await settle(p)
    assert.deepEqual(
      await p.evaluate(() => [window.cloudStudy.elapsedMs, window.cloudStudy.playing]),
      [1000 * t, false],
    )
  }
  const images = new Set<string>()
  for (const view of Object.keys(views)) {
    await field('Diagnostic view').selectOption(view)
    await settle(p)
    await expect(field('Diagnostic view')).toHaveValue(view)
    images.add(sha256(await p.screenshot({ clip: { x: 33, y: 118, width: 732, height: 488 } })))
  }
  assert(images.size >= 13, 'Diagnostic views did not update')
  await b('Clean comparison').click()
  await field('Comparison mode').selectOption('illumination')
  await field('Right rendering').selectOption('refined')
  assert((await resources()).atlasBytes > 0)
  await field('Comparison mode').selectOption('atmosphere')
  await field('Right rendering').selectOption('incremental')
  assert.equal((await resources()).atlasBytes, 0)
  await field('Comparison mode').selectOption('sampling')
  await field('Right rendering').selectOption('geometry:midpoint')
  await field('Left rendering').selectOption('adaptive:screen')
  assert.equal((await resources()).boundsBytes, 0)
  await field('Left rendering').selectOption('combined:screen')
  assert((await resources()).boundsBytes > 0)
  await field('Maximum samples').press('Home')
  await field('Target spacing').press('End')
  await b('Clean comparison').click()
  await expect(field('Maximum samples')).toHaveValue('64')
  await expect(field('Target spacing')).toHaveValue('350')
  assert.deepEqual(await snapshot(), before)
  await b('Lab').click()
  await snap(p, 'lab')
  await b('Close panel').click()
  const divider = p.getByRole('slider', { name: 'Comparison divider' })
  const value = await divider.getAttribute('aria-valuenow')
  await divider.press('ArrowRight')
  assert.notEqual(await divider.getAttribute('aria-valuenow'), value)
  await p.keyboard.press('t')
  assert.equal((await resources()).boundsBytes, 0)
  await p.keyboard.press('o')
  assert.equal((await resources()).bytes, 0)
  await p.keyboard.press('b')
  assert((await resources()).boundsBytes > 0)
  await b('Close comparison').click()
  await expect(field('Rendering')).toHaveValue('control')
  await b('Split view').click()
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
    await b('Compare').click()
    await field('Left placement').selectOption('midpoint')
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
    const before = await field('Left rendering').inputValue()
    await b('Swap sides').tap()
    await expect(field('Right rendering')).toHaveValue(before)
    await snap(p, 'view-' + width)
    await b('Adjust clouds').tap()
    await b('Compare').tap()
    await field('Diagnostic view').selectOption('saturation')
    await expect(field('Diagnostic view')).toHaveValue('saturation')
    await snap(p, 'panel-' + width)
    assert(await p.locator('aside').evaluate((el) => el.scrollWidth <= el.clientWidth + 1))
    await field('Cloud precision').selectOption('byte')
    assert.equal((await resources()).diffuseFormat, 'RGBA8')
    await b('Close panel').tap()
  }

  return { peaks, diagnostics: images.size }
}

try {
  const page = await open(1)
  const normal = await pairs(page, false)
  const optics = await page.evaluate(() => window.probeSegments!())
  assert.equal(optics.length, 44)
  for (const r of optics) {
    assert(
      Math.max(r.sharedError, r.incrementalError) < (r.steps === 7 ? 0.01 : 0.002),
      JSON.stringify(r),
    )
    assert(
      Math.max(r.sharedAddedError, r.incrementalAddedError) < (r.steps === 7 ? 0.002 : 0.001),
      JSON.stringify(r),
    )
    assert(r.dualError < 0.00001, JSON.stringify(r))
  }
  console.log('Split, solo, seek, shared displays and optical probes passed')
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
        normal,
        reduced,
        journey,
        optics,
        warnings: [...warnings],
      },
      null,
      2,
    ),
  )
  console.log(
    'Touch controls, diagnostic images, peak navigation and byte precision passed',
    journey,
    [...warnings],
  )
} finally {
  await browser.close()
}
