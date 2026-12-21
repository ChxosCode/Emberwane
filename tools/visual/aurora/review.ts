// Run from the project root against the dedicated local study server.
// Each pass writes to a fresh folder so a failed run cannot look complete.
import assert from 'node:assert/strict'
import { mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { dirname, join, resolve } from 'node:path'
import { parseArgs } from 'node:util'
import { chromium, firefox, webkit, expect, type Browser, type Page } from '@playwright/test'
import { sha256 } from '../../release/artifact.ts'
import { gpuSample } from '../../release/performance/gpu.ts'
import { installProbe } from '../../release/performance/probe.ts'
import { compareTimings, methods as legacyMethods, productionMethods, timing } from './metrics.ts'
import type { Method, SceneId } from './settings.ts'
import type { LandscapeId } from '../../../src/landscapes/registry.ts'

const { values } = parseArgs({
  options: {
    mode: { type: 'string', default: 'check' },
    url: { type: 'string' },
    out: { type: 'string' },
    stills: { type: 'boolean' },
    engine: { type: 'string' },
    legacy: { type: 'boolean' },
  },
})
const engines = { chromium, firefox, webkit }
type Engine = keyof typeof engines
const { mode, engine } = values
if (!values.url || !values.out || !['check', 'capture', 'performance'].includes(mode))
  throw Error(
    'Pass --url http://127.0.0.1:<port>/ --out <new folder> --mode check|capture|performance [--legacy]',
  )
if (engine && (mode !== 'check' || !Object.hasOwn(engines, engine)))
  throw Error('Use --engine chromium|firefox|webkit with --mode check')
if (values.stills && mode !== 'capture') throw Error('Use --stills with --mode capture')
const url = new URL(values.url)
const legacy = !!values.legacy || url.searchParams.has('legacy')
if (legacy) url.searchParams.set('legacy', '1')
const methods = legacy ? legacyMethods : productionMethods
const [, referenceMethod, candidate] = methods
const activeMethods = [referenceMethod, candidate]
const opening = legacy ? 'AU02' : 'AF02'
assert(
  url.protocol === 'http:' &&
    ['127.0.0.1', 'localhost', '[::1]'].includes(url.hostname) &&
    !url.username &&
    !url.password,
  'Use the loopback study server',
)
const out = resolve(values.out)
const desktop = { width: 1280, height: 800 }
const portrait = { width: 390, height: 844 }
const landscape = { width: 844, height: 390 }
const referenceScenes: SceneId[] = [
  'AU01',
  'AU02',
  'AU03',
  'AU04',
  'AU05',
  'AU06',
  'AU07',
  'AU08',
  'AU09',
  'AU10',
]
const fieldScenes: SceneId[] = [
  'AF01',
  'AF02',
  'AF03',
  'AF04',
  'AF05',
  'AF06',
  'AF07',
  'AF08',
  'AF09',
  'AF10',
  'AF11',
  'AF12',
]
const button = (p: Page, name: string) => p.getByRole('button', { name, exact: true })
const json = (name: string, data: unknown) =>
  writeFile(join(out, name), JSON.stringify(data, null, 2) + '\n')
const state = (p: Page) =>
  p.evaluate(() => {
    const { scene, utcMs, elapsedMs, view, landscape, settings, playing, replaying, rate } =
      window.study
    return {
      scene: scene.id,
      utcMs,
      elapsedMs,
      view: { ...view },
      landscape,
      settings: { ...settings },
      playing,
      replaying,
      rate,
    }
  })
async function shot(p: Page, file: string) {
  const png = await p.screenshot({ path: join(out, file), scale: 'css' })
  return { file, sha256: sha256(png) }
}

async function open<T>(
  browser: Browser,
  label: string,
  run: (p: Page) => Promise<T>,
  options: { dpr?: number; overlay?: boolean; forceByte?: boolean } = {},
) {
  const page = await browser.newPage({
    viewport: desktop,
    deviceScaleFactor: options.dpr ?? 1,
    reducedMotion: 'no-preference',
    hasTouch: mode === 'check' && browser.browserType().name() === 'chromium',
  })
  const errors: string[] = []
  const warnings = new Set<string>()
  page.on('pageerror', (e) => errors.push(e.message))
  page.on('console', (msg) => {
    if (msg.type() === 'error') errors.push(msg.text())
    if (msg.type() === 'warning') warnings.add(msg.text())
  })
  page.on('response', (r) => {
    if (r.status() >= 400) errors.push(r.status() + ' ' + r.url())
  })
  const target = options.overlay ? new URL('/overlay.html' + url.search, url) : url
  try {
    if (mode === 'performance') await page.addInitScript(installProbe)
    if (options.forceByte)
      await page.addInitScript(() => {
        const api = WebGL2RenderingContext.prototype
        api.getExtension = new Proxy(api.getExtension, {
          apply(extension, context, args: [string]) {
            if (/^EXT_color_buffer_(half_)?float$/i.test(args[0])) return null
            return Reflect.apply(extension, context, args)
          },
        })
      })
    await page.goto(target.href)
    await expect(page).toHaveURL(target.href)
    await expect(page).toHaveTitle(/Emberwane/)
    await expect(page.locator('vite-error-overlay')).toHaveCount(0)
    await expect(page.locator('canvas[aria-label="Night sky"]')).toBeVisible({ timeout: 20000 })
    if (!options.overlay) {
      await page.waitForFunction(() => window.study?.ready || window.study?.error)
      await page.evaluate(() => window.study.settle())
    }
    const result = await run(page)
    if (!options.overlay) assert.equal(await page.evaluate(() => !!window.study.error), false)
    await expect(page.locator('vite-error-overlay')).toHaveCount(0)
    assert.deepEqual(errors, [])
    return { result, warnings: [...warnings] }
  } catch (error) {
    await shot(page, label + '-failure.png').catch(() => {})
    console.error(label, errors, [...warnings])
    throw error
  } finally {
    await page.close()
  }
}

async function select(page: Page, id: SceneId, terrain?: LandscapeId) {
  return page.evaluate(
    async ({ id, terrain }) => {
      const app = window.study
      if (app.playing) app.toggle()
      await app.select(id)
      if (terrain && app.landscape !== terrain) await app.setLandscape(terrain)
      await app.settle()
      if (app.scene.id !== id || (terrain && app.landscape !== terrain))
        throw Error('Incorrect scene')
      return app.scene.peakMs
    },
    { id, terrain },
  )
}
async function position(p: Page, method: Method, elapsedMs: number) {
  await p.evaluate(
    async ({ method, elapsedMs }) => {
      const app = window.study
      app.settings.method = method
      app.seek(elapsedMs)
      await app.settle()
    },
    { method, elapsedMs },
  )
}

// AF02 is a broad, bright curtain. Compare the *added* light so an identical
// star field cannot hide a missing curtain or a quality-dependent relocation.
async function verifyEvolution(p: Page, peak: number, expected: string) {
  const standard = await p.screenshot()
  const at = await state(p)
  assert.equal(at.settings.quality, 'standard')
  const calls = await p.evaluate(() => window.auroraStats().calls)
  await p.waitForTimeout(200)
  assert.equal(
    await p.evaluate(() => window.auroraStats().calls),
    calls,
    'Settled pause redrew the sky',
  )
  const change = async (quality: 'standard' | 'low', seed: number, brightness: number) =>
    p.evaluate(
      async (edits) => {
        Object.assign(window.study.settings, edits)
        await window.study.settle()
      },
      { quality, seed, brightness },
    )
  const { seed, brightness } = at.settings
  await change('standard', seed, 0)
  const dark = await p.screenshot()
  await position(p, 'off', peak)
  assert.equal(sha256(dark), sha256(await p.screenshot()), 'Zero brightness altered the sky')
  const light = await signal(p, dark, standard)
  assert(light.meanChange > 0.1, 'Missing AF02 emission')
  await position(p, 'F', peak)
  await change('low', seed, brightness)
  const qualityDelta = await signal(p, standard, await p.screenshot())
  assert(qualityDelta.meanAbsolute < 0.35 * light.meanChange, 'Quality change moved the curtain')
  await change('standard', (seed + 1) % 1000000, brightness)
  const seedDelta = await signal(p, standard, await p.screenshot())
  assert(seedDelta.meanAbsolute > qualityDelta.meanAbsolute, 'Seed did not regenerate the curtain')
  await change('standard', seed, brightness)
  assert.equal(
    sha256(await p.screenshot()),
    expected,
    'Changing quality or seed left residual state',
  )

  await p.evaluate(() => {
    window.study.setRate(600)
    window.study.toggle()
  })
  await p.waitForFunction(
    (end) => window.study.elapsedMs >= end && window.study.rate === 600,
    peak + 60000,
  )
  await p.evaluate(() => window.study.toggle())
  await position(p, 'F', peak)
  assert.equal(sha256(await p.screenshot()), expected, 'Paused at 600× did not recover full detail')
  await p.evaluate(() => window.study.setRate(1))
  const elapsed = 24 * 3600000 + peak + 0.375
  await position(p, 'F', elapsed)
  const nextDay = sha256(await p.screenshot())
  assert.equal((await state(p)).elapsedMs, elapsed)
  await position(p, 'F', peak)
  assert.equal(sha256(await p.screenshot()), expected, 'Rewind changed the display')
  await position(p, 'F', elapsed)
  assert.equal(sha256(await p.screenshot()), nextDay, 'Direct seek to the next day was unstable')
  await position(p, 'F', peak)
  return { light, qualityDelta, seedDelta, elapsed, nextDay }
}

async function check(p: Page, engine: Engine) {
  const app = await state(p)
  assert.equal(app.scene, opening)
  assert.equal(app.settings.method, candidate)
  const peak = await select(p, opening)
  await position(p, candidate, peak)
  const paused = await state(p)
  assert.equal(paused.elapsedMs, peak)
  const hud = await shot(p, engine + '-desktop.png')
  for (const method of [referenceMethod, 'off', candidate] as const) {
    await button(p, method === 'off' ? 'Off' : method).click()
    await p.evaluate(() => window.study.settle())
    assert.deepEqual(await state(p), { ...paused, settings: { ...paused.settings, method } })
  }
  await position(p, candidate, 1250.5)
  if (!legacy)
    await p.getByRole('combobox', { name: 'Playback speed', exact: true }).selectOption('60')
  const anchor = await state(p)
  assert.equal(anchor.rate, legacy ? 1 : 60)
  await button(p, 'Replay last 15 seconds').click()
  await p.waitForFunction(
    (end) =>
      window.study.replaying &&
      window.study.playing &&
      window.study.rate === 1 &&
      window.study.elapsedMs < end,
    anchor.elapsedMs,
  )
  await p.locator('canvas[aria-label="Night sky"]').press(referenceMethod.toLowerCase())
  await p.waitForFunction(() => !window.study.replaying)
  assert.deepEqual(await state(p), {
    ...anchor,
    settings: { ...anchor.settings, method: referenceMethod },
  })
  await position(p, referenceMethod, 0)
  if (!legacy) await p.evaluate(() => window.study.setRate(1))
  await expect(button(p, 'Replay last 15 seconds')).toBeDisabled()
  await button(p, 'Play').click()
  await p.waitForFunction(() => window.study.elapsedMs > 300)
  await button(p, candidate).click()
  const live = await state(p)
  assert(live.playing && live.settings.method === candidate)
  await button(p, 'Replay last 15 seconds').click()
  await p.waitForFunction(() => window.study.replaying)
  await p.waitForFunction(() => !window.study.replaying && window.study.playing)
  assert((await state(p)).utcMs >= live.utcMs)
  await button(p, 'Pause').click()
  if (!legacy) {
    await button(p, 'Return to start').click()
    await button(p, 'Forward 10 minutes').click()
    assert.equal((await state(p)).elapsedMs, 600000)
  }
  await button(p, 'Hide controls').click()
  await expect(button(p, 'Play')).toBeHidden()

  const hashes: Record<string, string> = {}
  for (const method of methods) {
    await position(p, method, peak)
    const reference = await shot(p, engine + '-' + method + '.png')
    hashes[method] = reference.sha256
    await position(p, method, peak + 1000)
    if (method !== 'off')
      assert.notEqual(sha256(await p.screenshot()), reference.sha256, 'Frozen sky')
    await position(p, method, peak)
    assert.equal(sha256(await p.screenshot()), reference.sha256, 'Changed paused sky after seek')
  }
  assert.equal(
    new Set(Object.values(hashes)).size,
    methods.length,
    'Unexpectedly identical methods',
  )
  const stability = legacy ? null : await verifyEvolution(p, peak, hashes.F!)
  if (engine === 'chromium') {
    await p.evaluate(async () => {
      const canvas = document.querySelector<HTMLCanvasElement>('canvas[aria-label="Night sky"]')!
      const ext = canvas.getContext('webgl2')!.getExtension('WEBGL_lose_context')!
      await new Promise<void>((resolve, reject) => {
        const timer = setTimeout(() => reject(Error('Graphics restoration timeout')), 15000)
        canvas.addEventListener(
          'webglcontextlost',
          () => setTimeout(() => ext.restoreContext(), 50),
          { once: true },
        )
        canvas.addEventListener(
          'webglcontextrestored',
          () => {
            clearTimeout(timer)
            resolve()
          },
          { once: true },
        )
        ext.loseContext()
      })
    })
    await p.waitForFunction(() => window.study.ready && !window.study.busy)
    await p.evaluate(() => window.study.settle())
    assert.equal(
      sha256(await p.screenshot()),
      hashes[candidate],
      'Changed sky after graphics recovery',
    )
  }
  const seam = []
  if (engine === 'chromium') {
    // Both methods must sample simulation time, not count frames. Compare
    // separate paths back to the same pose on a static camera.
    for (const method of activeMethods) {
      for (const deltas of [[1000 / 30], [1000 / 60], [1000 / 120], [8, 41, 17, 26, 430]]) {
        await p.evaluate(
          async ({ deltas, method, peak }) => {
            const s = window.study
            s.settings.method = method
            let offset = peak - 600
            let index = 0
            while (offset < peak) {
              s.seek(offset)
              await new Promise(requestAnimationFrame)
              offset += deltas[index++ % deltas.length]!
            }
            s.seek(peak)
            await s.settle()
          },
          { deltas, method, peak },
        )
        assert.equal(
          sha256(await p.screenshot()),
          hashes[method],
          'Frame spacing changed the aurora',
        )
      }
    }
    const overhead = await select(p, legacy ? 'AU05' : 'AF04')
    for (const method of activeMethods) {
      await position(p, method, overhead)
      const turn = (azimuth: number) =>
        p.evaluate(async (azimuth) => {
          Object.assign(window.study.view, { azimuth, altitude: 90 })
          await window.study.settle()
        }, azimuth)
      await turn(359.99)
      const before = await p.screenshot()
      await turn(0.01)
      const after = await p.screenshot({ path: join(out, 'zenith-' + method + '.png') })
      const change = await signal(p, before, after)
      assert(change.meanAbsolute < 2, 'Discontinuity at north while looking up')
      seam.push({ method, change })
      for (let azimuth = 45; azimuth < 360; azimuth += 45) await turn(azimuth)
      await turn(0.01)
      assert.equal(sha256(await p.screenshot()), sha256(after), 'Drift after a full turn')
    }
    // The viewer opening for D02 is later than its configured sky start.
    // Exercise a fractional flash at replay's end, facing away from both heads.
    const pair = await select(p, 'AU08')
    await position(p, candidate, pair)
    await p.evaluate(async () => {
      Object.assign(window.study.view, { azimuth: 230, altitude: 6, fov: 52 })
      await window.study.settle()
    })
    const before = await shot(p, 'AU08-away-' + candidate + '.png')
    await p.evaluate(() => window.study.replay())
    await p.waitForFunction(() => window.study.replaying && window.study.elapsedMs < 1000)
    await p.waitForFunction(() => !window.study.replaying && !window.study.playing)
    await p.evaluate(() => window.study.settle())
    assert.equal((await state(p)).elapsedMs, pair)
    assert.equal(
      sha256(await p.screenshot()),
      before.sha256,
      'Off-camera flashes changed after replay',
    )
    await select(p, opening)
    await position(p, candidate, peak)
  }
  await p.keyboard.press('h')
  await expect(button(p, 'Play')).toBeVisible()
  const compact = []
  for (const viewport of [portrait, landscape]) {
    await p.setViewportSize(viewport)
    const settings = button(p, 'Adjust aurora')
    if (engine === 'chromium') await settings.tap()
    else await settings.click()
    await expect(p.getByLabel('Brightness', { exact: true })).toBeVisible()
    compact.push(await shot(p, engine + '-' + viewport.width + '.png'))
    if (!legacy) {
      const quality = p.getByLabel('Aurora quality', { exact: true })
      await quality.selectOption('low')
      assert.equal((await state(p)).settings.quality, 'low')
      await quality.selectOption('standard')
    }
    await button(p, 'Restore reference settings').click({ trial: true })
    assert(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1))
    await p.keyboard.press('Escape')
    await expect(settings).toBeVisible()
  }
  return { hud, hashes, compact, paused, seam, stability }
}

async function overlay(p: Page) {
  await button(p, 'Pause').click()
  const shots = []
  for (const viewport of [desktop, portrait, landscape]) {
    await p.setViewportSize(viewport)
    await expect(button(p, 'Play')).toBeInViewport({ ratio: 1 })
    await expect(button(p, 'Explore')).toBeInViewport({ ratio: 1 })
    await expect(p.getByLabel('Simulation UTC')).toBeVisible()
    shots.push(await shot(p, 'app-' + viewport.width + '.png'))
  }
  const stats = await p.evaluate(() => window.auroraStats())
  assert(stats.calls > 0 && stats.bytes > 0)
  return { stats, shots }
}

async function fallback(p: Page) {
  const peak = await select(p, opening)
  await button(p, 'Hide controls').click()
  await position(p, 'off', peak)
  const off = await p.screenshot()
  await position(p, 'F', peak)
  const active = await p.screenshot({ path: join(out, 'AF02-byte.png') })
  const light = await signal(p, off, active)
  assert(light.meanChange > 0.1, 'No emission on the byte target')
  return { light, resource: await p.evaluate(() => window.auroraStats()) }
}

// Compare 8-bit display levels against the same sky with the aurora disabled.
// Coverage and mean change help spot unfair brightness matches. They are not
// physical luminance and never enter the performance or detection probes.
async function signal(p: Page, off: Buffer, active: Buffer) {
  return p.evaluate(
    async (images) => {
      const [before, after] = await Promise.all(
        images.map(async (data) => {
          const png = Uint8Array.from(atob(data), (c) => c.charCodeAt(0))
          const image = await createImageBitmap(new Blob([png], { type: 'image/png' }))
          const surface = document.createElement('canvas')
          surface.width = image.width
          surface.height = image.height
          const ctx = surface.getContext('2d')!
          ctx.drawImage(image, 0, 0)
          image.close()
          return ctx.getImageData(0, 0, surface.width, surface.height).data
        }),
      )
      if (!before || !after || before.length !== after.length) throw Error('Mismatched screenshots')
      let total = 0,
        absolute = 0,
        peak = 0,
        covered = 0,
        clipped = 0
      for (let i = 0; i < before.length; i += 4) {
        const delta =
          0.2126 * (after[i]! - before[i]!) +
          0.7152 * (after[i + 1]! - before[i + 1]!) +
          0.0722 * (after[i + 2]! - before[i + 2]!)
        peak = Math.max(peak, delta)
        total += delta
        absolute += Math.abs(delta)
        if (delta >= 5) covered++
        if (Math.max(after[i]!, after[i + 1]!, after[i + 2]!) === 255) clipped++
      }
      const pixels = before.length / 4
      return {
        meanChange: total / pixels,
        meanAbsolute: absolute / pixels,
        peak,
        coverage5: covered / pixels,
        clipped: clipped / pixels,
      }
    },
    [off.toString('base64'), active.toString('base64')],
  )
}

async function capture(p: Page) {
  await button(p, 'Hide controls').click()
  await expect(button(p, candidate)).toBeHidden()
  const stills = []
  let chicagoControl: string | undefined
  let quietChicago: number | undefined
  for (const id of legacy ? referenceScenes : [...fieldScenes, ...referenceScenes]) {
    const peak = await select(p, id)
    const initial = await state(p)
    const both: SceneId[] = [
      'AU05',
      'AU07',
      'AU08',
      'AU09',
      'AU10',
      'AF02',
      'AF04',
      'AF05',
      'AF08',
      'AF12',
    ]
    const alt = initial.landscape === 'open-prairie' ? 'mountain-valley' : 'open-prairie'
    const terrains: LandscapeId[] = both.includes(id)
      ? [initial.landscape, alt]
      : [initial.landscape]
    for (const terrain of terrains) {
      if (terrain !== initial.landscape) await select(p, id, terrain)
      console.log('Still comparison', id, terrain)
      let control: Buffer | undefined
      let reference: Awaited<ReturnType<typeof state>> | undefined
      for (const method of methods) {
        await position(p, method, peak)
        const meta = await state(p)
        assert.equal(meta.settings.method, method)
        assert.equal(meta.landscape, terrain)
        assert.equal(meta.playing, false)
        reference ??= meta
        assert.deepEqual(meta, { ...reference, settings: { ...reference.settings, method } })
        const file = id + '-' + terrain + '-' + method + '.png'
        const png = await p.screenshot({ path: join(out, file) })
        const delta = control ? await signal(p, control, png) : null
        const digest = sha256(png)
        if (!delta) {
          control = png
          if (id === 'AF06') chicagoControl = digest
          if (id === 'AF07') assert.equal(digest, chicagoControl, 'Kp changed the clear sky')
        } else if (id === 'AF06' && method === 'F') {
          // The quiet oval should be out of view or extremely faint.
          quietChicago = delta.meanAbsolute
          assert(quietChicago < 1, 'Bright quiet Chicago sky')
        } else if (id === 'AF07' && method === 'F') {
          assert(
            quietChicago !== undefined && delta.meanChange > quietChicago + 0.1,
            'Missing Chicago storm',
          )
        } else assert(delta.peak > 0, 'No brightening ' + file)
        stills.push({ file, sha256: digest, meta, delta })
      }
    }
  }
  await json('stills.json', stills)
  const clips = [],
    sustained = []
  if (!values.stills) {
    const sequences: SceneId[] = legacy ? ['AU02', 'AU04', 'AU05'] : ['AF02', 'AF03', 'AF04']
    for (const scene of sequences) {
      await select(p, scene)
      for (const method of activeMethods) {
        await position(p, method, 0)
        const file = scene + '-' + method + '.webm'
        console.log('Recording', file)
        const ms = 8000
        const data = await p.evaluate(async (duration) => {
          window.study.toggle()
          try {
            return await window.recordAurora(duration)
          } finally {
            if (window.study.playing) window.study.toggle()
          }
        }, ms)
        assert.match(data, /^data:video\/webm.*;base64,/)
        const bytes = Buffer.from(data.slice(data.indexOf(',') + 1), 'base64')
        assert.equal(bytes.readUInt32BE(0), 0x1a45dfa3)
        await writeFile(join(out, file), bytes)
        clips.push({ file, fromMs: 0, durationMs: ms, bytes: bytes.length, sha256: sha256(bytes) })
      }
    }
    const scene = legacy ? 'AU03' : 'AF10'
    console.log('Continuous observation', scene, candidate, '· 60 seconds')
    await select(p, scene)
    await position(p, candidate, 0)
    if (!legacy) await p.evaluate(() => window.study.setRate(10))
    await p.evaluate(() => window.study.toggle())
    for (let second = 0; second <= 60; second += 10) {
      await p.waitForFunction(
        (ms) => window.study.elapsedMs >= ms,
        (legacy ? 1000 : 10000) * second,
      )
      const meta = await state(p)
      assert(meta.playing && meta.scene === scene && meta.settings.method === candidate)
      sustained.push({
        elapsedMs: meta.elapsedMs,
        ...(await shot(p, scene + '-continuous-' + second * meta.rate + '.png')),
      })
    }
    await p.evaluate(() => window.study.toggle())
    assert.equal(new Set(sustained.map((s) => s.sha256)).size, sustained.length)
  }
  return { stills, clips, sustained }
}

async function measure(p: Page, dpr: number) {
  const protocol = {
    leadMs: 1420,
    warmupMs: 240,
    playbackMs: 1500,
    idleMs: 200,
    panDegS: 24,
    gpuPassMs: 2000,
  }
  const cdp = await p.context().newCDPSession(p)
  const device = await p.evaluate(() => window.emberProbe.device())
  assert.equal(device.width, desktop.width * dpr)
  assert.equal(device.height, desktop.height * dpr)
  await button(p, 'Hide controls').click()
  const rows = []
  const cases: [SceneId, boolean][] = [
    ['AU02', false],
    ['AU02', true],
    ['AU08', false],
    ['AU10', false],
  ]
  if (!legacy) cases.push(['AF02', false], ['AF03', false])
  for (const [scene, pan] of cases) {
    const peak = await select(p, scene)
    const origin = (await state(p)).view
    for (const method of methods) {
      const begin = async () => {
        await position(p, method, peak - protocol.leadMs)
        await p.evaluate(
          async ({ origin, pan, panDegS }) => {
            const app = window.study
            app.view.azimuth = origin.azimuth
            await app.settle()
            app.toggle()
            if (pan) {
              const start = performance.now()
              function turn() {
                if (!app.playing) return
                app.view.azimuth =
                  (origin.azimuth + (panDegS * (performance.now() - start)) / 1000) % 360
                requestAnimationFrame(turn)
              }
              turn()
            }
          },
          { origin, pan, panDegS: protocol.panDegS },
        )
      }
      // The shaders and landscape must already be prepared. Keep GPU query
      // instrumentation out of the ordinary CPU and draw interval pass.
      await begin()
      await p.waitForTimeout(protocol.warmupMs)
      const raw = await p.evaluate(async (duration) => {
        const { utcMs, elapsedMs, settings, view, landscape } = window.study
        const start = {
          utcMs,
          elapsedMs,
          settings: { ...settings },
          view: { ...view },
          landscape,
          draws: window.auroraStats().calls,
        }
        window.emberProbe.sample()
        await new Promise((resolve) => setTimeout(resolve, duration))
        const sample = window.emberProbe.sample()
        const elapsed = window.study.utcMs - utcMs
        const resource = window.auroraStats()
        window.study.toggle()
        return { start, sample, elapsed, resource }
      }, protocol.playbackMs)
      assert.equal(raw.start.settings.method, method)
      assert.equal(raw.resource.calls - raw.start.draws, raw.sample.catalog.length)
      assert(
        raw.start.elapsedMs < peak && raw.start.elapsedMs + raw.elapsed >= peak,
        'Missing reference instant',
      )
      const heap = await cdp.send('Runtime.getHeapUsage')
      await p.evaluate(() => window.study.settle())
      const idle = await p.evaluate(async (duration) => {
        window.emberProbe.sample()
        await new Promise((resolve) => setTimeout(resolve, duration))
        return window.emberProbe.sample().calls
      }, protocol.idleMs)
      assert.equal(idle, 0, 'Unexpected work during a settled pause')
      await begin()
      const gpu = await gpuSample(p)
      await p.evaluate(() => window.study.toggle())
      const result = timing(raw.sample, gpu, raw.elapsed)
      console.log(
        scene,
        dpr,
        pan ? 'turn' : 'fixed',
        method,
        result.frames.perSecond.toFixed(2),
        'draws/s',
        result.gpuMs,
        'ms GPU',
      )
      rows.push({
        scene,
        peak,
        origin,
        pan,
        dpr,
        method,
        ...result,
        heap,
        textureBytes: raw.sample.textureBytes,
        auroraBytes: raw.resource.bytes,
        idle,
        raw,
      })
    }
  }
  return { device, protocol, rows, deltas: compareTimings(rows, methods) }
}

async function run(engine: Engine) {
  const home =
    engine === 'firefox' && process.platform === 'darwin'
      ? await mkdtemp(join(tmpdir(), 'emberwane-aurora-firefox-'))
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
      const version = browser.version()
      console.log(engine, version, mode)
      if (mode === 'performance') {
        const comparisons = []
        for (const dpr of [1, 2]) {
          const result = await open(browser, 'performance-' + dpr, (p) => measure(p, dpr), {
            dpr,
            overlay: false,
          })
          await json('performance-' + dpr + '.json', result)
          comparisons.push(result.result.deltas)
        }
        return { version, comparisons }
      }
      if (mode === 'capture') return { version, ...(await open(browser, 'capture', capture)) }
      const viewer = await open(browser, engine, (p) => check(p, engine))
      const app =
        engine === 'chromium'
          ? await open(browser, 'overlay', overlay, { dpr: 1, overlay: true })
          : null
      const byte =
        !legacy && engine === 'chromium'
          ? await open(browser, 'fallback', fallback, { forceByte: true })
          : null
      return { version, viewer, app, byte }
    } finally {
      await browser.close()
    }
  } finally {
    if (home) await rm(home, { recursive: true, force: true, maxRetries: 3 })
  }
}

await mkdir(dirname(out), { recursive: true })
await mkdir(out)
console.log('Evidence', out)
const results: Record<string, unknown> = {}
for (const name of Object.keys(engines) as Engine[]) {
  if (mode === 'check' ? engine && name !== engine : name !== 'chromium') continue
  results[name] = await run(name)
  await json(name + '.json', results[name])
}
await json('manifest.json', {
  url: url.href,
  mode,
  methods,
  stillsOnly: !!values.stills,
  engines: Object.keys(results),
  completedUtc: new Date().toISOString(),
})
console.log('Complete', mode)
