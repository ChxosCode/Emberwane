import assert from 'node:assert/strict'
import { mkdir, writeFile } from 'node:fs/promises'
import { join, dirname, resolve } from 'node:path'
import { parseArgs } from 'node:util'
import { chromium, expect, type Page } from '@playwright/test'
import { defaultStructure, type Generator } from '../../../src/simulation/clouds/morphology.ts'
import { installProbe } from '../../release/performance/probe.ts'
import { sha256 } from '../../release/artifact.ts'
import { parity } from './reviewClouds.ts'

const { values } = parseArgs({
  options: {
    url: { type: 'string', default: 'http://127.0.0.1:5196/' },
    out: { type: 'string' },
    probes: { type: 'boolean' },
  },
})
const url = new URL(values.url)
assert(
  url.protocol === 'http:' &&
    ['127.0.0.1', 'localhost'].includes(url.hostname) &&
    !url.username &&
    !url.password,
)
url.search = '?phase=c52'
assert(values.out, 'Pass --out <new folder>')
const out = resolve(values.out)
await mkdir(dirname(out), { recursive: true })
await mkdir(out)

const button = (p: Page, name: string) => p.getByRole('button', { name, exact: true })
const settle = (p: Page) => p.evaluate(() => window.cloudStudy.settle())
const shot = (p: Page, name: string) => p.screenshot({ path: join(out, name + '.png') })
async function select(p: Page, id: string) {
  await p.evaluate(async (id) => {
    const s = window.cloudStudy
    if (s.playing) s.toggle()
    await s.select(id)
    s.seek(s.scene.peakMs)
    s.resetView()
    await s.settle()
    if (s.scene.id !== id || !s.ready) throw Error(s.error || 'Failed to open ' + id)
  }, id)
}

async function compare(
  p: Page,
  id: string,
  left: Generator,
  right: Generator,
  divide: number,
  method: 'A' | 'B' = 'B',
) {
  await select(p, id)
  const setup = (model: Generator, split: boolean) =>
    p.evaluate(
      async ({ model, right, split, divide, method }) => {
        const s = window.cloudStudy
        Object.assign(s.settings, { left: model, right, split, divide, method })
        await s.settle()
        return { utc: s.utcMs, view: { ...s.view }, field: s.settings.field }
      },
      { model, right, split, divide, method },
    )
  const cut = Math.round((1280 * divide) / 100)
  const half = async (x: number, width: number) =>
    sha256(await p.screenshot({ clip: { x, y: 0, width, height: 800 } }))
  const state = await setup(left, false)
  const a = await half(0, cut)
  assert.deepEqual(await setup(right, false), state)
  const b = await half(cut, 1280 - cut)
  assert.deepEqual(await setup(left, true), state)
  await shot(p, id + '-' + left + '-' + right + '-' + method)
  assert.equal(await half(0, cut), a, 'Left half at ' + id)
  assert.equal(await half(cut, 1280 - cut), b, 'Right half at ' + id)
  return { id, left, right, divide, method, a, b }
}

async function journey(p: Page) {
  const b = (name: string) => button(p, name)
  const choice = (name: string) => p.getByLabel(name, { exact: true })
  await p.keyboard.press('h')
  await expect(p.locator('.study-controls')).toBeHidden()
  const pairs = [
    await compare(p, 'CL06', 'original', 'original', 50),
    await compare(p, 'CL06', 'original', 'cellular', 44.2),
    await compare(p, 'CL01', 'specialized', 'original', 52),
    await compare(p, 'CL13', 'cellular', 'specialized', 63.8),
    await compare(p, 'CL21', 'sculpted', 'cellular', 45),
    await compare(p, 'CL19', 'specialized', 'original', 62, 'A'),
  ]
  console.log(pairs.length, 'split images match complete solo renders')
  await select(p, 'CL06')
  await p.evaluate(async () => {
    const s = window.cloudStudy
    Object.assign(s.settings, {
      left: 'original',
      right: 'specialized',
      split: true,
      divide: 48,
      method: 'B',
    })
    await s.settle()
  })
  const key = sha256(await p.screenshot())
  await p.evaluate(async () => {
    const s = window.cloudStudy
    s.seek(7200000)
    s.view.azimuth += 45
    await s.settle()
    s.resetView()
    s.seek(s.scene.peakMs)
    await s.settle()
    window.emberProbe.sample()
  })
  await p.waitForTimeout(220)
  assert.equal(await p.evaluate(() => window.emberProbe.sample().calls), 0)
  assert.equal(sha256(await p.screenshot()), key, 'Rewind failed')
  await p.keyboard.press('h')
  await b('Adjust clouds').click()
  await b('Readings').click()
  const firstRequest = performance.now()
  await b('Measure meteor').click()
  const peak = p.locator('.model-table tr').filter({ hasText: 'Cloudy peak' }).first()
  await expect(peak).toContainText('+2.43 mag')
  const pairedRequestMs = performance.now() - firstRequest
  await expect(p.getByText('-72.72 ms', { exact: true })).toBeVisible()
  await p.getByText('-72.72 ms', { exact: true }).scrollIntoViewIfNeeded()
  await shot(p, 'crossing')
  const before = await peak.locator('td').allInnerTexts()
  await b('Swap sides').click()
  await expect(peak.locator('td')).toHaveText([...before].reverse())
  await p.getByRole('slider', { name: 'Comparison divider' }).press('ArrowRight')
  await expect(peak.locator('td')).toHaveText([...before].reverse())
  await b('Read sky at center').click()
  await expect(p.locator('.model-table')).toHaveCount(2)
  await p.getByRole('combobox', { name: 'Resolution' }).selectOption('light')
  await expect(p.locator('.model-table')).toHaveCount(2)
  await p.getByRole('combobox', { name: 'Resolution' }).selectOption('standard')
  // Exercise partial failure inside the worker without altering the actual
  // field. A retry must reuse the same sightline and both valid configs.
  await p.evaluate(() => {
    const native = Worker.prototype.postMessage
    Worker.prototype.postMessage = new Proxy(native, {
      apply(fn, worker, args) {
        if (args[0]?.fields?.length === 2) {
          const payload = structuredClone(args[0])
          payload.fields[0].revision = 0
          Worker.prototype.postMessage = native
          return Reflect.apply(fn, worker, [payload])
        }
        return Reflect.apply(fn, worker, args)
      },
    })
  })
  await b('Measure meteor').click()
  await expect(b('Retry')).toBeVisible()
  await expect(peak.locator('td')).toHaveText(['—', '+2.43 mag'])
  await b('Retry').click()
  await expect(peak.locator('td')).toHaveText([...before].reverse())
  // This deliberately dense fixture hides the Original flight while
  // a shallow Cellular crown still transmits measurable direct light.
  await p.evaluate(() => {
    const s = window.cloudStudy.settings
    const w = s.field!
    s.field = {
      ...w,
      seed: 24,
      low: { ...w.low, depth: 24, coverage: 74, thickness: 0.55 },
      high: { ...w.high, depth: 0 },
    }
    s.structure = { ...s.structure, low: { ...s.structure.low, development: 0 } }
  })
  await expect(p.locator('.model-table')).toHaveCount(0)
  await b('Measure meteor').click()
  await expect(peak.locator('td')).toHaveText([/mag/, 'Below threshold'])
  const hidden = await peak.locator('td').allInnerTexts()
  await p.evaluate(() => {
    const s = window.cloudStudy.settings
    // Change the input in the same turn as dispatch. A late answer must
    // never be attached to the new field.
    document.querySelectorAll('aside button').forEach((b) => {
      if (b.textContent?.trim() === 'Measure meteor') (b as HTMLButtonElement).click()
    })
    s.structure = { ...s.structure, low: { ...s.structure.low, development: 0.5 } }
  })
  await expect(b('Measure meteor')).toBeEnabled()
  await settle(p)
  await expect(p.locator('.model-table')).toHaveCount(0)
  await b('Read sky at center').click()
  await expect(p.locator('.model-table')).toHaveCount(1)
  await b('Shape').click()
  await choice('Isolate layers').selectOption('high')
  await b('Readings').click()
  await expect(p.locator('.model-table')).toHaveCount(0)
  await b('Shape').click()
  await choice('Isolate layers').selectOption('both')
  await b('Close panel').click()
  await b('Close comparison').click()
  await choice('Scene').selectOption('CL21')
  await p.waitForFunction(() => window.cloudStudy.ready && window.cloudStudy.scene.id === 'CL21')
  await b('Pause at key moment').click()
  await b('Adjust clouds').click()
  await b('Compare settings').click()
  const erosion = choice('Erosion')
  await erosion.press('End')
  await settle(p)
  const locked = () =>
    p.evaluate(() => {
      const s = window.cloudStudy.settings
      return [s.structure.low.erosion, s.frozen?.structure.low.erosion, s.frozen?.side]
    })
  assert.deepEqual(await locked(), [1, 0.5, 'left'])
  await b('Swap sides').click()
  assert.deepEqual(await locked(), [1, 0.5, 'right'])
  await b('Close panel').click()
  await shot(p, 'authored')
  await b('Adjust clouds').click()
  await b('Release settings').click()
  await b('Lab').click()
  await b('Compare sampling').click()
  await choice('Comparison profile').selectOption('shadows')
  await expect(choice('Right method')).toHaveValue('C')
  await b('Compare models').click()
  await b('Shape').click()
  await b('Close panel').click()
  await choice('Generator').selectOption('sculpted')
  await choice('Scene').selectOption('CL19')
  await p.waitForFunction(() => window.cloudStudy.ready && window.cloudStudy.scene.id === 'CL19')
  await b('Adjust clouds').click()
  await choice('Filament length').press('Home')
  await expect(choice('Filament length')).toHaveValue('0')
  await b('Reset high structure').click()
  await b('Compare settings').click()
  await shot(p, 'desktop')
  for (const [width, height] of [
    [390, 844],
    [568, 320],
    [320, 568],
  ] as const) {
    await p.setViewportSize({ width, height })
    await settle(p)
    await b('Release settings').tap()
    await b('Freeze right').tap()
    await b('Close panel').tap()
    await b('Swap sides').tap()
    await expect(choice('Left generator')).toBeVisible()
    await shot(p, 'viewer-' + width)
    await b('Adjust clouds').tap()
    await choice('Isolate layers').selectOption('high')
    await expect(choice('Isolate layers')).toHaveValue('high')
    await shot(p, 'panel-' + width)
    assert(
      await p.locator('aside').evaluate((el) => el.scrollWidth <= el.clientWidth + 1),
      'Panel overflow',
    )
  }
  return { pairs, before, key, hidden, pairedRequestMs }
}
const browser = await chromium.launch({
  args: [
    '--enable-gpu',
    ...(process.platform === 'darwin' ? ['--use-gl=angle', '--use-angle=metal'] : []),
  ],
})
try {
  const p = await browser.newPage({
    viewport: { width: 1280, height: 800 },
    hasTouch: true,
    reducedMotion: 'reduce',
  })
  const errors: string[] = [],
    warnings = new Set<string>()
  p.on('pageerror', (e) => errors.push(e.message))
  p.on('console', (m) => {
    if (m.type() === 'error') errors.push(m.text())
    if (m.type() === 'warning') warnings.add(m.text())
  })
  p.on('response', (r) => {
    if (r.status() >= 400) errors.push(r.status() + ' ' + r.url())
  })
  await p.addInitScript(installProbe)
  p.setDefaultTimeout(8000)
  try {
    await p.goto(url.href)
    await expect(p).toHaveURL(url.href)
    await expect(p).toHaveTitle(/Cloud study/i)
    await p.waitForFunction(() => window.cloudStudy?.ready || window.cloudStudy?.error)
    await settle(p)
    await expect(p.getByRole('main', { name: 'Cloud morphology study' })).toBeVisible()
    await expect(p.locator('canvas')).toBeVisible()
    await expect(p.getByLabel('Scene', { exact: true }).locator('option')).toHaveCount(22)
    const probes = []
    for (const generator of ['original', 'sculpted', 'cellular', 'specialized'] as const) {
      console.log(generator)
      const result = await parity(
        p,
        generator === 'original'
          ? undefined
          : { version: 1, generator, low: defaultStructure(), high: defaultStructure() },
      )
      probes.push({ generator, ...result })
    }
    const ui = values.probes ? null : await journey(p)
    await expect(p.locator('vite-error-overlay')).toHaveCount(0)
    assert.deepEqual(errors, [])
    await writeFile(
      join(out, 'results.json'),
      JSON.stringify({ chromium: browser.version(), probes, ui, warnings: [...warnings] }, null, 2),
    )
  } catch (error) {
    console.error(errors, [...warnings])
    await shot(p, 'failure').catch(() => {})
    throw error
  }
} finally {
  await browser.close()
}
