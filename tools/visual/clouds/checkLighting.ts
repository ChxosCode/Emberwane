// Focused C.5.3 checks. Keep readbacks out of the performance runs.
import assert from 'node:assert/strict'
import { mkdir, writeFile } from 'node:fs/promises'
import { dirname, resolve, join } from 'node:path'
import { parseArgs } from 'node:util'
import { chromium, expect, type Page } from '@playwright/test'
import { sha256 } from '../../release/artifact.ts'
import { advanced, control } from './lightingSequence.ts'
import type { LightingView } from './lighting.ts'

const { values } = parseArgs({
  options: { url: { type: 'string', default: 'http://127.0.0.1:5196/' }, out: { type: 'string' } },
})
const url = new URL(values.url)
assert(
  url.protocol === 'http:' &&
    ['127.0.0.1', 'localhost'].includes(url.hostname) &&
    !url.username &&
    !url.password,
)
url.search = '?phase=c53'
assert(values.out, 'Use --out <new folder>')
const out = resolve(values.out)
await mkdir(dirname(out), { recursive: true })
await mkdir(out)
const errors: string[] = []
const warnings = new Set<string>()
const screen = { width: 1280, height: 800 }
const browser = await chromium.launch({
  args: [
    '--enable-gpu',
    ...(process.platform === 'darwin' ? ['--use-gl=angle', '--use-angle=metal'] : []),
  ],
})
async function open(ratio = 1, bytes = false) {
  const p = await browser.newPage({
    viewport: screen,
    deviceScaleFactor: ratio,
    hasTouch: true,
    reducedMotion: 'reduce',
  })
  p.setDefaultTimeout(9000)
  p.on('pageerror', (e) => errors.push(e.message))
  p.on('console', (m) => {
    if (m.type() === 'error') errors.push(m.text())
    if (m.type() === 'warning') warnings.add(m.text())
  })
  if (bytes)
    await p.addInitScript(() => {
      const native = WebGL2RenderingContext.prototype.getExtension
      WebGL2RenderingContext.prototype.getExtension = new Proxy(native, {
        apply(fn, ctx, args) {
          if (String(args[0]).toLowerCase().includes('color_buffer_float')) return null
          return Reflect.apply(fn, ctx, args)
        },
      })
    })
  await p.goto(url.href)
  assert.equal(p.url(), url.href)
  await expect(p).toHaveTitle(/Cloud study/i)
  await expect(p.getByRole('main', { name: 'Cloud illumination study' })).toBeVisible()
  await expect(p.locator('vite-error-overlay')).toHaveCount(0)
  await p.waitForFunction(() => window.cloudStudy?.ready || window.cloudStudy?.error)
  await p.evaluate(async () => {
    const s = window.cloudStudy
    s.seek(s.scene.peakMs)
    await s.settle()
  })
  await expect(p.getByLabel('Comparison mode')).toHaveValue('combined')
  return p
}
const button = (p: Page, name: string) => p.getByRole('button', { name, exact: true })
const settle = (p: Page) => p.evaluate(() => window.cloudStudy.settle())
const screenshot = (p: Page, n: string) => p.screenshot({ path: join(out, n + '.png') })
async function select(p: Page, id: string) {
  await p.evaluate(async (id) => {
    const s = window.cloudStudy
    await s.select(id)
    if (!s.ready || s.scene.id !== id) throw Error(s.error || id)
    s.seek(s.scene.peakMs)
    s.resetView()
    await s.settle()
  }, id)
}
async function compare(p: Page, id: string, a: LightingView, b: LightingView, divide = 37.5) {
  await select(p, id)
  const setup = (left: LightingView, split: boolean) =>
    p.evaluate(
      async ({ left, b, divide, split }) => {
        const s = window.cloudStudy
        Object.assign(s.settings, {
          compare: 'combined',
          lightingLeft: left,
          lightingRight: b,
          divide,
          split,
        })
        await s.settle()
        return [s.utcMs, { ...s.view }, s.settings.field]
      },
      { left, b, divide, split },
    )
  const cut = (screen.width * divide) / 100
  const part = async (x: number, width: number) =>
    sha256(await p.screenshot({ clip: { x, y: 0, width, height: screen.height } }))
  const snapshot = await setup(a, false)
  const left = await part(0, cut)
  assert.deepEqual(await setup(b, false), snapshot)
  const right = await part(cut, screen.width - cut)
  assert.deepEqual(await setup(a, true), snapshot)
  assert.equal(await part(0, cut), left, id + ' left split')
  assert.equal(await part(cut, screen.width - cut), right, id + ' right split')
  return { id, a, b, divide, left, right }
}

// Catch NaNs before display conversion hides them. In particular, watch
// the last shadow slice where the distance to the cloud top can be zero.
async function finiteTargets(p: Page) {
  await select(p, 'CL04')
  const sizes = await p.evaluate(async () => {
    const s = window.cloudStudy
    s.settings.split = false
    s.settings.lightingLeft = { light: 'hybrid', air: 'transport' }
    await s.settle()
    if (window.cloudResources!().atlas !== 'RG16F') return null
    const gl = document
      .querySelector<HTMLCanvasElement>('canvas[aria-label="Night sky"]')!
      .getContext('webgl2')!
    const draw = gl.drawElements
    const checked: number[] = []
    let failed = false
    gl.drawElements = function (...args) {
      draw.call(gl, ...args)
      if (!gl.getParameter(gl.FRAMEBUFFER_BINDING)) return
      const [, , w, h] = gl.getParameter(gl.VIEWPORT) as [number, number, number, number]
      if (![384, 512].includes(w)) return
      const samples = new Float32Array(w * h * 4)
      gl.readPixels(0, 0, w, h, gl.RGBA, gl.FLOAT, samples)
      checked.push(w)
      if (gl.getError() !== gl.NO_ERROR || samples.some((x) => !Number.isFinite(x) || x < 0))
        failed = true
    }
    try {
      for (const t of [7950, 8000]) {
        s.seek(t)
        await s.settle()
      }
    } finally {
      gl.drawElements = draw
    }
    if (failed) throw Error('Nonfinite or invalid lighting buffer')
    return checked
  })
  if (sizes) assert(sizes.includes(384) && sizes.includes(512))
  return sizes
}
async function skyChecks(p: Page) {
  const probes = await p.evaluate(() => window.probeSegments!())
  assert.equal(probes.length, 44)
  for (const r of probes) {
    assert(r.transmissionError < (r.steps === 7 ? 0.01 : 0.002), JSON.stringify(r))
    assert(r.addedError < (r.steps === 7 ? 0.002 : 0.001), JSON.stringify(r))
  }
  await p.keyboard.press('h')
  await expect(p.locator('.study-controls')).toBeHidden()
  const sizes = await finiteTargets(p)
  const hybrid = advanced[0]!,
    analytical = advanced[1]!,
    spatial = advanced[2]!
  const pairs = [
    await compare(p, 'CL03', control, hybrid),
    await compare(p, 'CL23', analytical, spatial, 55),
    await compare(p, 'CL06', spatial, hybrid, 47.5),
    await compare(p, 'CL27', { light: 'hybrid', air: 'distance' }, hybrid, 62.5),
  ]
  console.log('Air segments, finite textures and paired renders passed')
  await select(p, 'CL26')
  for (const air of ['distance', 'transport'] as const) {
    const center = async (isolation: 'both' | 'high') => {
      await p.evaluate(
        async ({ isolation, air }) => {
          const s = window.cloudStudy
          Object.assign(s.settings, {
            isolation,
            split: false,
            lightingLeft: { light: 'hybrid', air },
            diagnostic: 'air',
          })
          await s.settle()
        },
        { isolation, air },
      )
      return sha256(await p.screenshot({ clip: { x: 635, y: 395, width: 10, height: 10 } }))
    }
    assert.equal(
      await center('both'),
      await center('high'),
      'Air changed in the unobstructed CL26 gap',
    )
  }
  // The high layer has a single sample. Changing its density must not
  // change the reported distance to ice on this fully occupied sightline.
  const ice = async (depth: number) => {
    await p.evaluate(async (depth) => {
      const s = window.cloudStudy,
        w = s.settings.field!
      s.settings.diagnostic = 'distance'
      s.settings.field = { ...w, high: { ...w.high, depth } }
      await s.settle()
    }, depth)
    return sha256(await p.screenshot({ clip: { x: 635, y: 395, width: 10, height: 10 } }))
  }
  assert.equal(await ice(0.2), await ice(3), 'Distance depends on cloud opacity')
  await p.evaluate(() =>
    Object.assign(window.cloudStudy.settings, { isolation: 'both', diagnostic: 'final' }),
  )
  await select(p, 'CL29')
  const night = sha256(await p.screenshot())
  await select(p, 'CL02')
  const before = await p.evaluate(() => window.cloudResources!())
  assert.equal(before.atlasBytes, 442368)
  await p.evaluate(async () => {
    const s = window.cloudStudy
    s.view.azimuth += 21
    s.settings.divide = 60
    await s.settle()
  })
  assert.equal((await p.evaluate(() => window.cloudResources!())).rebuilds, before.rebuilds)
  for (const diagnostic of ['direct', 'indirect', 'shadow'] as const) {
    const withoutAir = async (air: LightingView['air']) => {
      await p.evaluate(
        async ({ air, diagnostic }) => {
          const s = window.cloudStudy
          s.settings.diagnostic = diagnostic
          s.settings.lightingLeft = { light: 'hybrid', air }
          await s.settle()
        },
        { air, diagnostic },
      )
      return sha256(await p.screenshot())
    }
    assert.equal(
      await withoutAir('existing'),
      await withoutAir('transport'),
      diagnostic + ' depends on foreground air',
    )
  }
  await p.evaluate(() => (window.cloudStudy.settings.diagnostic = 'final'))
  await select(p, 'CL29')
  assert.equal(sha256(await p.screenshot()), night, 'Moonless sky depended on previous light')
  await select(p, 'CL28')
  const dusk = sha256(await p.screenshot())
  await p.evaluate(async () => {
    const s = window.cloudStudy
    for (const key of ['sunlight', 'moonlight'] as const) {
      const original = s[key]
      s.setSource(key, !original)
      await s.settle()
      s.setSource(key, original)
      await s.settle()
    }
    s.seek(9000)
    await s.settle()
    s.seek(s.scene.peakMs)
    await s.settle()
  })
  assert.equal(sha256(await p.screenshot()), dusk, 'Dusk changed on return')
  await p.keyboard.press('h')
  return { sizes, pairs, probes, before, night, dusk }
}
async function interact(p: Page) {
  const b = (name: string) => button(p, name)
  const field = (name: string) => p.getByLabel(name, { exact: true })
  await b('Split view').click()
  await field('Comparison mode').selectOption('illumination')
  await field('Left rendering').selectOption('spatial')
  await b('Swap sides').click()
  await expect(field('Right rendering')).toHaveValue('spatial')
  await p.getByRole('slider', { name: 'Comparison divider' }).press('ArrowRight')
  await b('Adjust clouds').click()
  await field('Shared atmosphere').selectOption('distance')
  const hashes = new Set()
  for (const option of [
    'direct',
    'indirect',
    'shadow',
    'distance',
    'air',
    'transmission',
    'final',
  ]) {
    await field('Diagnostic view').selectOption(option)
    await settle(p)
    hashes.add(sha256(await p.screenshot({ clip: { x: 12, y: 110, width: 650, height: 450 } })))
  }
  assert.equal(hashes.size, 7, 'Expected distinct diagnostic displays')
  await b('Close panel').click()
  await field('Comparison mode').selectOption('atmosphere')
  await b('Adjust clouds').click()
  await field('Shared illumination').selectOption('hybrid')
  await b('Close panel').click()
  await field('Comparison mode').selectOption('combined')
  await field('Left rendering').selectOption('existing:existing')
  await field('Right rendering').selectOption('hybrid:transport')
  const readings = []
  for (const [id, shift] of [
    ['CL06', -3.25],
    ['CL22', -78.16],
  ] as const) {
    await select(p, id)
    await b('Adjust clouds').click()
    await b('Readings').click()
    await b('Measure meteor').click()
    await expect(b('Cloudy peak')).toBeEnabled()
    const targets = []
    for (const label of ['Emission peak', 'Clear peak', 'Cloudy peak']) {
      const t = Number(await b(label).getAttribute('data-utc'))
      await b(label).click()
      await settle(p)
      assert.deepEqual(
        await p.evaluate(() => [window.cloudStudy.utcMs, window.cloudStudy.playing]),
        [t, false],
      )
      targets.push(t)
    }
    const time = () => p.evaluate(() => window.cloudStudy.utcMs)
    const at = await time()
    assert.equal(Number((at - targets[1]!).toFixed(2)), shift)
    readings.push({ id, targets, shift })
    await screenshot(p, id + '-peak')
    for (const step of [10, 1, 100]) {
      await field('Step interval').selectOption(String(step))
      await b('Step forward').tap()
      assert.equal(await time(), at + step)
      await p.keyboard.press('[')
      assert.equal(await time(), at)
    }
    await b('Light').click()
    await field('Indirect fill').press('Home')
    await b('Readings').click()
    await expect(b('Cloudy peak')).toHaveAttribute('data-utc', String(at))
    if (id === 'CL06') {
      await p.evaluate(() => {
        const post = Worker.prototype.postMessage
        Worker.prototype.postMessage = new Proxy(post, {
          apply(fn, worker, args) {
            if (args[0]?.fields) {
              const bad = structuredClone(args[0])
              bad.fields[0].revision = 0
              Worker.prototype.postMessage = post
              return Reflect.apply(fn, worker, [bad])
            }
            return Reflect.apply(fn, worker, args)
          },
        })
      })
      await b('Measure meteor').click()
      await b('Retry').click()
      await expect(b('Cloudy peak')).toBeEnabled()
    }
    await b('Shape').click()
    await field('Isolate layers').selectOption('high')
    await b('Readings').click()
    await expect(b('Cloudy peak')).toHaveCount(0)
    await b('Close panel').click()
    await p.evaluate(() => {
      const s = window.cloudStudy.settings
      s.isolation = 'both'
      s.tuning = { ...s.tuning, fill: 1 }
    })
  }
  console.log('Diagnostics, meteor peaks, stepping and retry passed')
  for (const [width, height] of [
    [390, 844],
    [568, 320],
    [320, 568],
  ] as const) {
    await p.setViewportSize({ width, height })
    await settle(p)
    await b('Swap sides').tap()
    await screenshot(p, 'view-' + width)
    await b('Adjust clouds').tap()
    await b('Readings').tap()
    await b('Measure meteor').tap()
    await b('Cloudy peak').tap()
    await screenshot(p, 'readings-' + width)
    assert(await p.locator('aside').evaluate((el) => el.scrollWidth <= el.clientWidth + 1))
    await b('Close panel').tap()
  }
  return readings
}
try {
  const page = await open()
  await screenshot(page, 'default')
  const checks = await skyChecks(page)
  const readings = await interact(page)
  await page.close()
  const other = await open(1.25, true)
  await expect(other.getByText(/reduced precision/).first()).toBeVisible()
  await other.keyboard.press('h')
  const fallback = await compare(other, 'CL03', control, advanced[0]!)
  const storage = await other.evaluate(() => window.cloudResources!())
  assert.equal(storage.atlas, 'RGBA8')
  await other.close()
  assert.deepEqual(errors, [])
  await writeFile(
    join(out, 'checks.json'),
    JSON.stringify({ checks, readings, fallback, storage, warnings: [...warnings] }, null, 2),
  )
  console.log('Touch layouts and 1.25× reduced precision comparison passed', [...warnings])
} finally {
  await browser.close()
}
