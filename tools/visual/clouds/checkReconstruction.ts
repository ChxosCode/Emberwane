// Exercise the dedicated study, including hardware format detection. Never
// run these readbacks during a benchmark or write any evidence into the app.
import assert from 'node:assert/strict'
import { mkdir, writeFile } from 'node:fs/promises'
import { join, dirname, resolve } from 'node:path'
import { parseArgs } from 'node:util'
import { chromium, webkit, expect, type Page } from '@playwright/test'
import { sha256 } from '../../release/artifact.ts'
import type { Filter, Precision } from './reconstruction.ts'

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
url.search = '?phase=c541'
assert(
  values.out && ['chromium', 'webkit'].includes(values.engine),
  'Pass --out <fresh folder> [--engine chromium|webkit]',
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
const errors: string[] = []
const warnings = new Set<string>()
const button = (p: Page, name: string) => p.getByRole('button', { name, exact: true })
const control = (p: Page, name: string) => p.getByLabel(name, { exact: true })
const snap = (p: Page, name: string) => p.screenshot({ path: join(out, name + '.png') })
const settle = (p: Page) => p.evaluate(() => window.cloudStudy.settle())
async function open(fallback = false) {
  const p = await browser.newPage({
    viewport,
    deviceScaleFactor: fallback ? 1.25 : 1,
    hasTouch: true,
    reducedMotion: 'reduce',
  })
  p.setDefaultTimeout(15000)
  p.on('pageerror', (e) => errors.push(e.message))
  p.on('console', (m) => {
    if (m.type() === 'error') errors.push(m.text())
    if (m.type() === 'warning') warnings.add(m.text())
  })
  p.on('response', (r) => {
    if (r.status() >= 400) errors.push(r.status() + ' ' + r.url())
  })
  if (fallback)
    await p.addInitScript(() => {
      const proto = WebGL2RenderingContext.prototype
      proto.getExtension = new Proxy(proto.getExtension, {
        apply(fn, ctx, args) {
          return /^EXT_color_buffer_(half_)?float$/i.test(args[0])
            ? null
            : Reflect.apply(fn, ctx, args)
        },
      })
    })
  await p.goto(url.href)
  await expect(p).toHaveURL(url.href)
  await expect(p).toHaveTitle(/Cloud study/)
  await expect(p.locator('vite-error-overlay')).toHaveCount(0)
  await expect(p.getByRole('main', { name: 'Cloud reconstruction study' })).toBeVisible()
  await p.waitForFunction(() => window.cloudStudy?.ready || window.cloudStudy?.error)
  await button(p, 'Pause at key moment').click()
  await settle(p)
  await expect(control(p, 'Left reconstruction')).toHaveValue('encoded')
  await expect(control(p, 'Right reconstruction')).toHaveValue('linear')
  if (fallback) await expect(p.getByText(/Float unavailable/)).toBeVisible()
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
async function probe(p: Page, precision: Precision) {
  await control(p, 'Cloud precision').selectOption(precision)
  await settle(p)
  const result = await p.evaluate(async () => {
    const s = window.cloudStudy,
      resources = window.cloudResources!()
    const gl = document
      .querySelector<HTMLCanvasElement>('canvas[aria-label="Night sky"]')!
      .getContext('webgl2')!
    // Query both actual diffuse attachments rather than just the capability flag.
    const original = gl.drawElements
    const bits: number[] = []
    gl.drawElements = function (...args) {
      original.call(gl, ...args)
      if (gl.getParameter(gl.FRAMEBUFFER_BINDING) && gl.getParameter(gl.VIEWPORT)[2] === 512) {
        bits.push(
          gl.getFramebufferAttachmentParameter(
            gl.FRAMEBUFFER,
            gl.COLOR_ATTACHMENT0,
            gl.FRAMEBUFFER_ATTACHMENT_RED_SIZE,
          ),
        )
      }
    }
    try {
      s.redraw()
      await s.settle()
    } finally {
      gl.drawElements = original
    }
    return { bits, resources, fixture: window.probeReconstruction!() }
  })
  const { resources: r, fixture: f, bits } = result
  const float = precision === 'auto' && r.floatSupported
  assert.equal(f.floating, float)
  assert.equal(r.diffuseFormat, float ? 'RGBA16F' : 'RGBA8')
  assert.equal(r.diffuseBytes, 2 * 512 * 320 * (float ? 8 : 4))
  assert.equal(r.bytes, r.skyBytes + r.diffuseBytes + r.densityBytes + r.atlasBytes)
  assert(bits.length >= 2 && bits.every((size) => size === (float ? 16 : 8)), JSON.stringify(bits))
  for (const [i, e] of f.encoded.entries()) {
    const l = f.linear[i]!
    assert.equal(l.transmission, e.transmission)
    assert(Math.abs(l.uniform - e.uniform) < 0.0001 && Math.abs(l.uniform - 0.25) < 0.0021)
    assert(l.faint > 0 && l.faint < 0.0011 && e.faint >= 0 && e.faint < 0.0011)
    assert(Math.abs(l.edge + e.transmission - 1) < 0.0021)
    if (i < 2) {
      assert(Math.abs(e.edge - 0.25) < 0.003 && Math.abs(l.edge - 0.5) < 0.003)
      assert(Math.abs(e.transmission - 0.5) < 0.003)
    }
  }
  assert(Math.abs(f.linear[0]!.faint - 0.00025) < 0.00002)
  return result
}

async function compare(p: Page, id: string, precision: Precision, divide: number, filter: Filter) {
  await scene(p, id)
  const opposite = filter === 'linear' ? 'encoded' : 'linear'
  const set = (first: Filter, split: boolean, transmission = false) =>
    p.evaluate(
      async ({ precision, divide, first, split, transmission }) => {
        const s = window.cloudStudy
        Object.assign(s.settings, {
          precision,
          divide,
          split,
          filterLeft: first,
          filterRight: first === 'linear' ? 'encoded' : 'linear',
          method: transmission ? 'A' : 'B',
          diagnostic: transmission ? 'transmission' : 'final',
        })
        await s.settle()
        return {
          utc: s.utcMs,
          field: s.settings.field,
          view: { ...s.view },
          lighting: s.settings.lightingLeft,
        }
      },
      { precision, divide, first, split, transmission },
    )
  const region = async (x: number, width: number) =>
    sha256(await p.screenshot({ clip: { x, y: 0, width, height: viewport.height } }))
  const cut = (viewport.width * divide) / 100
  const state = await set(filter, false)
  const left = await region(0, cut)
  assert.deepEqual(await set(opposite, false), state)
  const right = await region(cut, viewport.width - cut)
  assert.deepEqual(await set(filter, true), state)
  assert.equal(await region(0, cut), left, id + ' left split')
  assert.equal(await region(cut, viewport.width - cut), right, id + ' right split')
  const image = sha256(await p.screenshot())
  await p.evaluate(async () => {
    const s = window.cloudStudy
    s.seek(100000)
    s.view.azimuth += 44
    await s.settle()
    s.resetView()
    s.seek(s.scene.peakMs)
    await s.settle()
  })
  assert.equal(sha256(await p.screenshot()), image, 'Seek mismatch ' + id)
  await set(filter, false, true)
  const direct = sha256(await p.screenshot())
  await set(opposite, false, true)
  assert.equal(sha256(await p.screenshot()), direct, 'Changed direct transmission')
  await set(filter, true)
  return { id, precision, divide, filter, image, left, right, direct }
}
async function controls(p: Page) {
  const b = (name: string) => button(p, name)
  const field = (name: string) => control(p, name)
  await field('Left reconstruction').selectOption('encoded')
  await expect(field('Right reconstruction')).toHaveValue('linear')
  await b('Swap sides').press('Enter')
  await expect(field('Left reconstruction')).toHaveValue('linear')
  await field('Left reconstruction').selectOption('encoded')
  await expect(field('Right reconstruction')).toHaveValue('linear')
  const divider = p.getByRole('slider', { name: 'Comparison divider' })
  const start = await divider.getAttribute('aria-valuenow')
  await divider.press('ArrowRight')
  assert.notEqual(start, await divider.getAttribute('aria-valuenow'))
  await b('Close comparison').click()
  await field('Reconstruction').selectOption('linear')
  await b('Split view').click()
  await expect(field('Right reconstruction')).toHaveValue('encoded')
  await b('Adjust clouds').click()
  await field('Shared illumination').selectOption('hybrid')
  await field('Shared atmosphere').selectOption('distance')
  await settle(p)
  const atlas = await p.evaluate(() => window.cloudResources!())
  if (atlas.floatSupported) assert(atlas.atlasBytes > 0)
  await b('Lab').click()
  await expect(p.locator('aside')).toContainText('Hybrid')
  await expect(p.locator('aside')).toContainText('Distance')
  await snap(p, 'lab')
  await b('Light').click()
  await field('Shared illumination').selectOption('analytical')
  await field('Shared atmosphere').selectOption('transport')
  await b('Close panel').click()
  const peaks = []
  for (const id of ['CL06', 'CL22']) {
    await scene(p, id)
    await b('Adjust clouds').click()
    await b('Readings').click()
    await b('Measure meteor').click()
    await expect(b('Cloudy peak')).toBeEnabled()
    const targets = []
    for (const name of ['Emission peak', 'Clear peak', 'Cloudy peak']) {
      const at = Number(await b(name).getAttribute('data-utc'))
      await b(name).click()
      await settle(p)
      assert.deepEqual(
        await p.evaluate(() => [window.cloudStudy.utcMs, window.cloudStudy.playing]),
        [at, false],
      )
      targets.push(at)
    }
    assert.equal(targets[2]! - targets[1]!, id === 'CL06' ? -3.25 : -78.15625)
    peaks.push({ id, targets })
    await b('Swap sides').click()
    await field('Cloud precision').selectOption('byte')
    await expect(b('Cloudy peak')).toHaveAttribute('data-utc', String(targets[2]))
    await b('Step forward').tap()
    assert.equal(await p.evaluate(() => window.cloudStudy.utcMs), targets[2]! + 10)
    await p.keyboard.press('[')
    assert.equal(await p.evaluate(() => window.cloudStudy.utcMs), targets[2])
    await snap(p, id + '-peak')
    await b('Weather').click()
    await field('Weather preset').selectOption('fair')
    await b('Readings').click()
    await expect(b('Cloudy peak')).toHaveCount(0)
    await b('Close panel').click()
  }
  await scene(p, 'CL24')
  await field('Cloud precision').selectOption('auto')
  await b('Pause at key moment').click()
  await p.keyboard.press('o')
  await settle(p)
  assert.equal((await p.evaluate(() => window.cloudResources!())).bytes, 0)
  await p.keyboard.press('b')
  await settle(p)
  await snap(p, 'towers')
  for (const [width, height] of [
    [390, 844],
    [568, 320],
    [320, 568],
  ] as const) {
    await p.setViewportSize({ width, height })
    await settle(p)
    const before = await field('Left reconstruction').inputValue()
    await b('Swap sides').tap()
    await expect(field('Right reconstruction')).toHaveValue(before)
    await field('Cloud precision').selectOption(width === 390 ? 'auto' : 'byte')
    await settle(p)
    await snap(p, 'mobile-' + width)
    await b('Adjust clouds').tap()
    await b('Lab').tap()
    await expect(p.locator('aside')).toContainText(
      width === 390 && atlas.floatSupported ? 'RGBA16F' : 'RGBA8',
    )
    await snap(p, 'lab-' + width)
    assert(await p.locator('aside').evaluate((el) => el.scrollWidth <= el.clientWidth + 1))
    await b('Close panel').tap()
  }
  return peaks
}
try {
  const p = await open()
  await snap(p, 'default')
  const auto = await probe(p, 'auto'),
    byte = await probe(p, 'byte')
  assert.equal(auto.resources.skyBytes, byte.resources.skyBytes)
  await button(p, 'Hide controls').click()
  const pairs = [
    await compare(p, 'CL02', 'auto', 37.5, 'encoded'),
    await compare(p, 'CL27', 'byte', 62.5, 'linear'),
  ]
  await p.keyboard.press('h')
  await control(p, 'Cloud precision').selectOption('auto')
  const peaks = await controls(p)
  await p.close()
  const fallback = await open(true)
  const reduced = await probe(fallback, 'auto')
  assert(!reduced.resources.floatSupported && !reduced.resources.floating)
  await snap(fallback, 'fallback')
  await button(fallback, 'Hide controls').click()
  pairs.push(await compare(fallback, 'CL22', 'auto', 42.5, 'encoded'))
  await fallback.close()
  assert.deepEqual(errors, [])
  await writeFile(
    join(out, 'checks.json'),
    JSON.stringify(
      {
        engine: values.engine,
        version: browser.version(),
        auto,
        byte,
        reduced,
        pairs,
        peaks,
        warnings: [...warnings],
      },
      null,
      2,
    ),
  )
  console.log(
    'Format, GPU filtering, transmission, split/solo, peak controls, replay and touch passed.',
    [...warnings],
  )
} finally {
  await browser.close()
}
