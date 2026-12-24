// Run against the dedicated server. Never boot the production application.
import { stress } from './stress.ts'
import { verifyClouds } from './reviewClouds.ts'
import assert from 'node:assert/strict'
import { mkdir, mkdtemp, rm, writeFile, readFile } from 'node:fs/promises'
import { join, resolve, dirname } from 'node:path'
import { tmpdir } from 'node:os'
import { parseArgs } from 'node:util'
import { chromium, webkit, firefox, expect, type Page } from '@playwright/test'
import { installProbe } from '../../release/performance/probe.ts'
import { gpuSample } from '../../release/performance/gpu.ts'
import { timing } from '../aurora/metrics.ts'
import { sha256 } from '../../release/artifact.ts'
import { methods, type Method } from './weather.ts'

const { values } = parseArgs({
  options: {
    url: { type: 'string', default: 'http://127.0.0.1:5196/' },
    out: { type: 'string' },
    mode: { type: 'string', default: 'check' },
    engine: { type: 'string' },
    dpr: { type: 'string', default: '1' },
    air: { type: 'boolean' },
    phase: { type: 'string' },
    byte: { type: 'boolean' },
  },
})
const { mode, engine } = values
const url = new URL(values.url),
  dpr = Number(values.dpr)
const airMode = values.air || url.searchParams.has('air')
if (airMode) url.searchParams.set('air', '')
const modern = (values.phase ?? url.searchParams.get('phase')) === 'c'
assert(!values.phase || modern, 'Use --phase c')
if (modern) {
  assert(!airMode)
  url.searchParams.set('phase', 'c')
}
const engines = { chromium, webkit, firefox }
type Engine = keyof typeof engines
assert(
  url.protocol === 'http:' &&
    ['localhost', '127.0.0.1'].includes(url.hostname) &&
    !url.password &&
    !url.username,
)
assert(!engine || (mode === 'check' && Object.hasOwn(engines, engine)))
assert(
  values.out &&
    (['check', 'capture', 'timing'].includes(mode) || (mode === 'stress' && modern)) &&
    [1, 2].includes(dpr),
  'Pass --out <new folder> --mode check|capture|timing',
)
const out = resolve(values.out)
const ids = Object.keys(methods).filter((v) => !airMode || v !== 'C') as Method[]
const button = (p: Page, name: string) => p.getByRole('button', { name, exact: true })
const settle = (p: Page) => p.evaluate(() => window.cloudStudy.settle())
async function select(p: Page, id: string) {
  await p.getByLabel('Scene', { exact: true }).selectOption(id)
  await p.waitForFunction((id) => window.cloudStudy.scene.id === id && window.cloudStudy.ready, id)
  await settle(p)
}
async function frame(p: Page, method: Method, offset?: number) {
  await p.evaluate(
    async ({ method, offset }) => {
      const study = window.cloudStudy
      if (study.playing) study.toggle()
      const s = study.settings
      if (s.other === method) s.other = s.method
      s.method = method
      s.split = false
      study.seek(offset ?? study.scene.peakMs)
      await study.settle()
    },
    { method, offset },
  )
}
async function shot(p: Page, name: string) {
  return sha256(await p.screenshot({ path: join(out, name + '.png') }))
}

async function timingRun(p: Page) {
  const device = await p.evaluate(() => window.emberProbe.device())
  console.log(device)
  const rows = []
  const cases =
    airMode || modern
      ? ['CL01', 'CL03', 'CL04', 'CL06', 'CL08', 'CL11']
      : ['CL01', 'CL03', 'CL08', 'CL11']
  for (const scene of cases) {
    await select(p, scene)
    await p.keyboard.press('h')
    const peak = await p.evaluate(() => window.cloudStudy.scene.peakMs)
    for (const method of modern ? (['off', 'B'] as const) : ids) {
      const start = async () => {
        await frame(p, method, peak - 1350)
        await p.evaluate(() => window.cloudStudy.toggle())
        await p.waitForTimeout(290)
      }
      await start()
      const sample = await p.evaluate(async () => {
        const s = window.cloudStudy
        const at = s.elapsedMs
        window.emberProbe.sample()
        await new Promise((resolve) => setTimeout(resolve, 1550))
        const raw = window.emberProbe.sample()
        const elapsed = s.elapsedMs - at
        s.toggle()
        return { raw, at, elapsed }
      })
      assert(sample.at < peak && sample.at + sample.elapsed > peak, 'Missed key moment')
      await settle(p)
      const idle = await p.evaluate(async () => {
        window.emberProbe.sample()
        await new Promise((resolve) => setTimeout(resolve, 220))
        return window.emberProbe.sample().calls
      })
      assert.equal(idle, 0, 'Unexpected draws while paused')
      await start()
      const gpu = await gpuSample(p)
      await p.evaluate(() => window.cloudStudy.toggle())
      const metrics = timing(sample.raw, gpu, sample.elapsed)
      // Source tables usually change only once per second at 1×. A p95
      // alone can hide the cost of those occasional updates.
      const slowestGpuMs = gpu.length ? Math.max(...gpu) : null
      const clouds = modern ? await p.evaluate(() => window.cloudResources!()) : undefined
      rows.push({ scene, method, idle, ...metrics, slowestGpuMs, clouds })
      console.log(
        scene,
        method,
        metrics.frames.perSecond.toFixed(1),
        'draws/s',
        metrics.gpuMs,
        metrics.gpuP95Ms,
        'median/p95 GPU ms',
      )
    }
    await p.keyboard.press('h')
  }
  return { device, rows }
}

async function capture(p: Page) {
  const shots = []
  for (const scene of await p
    .locator('select[aria-label="Scene"] option')
    .evaluateAll((options) => options.map((o) => (o as HTMLOptionElement).value))) {
    await select(p, scene)
    await p.keyboard.press('h')
    const hashes = new Set<string>()
    for (const method of ids) {
      await frame(p, method)
      const suffix = modern
        ? { A: 'transmission', B: 'clouds', C: 'reference', off: 'clear' }[method]
        : method
      const hash = await shot(p, scene + '-' + suffix)
      const state = await p.evaluate(() => {
        const { scene, settings, view, utcMs } = window.cloudStudy
        return {
          id: scene.id,
          scene: scene.name,
          settings: { ...settings },
          view: { ...view },
          utcMs,
        }
      })
      hashes.add(hash)
      shots.push({ ...state, hash })
    }
    console.log(scene, hashes.size, 'distinct frames')
    const expected = scene === 'CL12' ? 2 : scene === 'CL05' ? 3 : 4
    if (modern) {
      if (scene === 'CL12') assert.equal(hashes.size, 2, 'Clear sky comparison')
      else assert(hashes.size >= 3, scene + ' needs distinct Clear, Clouds and Transmission')
    } else if (!airMode)
      assert.equal(hashes.size, expected, 'Unexpected independent techniques for ' + scene)
    else if (['CL01', 'CL02', 'CL03', 'CL04', 'CL05', 'CL12'].includes(scene))
      assert.equal(hashes.size, 3, scene + ' lost an atmosphere')
    await p.keyboard.press('h')
  }
  return shots
}

async function run(engine: Engine) {
  const home =
    engine === 'firefox' && process.platform === 'darwin'
      ? await mkdtemp(join(tmpdir(), 'emberwane-clouds-firefox-'))
      : null
  try {
    if (home)
      for (const dir of ['Library/Application Support', 'Downloads', 'Documents'])
        await mkdir(join(home, dir), { recursive: true })
    const browser = await engines[engine].launch({
      args:
        engine === 'chromium'
          ? [
              '--enable-gpu',
              ...(process.platform === 'darwin'
                ? ['--use-gl=angle', '--use-angle=metal']
                : ['--enable-unsafe-swiftshader']),
            ]
          : [],
      ...(home ? { env: { ...process.env, CFFIXED_USER_HOME: home } } : {}),
    })
    try {
      const p = await browser.newPage({
        viewport: { width: 1280, height: 800 },
        deviceScaleFactor: dpr,
        hasTouch: mode === 'check',
        reducedMotion: 'reduce',
      })
      const errors: string[] = [],
        warnings = new Set<string>()
      p.on('pageerror', (error) => errors.push(error.message))
      p.on('response', (r) => {
        if (r.status() >= 400) errors.push(r.status() + ' ' + r.url())
      })
      p.on('console', (msg) => {
        if (msg.type() === 'error') errors.push(msg.text())
        if (msg.type() === 'warning') warnings.add(msg.text())
      })
      if (mode === 'timing' || mode === 'stress') await p.addInitScript(installProbe)
      if (values.byte)
        await p.addInitScript(() => {
          const api = WebGL2RenderingContext.prototype
          api.getExtension = new Proxy(api.getExtension, {
            apply(method, gl, args: [string]) {
              return /^EXT_color_buffer_(half_)?float$/i.test(args[0])
                ? null
                : Reflect.apply(method, gl, args)
            },
          })
        })
      try {
        await p.goto(url.href)
        console.log(engine, browser.version(), mode)
        await expect(p).toHaveURL(url.href)
        await expect(p).toHaveTitle('Emberwane · Cloud study')
        await expect(p.locator('canvas')).toBeVisible()
        await p.waitForFunction(() => window.cloudStudy?.ready || window.cloudStudy?.error)
        await settle(p)
        const results =
          mode === 'capture'
            ? await capture(p)
            : mode === 'stress'
              ? await stress(p)
              : mode === 'timing'
                ? await timingRun(p)
                : modern
                  ? await verifyClouds(p, engine, !!values.byte, shot, select, frame)
                  : airMode
                    ? await checkAir(p, engine)
                    : await check(p, engine)
        await expect(p.locator('vite-error-overlay')).toHaveCount(0)
        assert.equal(await p.evaluate(() => window.cloudStudy.error), '')
        assert.deepEqual(errors, [])
        await writeFile(
          join(out, engine + '.json'),
          JSON.stringify(
            { engine, version: browser.version(), mode, dpr, results, warnings: [...warnings] },
            null,
            2,
          ),
        )
      } catch (error) {
        console.error(errors, [...warnings])
        await shot(p, engine + '-failure').catch(() => {})
        throw error
      }
    } finally {
      await browser.close()
    }
  } finally {
    if (home) await rm(home, { recursive: true, force: true, maxRetries: 3 })
  }
}
await mkdir(dirname(out), { recursive: true })
await mkdir(out)
for (const name of Object.keys(engines) as Engine[]) {
  if (mode === 'check' ? engine && name !== engine : name !== 'chromium') continue
  await run(name)
}
console.log('Complete', mode)
async function check(p: Page, engine: Engine) {
  const state = () =>
    p.evaluate(() => {
      const { scene, view, settings, playing, replaying, elapsedMs, rate } = window.cloudStudy
      return {
        scene: scene.id,
        view: { ...view },
        settings: { ...settings },
        playing,
        replaying,
        elapsedMs,
        rate,
      }
    })
  const hud = await shot(p, engine + '-desktop')
  const first = await state()
  assert.equal(first.scene, 'CL01')
  assert(!first.playing, 'Reduced motion opening played')
  await button(p, 'Pause at key moment').click()
  await settle(p)
  const reference = await state()
  assert.equal(reference.elapsedMs, 8000)
  for (const name of ['A · Layers', 'C · Volume', 'Off · Original', 'B · Hybrid']) {
    await button(p, name).click()
    await settle(p)
    const current = await state()
    assert.deepEqual(current.view, reference.view)
    assert.equal(current.elapsedMs, reference.elapsedMs)
    assert.equal(current.settings.seed, reference.settings.seed)
  }
  const sky = p.locator('canvas')
  await button(p, 'Hide controls').click()
  const hash = async () => sha256(await p.screenshot())
  const left = async () =>
    sha256(await p.screenshot({ clip: { x: 5, y: 30, width: 605, height: 640 } }))
  const right = async () =>
    sha256(await p.screenshot({ clip: { x: 670, y: 30, width: 605, height: 640 } }))
  const stills: Record<string, string> = {}
  for (const method of ids) {
    await frame(p, method)
    const original = await hash()
    stills[method] = original
    await frame(p, method, 68000)
    assert.notEqual(await hash(), original, 'Static sky after 60 s')
    await frame(p, method)
    assert.equal(await hash(), original, 'Unstable rewind ' + method)
  }
  assert.equal(new Set(Object.values(stills)).size, 4)
  // Move a seeded field independently of the camera and exercise the
  // sharpening cap. Restoring the original must not leave stale targets.
  for (const [seed, quality] of [
    [71, 'standard'],
    [reference.settings.seed, 'light'],
    [reference.settings.seed, 'fine'],
    [reference.settings.seed, 'standard'],
  ] as const) {
    await p.evaluate(
      async ({ seed, quality }) => {
        Object.assign(window.cloudStudy.settings, { seed, quality })
        await window.cloudStudy.settle()
      },
      { seed, quality },
    )
    const observed = await hash()
    if (seed !== reference.settings.seed || quality !== 'standard')
      assert.notEqual(observed, stills.C)
    else assert.equal(observed, stills.C)
  }
  await frame(p, 'C')
  const rightC = await right()
  await frame(p, 'B')
  const leftB = await left()
  await sky.press('h')
  await button(p, 'Split view').click()
  await p.getByLabel('Right method').selectOption('C')
  await settle(p)
  const split = await shot(p, engine + '-split')
  await sky.press('h')
  assert.equal(await left(), leftB, 'Left side changed')
  assert.equal(await right(), rightC, 'Right side changed')
  await sky.press('h')
  const bar = p.getByRole('slider', { name: 'Comparison divider' })
  await bar.press('ArrowRight')
  await expect(bar).toHaveAttribute('aria-valuenow', '51')
  const box = (await bar.boundingBox())!
  await p.mouse.move(box.x + box.width * 0.5, box.y + box.height * 0.5)
  await p.mouse.down()
  await p.mouse.move(930, 400, { steps: 5 })
  await p.mouse.up()
  assert((await state()).settings.divide > 70)
  await button(p, 'Swap sides').click()
  assert.equal((await state()).settings.method, 'C')
  await button(p, 'Close comparison').click()
  await frame(p, 'B', 1300.25)
  await p.getByRole('combobox', { name: 'Playback speed' }).selectOption('60')
  await button(p, 'Replay last 15 seconds').click()
  await p.waitForFunction(() => window.cloudStudy.replaying)
  await sky.press('a')
  await p.waitForFunction(() => !window.cloudStudy.replaying)
  const replay = await state()
  assert(
    !replay.playing &&
      replay.rate === 60 &&
      replay.settings.method === 'A' &&
      replay.elapsedMs === 1300.25,
  )
  await p.getByRole('combobox', { name: 'Playback speed' }).selectOption('1')
  await button(p, 'Play').click()
  await p.waitForFunction(() => window.cloudStudy.elapsedMs > 1550)
  await button(p, 'B · Hybrid').click()
  assert((await state()).playing)
  await button(p, 'Replay last 15 seconds').click()
  await p.waitForFunction(() => window.cloudStudy.replaying)
  await p.waitForFunction(() => !window.cloudStudy.replaying && window.cloudStudy.playing)
  await button(p, 'Pause').click()

  // A clearing must affect the rendered pixels and stay anchored on pan.
  await select(p, 'CL12')
  await button(p, 'Hide controls').click()
  await frame(p, 'A')
  const clear = await hash()
  await frame(p, 'C')
  assert.equal(await hash(), clear, 'Air changed between prototypes')
  await p.evaluate(async () => {
    window.cloudStudy.settings.aerosol = 2
    await window.cloudStudy.settle()
  })
  assert.notEqual(await hash(), clear, 'Haze failed to alter sunset')
  await sky.press('h')
  await select(p, 'CL11')
  await frame(p, 'B')
  await sky.press('h')
  const overcast = await hash()
  await sky.press('h')
  await button(p, 'Adjust clouds').click()
  const seed = p.getByLabel('Seed', { exact: true })
  await seed.fill('-1')
  await seed.press('Enter')
  await expect(seed).toHaveAttribute('aria-invalid', 'true')
  assert.equal((await state()).settings.seed, 148)
  await seed.press('Escape')
  await expect(seed).toHaveValue('148')
  await button(p, 'Place clearing · low').click()
  await sky.press('Enter')
  await button(p, 'Close panel').click()
  await sky.press('h')
  await settle(p)
  const cleared = await hash()
  const originalGap = (await state()).settings.gap
  assert.notEqual(cleared, overcast)
  await sky.press('ArrowLeft')
  await sky.press('0')
  await settle(p)
  assert.equal(await hash(), cleared, 'Camera dragged the weather')
  await sky.press('h')
  await button(p, 'Adjust clouds').click()
  await button(p, 'Move clearing · low').click()
  await p.mouse.click(235, 237)
  await settle(p)
  const moved = (await state()).settings.gap
  assert(moved && moved.deck === 'low')
  assert.notDeepEqual(moved, originalGap)
  await button(p, 'Remove clearing').click()
  await button(p, 'Close panel').click()
  await sky.press('h')
  await settle(p)
  assert.equal(await hash(), overcast, 'Removing a clearing changed the cloud field')
  await sky.press('h')
  for (const id of ['CL06', 'CL07', 'CL08']) {
    await select(p, id)
    await frame(p, 'B')
    await sky.press('h')
    const still = await shot(p, engine + '-' + id)
    await frame(p, 'B', 0)
    await frame(p, 'B')
    assert.equal(await hash(), still, 'Changed event ' + id)
    await sky.press('h')
  }
  await p.setViewportSize({ width: 390, height: 844 })
  await select(p, 'CL03')
  await button(p, 'Adjust clouds').tap()
  await button(p, 'High · 63%').tap()
  await p.getByLabel('Coverage', { exact: true }).press('Home')
  assert.equal((await state()).settings.high.amount, 0)
  await p.getByLabel('Cloud preset').selectOption('veil')
  await button(p, 'Place clearing · high').tap()
  await p.touchscreen.tap(182, 280)
  await expect(button(p, 'Remove clearing')).toBeVisible()
  await p.getByLabel('Clearing radius').press('Home')
  assert.equal((await state()).settings.gap?.radius, 0.1)
  const mobile = await shot(p, engine + '-mobile')
  await button(p, 'Close panel').tap()
  await button(p, 'Split view').tap()
  await shot(p, engine + '-phone-split')
  for (const [width, height] of [
    [568, 320],
    [844, 390],
    [320, 568],
    [768, 1024],
    [1024, 720],
  ] as const) {
    await p.setViewportSize({ width, height })
    await settle(p)
    const clipped = await p.evaluate(() =>
      Array.from(
        document.querySelectorAll<HTMLElement>(
          '.study-controls button,.side,.scene-choice,.study-playback time',
        ),
      )
        .filter((el) => {
          const rect = el.getBoundingClientRect()
          return (
            rect.width > 0 &&
            (rect.left < -0.1 ||
              rect.right > innerWidth + 0.1 ||
              rect.y < 0 ||
              rect.bottom > innerHeight + 0.1)
          )
        })
        .map((el) => el.getAttribute('aria-label') ?? el.textContent),
    )
    assert.deepEqual(clipped, [], width + 'px')
    if (width === 568) await shot(p, engine + '-landscape')
  }
  assert.equal((await state()).settings.gap?.deck, 'high')
  await button(p, 'Close comparison').click()
  await button(p, 'Hide controls').tap()
  await p.touchscreen.tap(245, 135)
  await expect(button(p, 'Help')).toBeVisible()
  await button(p, 'Help').tap()
  await expect(p.getByText('Layers, Hybrid or Volume')).toBeVisible()
  await p.keyboard.press('Escape')
  await expect(button(p, 'Help')).toBeFocused()
  return { hud, stills, split, cleared, mobile }
}

// Read normalized linear radiance before exposure. The independent offline
// tracer estimates the same three test bands without any LUTs.
async function checkAir(p: Page, engine: Engine) {
  const rows = (await readFile('tools/optics/reference.csv', 'utf8'))
    .trim()
    .split('\n')
    .slice(1)
    .map((line) => {
      const [s, a, z, band, value, error] = line.split(',')
      return {
        sun: Number(s),
        altitude: Number(a),
        azimuth: Number(z),
        band,
        value: Number(value),
        error: Number(error),
      }
    })
  const points = rows.filter((_, i) => i % 3 === 0)
  assert.equal(rows.length, 24)
  const reference = await p.evaluate((points) => window.sampleAtmosphere!(points), points)
  const comparisons = rows.map(({ sun, altitude, azimuth, band, value, error }, i) => {
    const actual = reference.values[Math.floor(i / 3)]![i % 3]!
    // This qualifies display radiance for the nominal atmosphere only.
    // Deep twilight has high path variance. Allow three standard errors.
    const relative = Math.abs(actual - value) / value
    const bound = (sun < 0 ? 0.35 : 0.2) + (3 * error) / value
    assert(
      relative <= bound,
      JSON.stringify({ sun, altitude, azimuth, band, actual, value, relative, bound }),
    )
    return { sun, altitude, azimuth, band, actual, value, error, relative, bound }
  })
  assert.deepEqual(reference.stats, { columns: 1, indirect: 1, solar: 6, lunar: 0 })
  if (values.byte) assert.equal(reference.float, false)
  const shotName = (name: string) => engine + '-' + name
  const canvas = p.locator('canvas')
  await button(p, 'Pause at key moment').click()
  await settle(p)
  const originalOpening = await shot(p, shotName('opening'))
  await button(p, 'Help').click()
  await expect(p.getByText('Phase A or Phase B')).toBeVisible()
  await expect(p.getByText('Layers, Hybrid or Volume')).toHaveCount(0)
  await p.keyboard.press('Escape')
  // Observe actual table passes without adding counters or GPU readbacks to
  // the application. A changed UTC is a positive control for the same probe.
  const updates = await p.evaluate(async () => {
    const sky = window.cloudStudy
    const gl = document.querySelector('canvas')!.getContext('webgl2')!
    const viewport = gl.viewport
    let count = 0
    gl.viewport = (x, y, w, h) => {
      if ((w === 256 && h === 128) || (w === 32 && h === 32)) count++
      viewport.call(gl, x, y, w, h)
    }
    try {
      const previous = { ...sky.view }
      const at = sky.elapsedMs
      for (const azimuth of [359.9, 0.1, 180]) {
        Object.assign(sky.view, { azimuth, fov: 30 })
        await sky.settle()
      }
      Object.assign(sky.view, previous)
      await sky.settle()
      const turns = count
      sky.seek(at + 60000)
      await sky.settle()
      const clock = count - turns
      sky.seek(at)
      await sky.settle()
      return { turns, clock }
    } finally {
      gl.viewport = viewport
    }
  })
  assert.equal(updates.turns, 0, 'Rebuilt scattering tables on a paused turn or zoom')
  assert(updates.clock > 0, 'Expected an updated light table after advancing a minute')
  await button(p, 'Hide controls').click()
  const hash = async () => sha256(await p.screenshot())
  const result = new Map<Method, string>()
  for (const method of ids) {
    await frame(p, method)
    result.set(method, await hash())
    await frame(p, method, 720000)
    assert.notEqual(await hash(), result.get(method))
    await frame(p, method)
    assert.equal(await hash(), result.get(method), 'Clear-air replay ' + method)
  }
  assert.equal(new Set(result.values()).size, 3)
  const left = async () =>
    sha256(await p.screenshot({ clip: { x: 10, y: 100, width: 580, height: 600 } }))
  const right = async () =>
    sha256(await p.screenshot({ clip: { x: 680, y: 100, width: 580, height: 600 } }))
  const expectedLeft = await left()
  await frame(p, 'A')
  const expectedRight = await right()
  await frame(p, 'B')
  await canvas.press('h')
  await button(p, 'Split view').click()
  await p.getByLabel('Right method').selectOption('A')
  await settle(p)
  await shot(p, shotName('split'))
  await canvas.press('h')
  assert.equal(await left(), expectedLeft)
  assert.equal(await right(), expectedRight)
  await canvas.press('h')
  await button(p, 'Close comparison').click()
  await button(p, 'Adjust atmosphere').click()
  await shot(p, shotName('editor'))
  for (const key of [
    'Molecular scattering',
    'Aerosol amount',
    'Forward scattering',
    'Aerosol height',
    'Aerosol absorption',
    'Ozone absorption',
    'Ground reflectance',
  ]) {
    await p.getByRole('slider', { name: key, exact: true }).press('End')
    await button(p, 'Hide controls').click()
    await settle(p)
    assert.notEqual(await hash(), result.get('B'), 'No response for ' + key)
    await canvas.press('h')
    await button(p, 'Adjust atmosphere').click()
    await button(p, 'Restore reference air').click()
    await button(p, 'Hide controls').click()
    await settle(p)
    assert.equal(await hash(), result.get('B'), 'Imperfect reset for ' + key)
    await canvas.press('h')
    await button(p, 'Adjust atmosphere').click()
  }
  await button(p, 'Close panel').click()
  await select(p, 'CL06')
  await frame(p, 'B')
  await p.setViewportSize({ width: 390, height: 844 })
  await button(p, 'Adjust atmosphere').tap()
  await shot(p, shotName('phone'))
  await button(p, 'Clouds').tap()
  await expect(p.getByLabel('Cloud preset')).toBeVisible()
  await button(p, 'Clear sky').tap()
  await expect(p.getByLabel('Molecular scattering')).toBeVisible()
  await p.setViewportSize({ width: 568, height: 320 })
  await button(p, 'Close panel').tap()
  await button(p, 'Split view').tap()
  await shot(p, shotName('landscape'))
  return { floating: reference.float, comparisons, originalOpening, updates }
}
