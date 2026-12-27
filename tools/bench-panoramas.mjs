// Run against a production preview. All probes live in this disposable page.
import { chromium, expect } from '@playwright/test'
import { observationTitle } from '../e2e/setupRoutes.ts'

const args = process.argv.slice(2)
const url = args.find((arg) => arg !== '--motion') ?? 'http://localhost:4173/'
const browser = await chromium.launch({
  args: [
    '--enable-gpu',
    ...(process.platform === 'darwin' ? ['--use-gl=angle', '--use-angle=metal'] : []),
  ],
})
try {
  if (args.includes('--motion')) await compareGrass()
  else await benchmarkPanoramas()
} finally {
  await browser.close()
}

// npm run bench:panoramas -- <preview-url> --motion
// One fresh page per trial. Alternate the first treatment between pairs
// and densities to spread warmup and thermal effects over both settings.
async function compareGrass() {
  const { runnerImport } = await import('vite')
  const {
    module: { measurePerformance },
  } = await runnerImport('./tools/visual/performance.ts')
  const densities = process.env.DPR ? [Number(process.env.DPR)] : [1, 2]
  const pairs = Number(process.env.PAIRS ?? 3)
  if (
    !Number.isSafeInteger(pairs) ||
    pairs < 1 ||
    !densities.every((dpr) => dpr === 1 || dpr === 2)
  )
    throw Error('Use a positive integer for PAIRS and 1 or 2 for DPR')
  const viewport = { width: 1280, height: 800 }
  console.log(
    'pair,dpr,grassMotion,bufferWidth,bufferHeight,pausedMs,pausedCatalogDraws,pausedMeteorDraws,pausedIndexedDraws,quietCatalogDraws,quietFps,quietP95Ms,quietMaxMs,crossingCatalogDraws,crossingFps,crossingP95Ms,crossingMaxMs,crossingMeteorDraws',
  )
  for (let pair = 1; pair <= pairs; pair++) {
    for (const dpr of densities) {
      const first = pair % 2 !== dpr % 2
      for (const motion of [first, !first]) {
        const { device, paused, quiet, meteor } = await measurePerformance(
          browser,
          url,
          viewport,
          dpr,
          motion,
        )
        if (pair === 1 && motion === first)
          console.error('Chromium', browser.version(), device.renderer, 'DPR', dpr)
        console.log(
          [
            pair,
            dpr,
            motion,
            device.width,
            device.height,
            paused.durationMs,
            paused.catalogDraws,
            paused.meteorDraws,
            paused.indexedDraws,
            ...[quiet, meteor].flatMap(({ catalog }) => [
              catalog.count,
              catalog.fps,
              catalog.p95Ms,
              catalog.maxMs,
            ]),
            meteor.meteorDraws,
          ].join(','),
        )
      }
    }
  }
}

async function benchmarkPanoramas() {
  const page = await browser.newPage({
    viewport: { width: 1280, height: 800 },
    deviceScaleFactor: Number(process.env.DPR ?? 2),
  })
  const click = async (...names) => {
    for (const name of names) await page.getByRole('button', { name, exact: true }).click()
  }
  // Install before navigating so the first swap includes the outgoing
  // Open Prairie texture, even if the renderer uploads it on startup.
  await page.addInitScript(() => {
    const probe = (window.probe = {
      samples: [],
      textures: new Map(),
      peakMiB: 0,
      frames: 0,
      maskReadMs: 0,
    })
    const decode = window.createImageBitmap.bind(window)
    const draw = CanvasRenderingContext2D.prototype.drawImage
    const read = CanvasRenderingContext2D.prototype.getImageData
    const api = WebGL2RenderingContext.prototype
    const storage = api.texStorage2D
    const mipmap = api.generateMipmap
    const release = api.deleteTexture
    const arrays = api.drawArrays
    let decodeMs, maskContext, uploadStart, sample
    window.createImageBitmap = async (...args) => {
      const t = performance.now()
      const image = await decode(...args)
      if (image.width >= 4096) decodeMs = performance.now() - t
      return image
    }
    // Sum only the time in canvas calls, regardless of whether startup
    // reads the mask before or after the first texture upload.
    CanvasRenderingContext2D.prototype.drawImage = function (image, ...args) {
      if (image.naturalWidth !== 8192) return draw.call(this, image, ...args)
      maskContext = this
      const start = performance.now()
      draw.call(this, image, ...args)
      probe.maskReadMs += performance.now() - start
    }
    CanvasRenderingContext2D.prototype.getImageData = function (...args) {
      if (maskContext !== this) return read.apply(this, args)
      maskContext = undefined
      const start = performance.now()
      const result = read.apply(this, args)
      probe.maskReadMs += performance.now() - start
      return result
    }
    // Count the requested RGBA8 mip levels between allocation and deletion.
    // Driver overhead, framebuffers and decoded source images are separate.
    api.texStorage2D = function (target, levels, format, w, h) {
      if (levels > 1 && w >= 4096 && format === this.RGBA8) {
        const texture = this.getParameter(this.TEXTURE_BINDING_2D)
        let gpuMiB = 0
        for (let i = 0; i < levels; i++)
          gpuMiB += (4 * Math.max(1, w >> i) * Math.max(1, h >> i)) / 2 ** 20
        probe.textures.set(texture, gpuMiB)
        const swapMiB = [...probe.textures.values()].reduce((a, b) => a + b, 0)
        probe.peakMiB = Math.max(probe.peakMiB, swapMiB)
        const resource = performance
          .getEntriesByType('resource')
          .findLast((r) => r.initiatorType === 'fetch' && r.name.includes('.webp'))
        sample = {
          width: w,
          height: h,
          KiB: resource.encodedBodySize / 1024,
          fetchMs: resource.duration,
          decodeMs,
          rgbaMiB: (4 * w * h) / 2 ** 20,
          gpuMiB,
          swapMiB,
          textures: probe.textures.size,
        }
        this.finish()
        uploadStart = performance.now()
      }
      return storage.call(this, target, levels, format, w, h)
    }
    api.generateMipmap = function (target) {
      mipmap.call(this, target)
      if (!sample) return
      this.finish()
      probe.samples.push({ ...sample, uploadMs: performance.now() - uploadStart })
      sample = undefined
    }
    api.deleteTexture = function (texture) {
      probe.textures.delete(texture)
      release.call(this, texture)
    }
    api.drawArrays = function (...args) {
      if (args[0] === this.POINTS && args[2] === 8870) probe.frames++
      return arrays.apply(this, args)
    }
  })
  await page.goto(url)
  await click('Pause')
  await observationTitle(page).click()
  await click('Meteors')
  await page.getByLabel('Show Geminid flights').uncheck()
  await click('Restart observation', 'Reset view')
  // Keep the actual terrain in frame throughout the unlit turns.
  for (let i = 0; i < 6; i++) await page.keyboard.press('Shift+ArrowDown')
  await page.keyboard.press('ArrowUp')
  await expect(page.getByTestId('altitude')).toHaveText('5°')
  await click('Sky map 14 Dec 2026', 'Atmosphere', 'Sky conditions')
  const device = await page.evaluate(() => {
    const gl = document.querySelector('canvas').getContext('webgl2')
    const info = gl.getExtension('WEBGL_debug_renderer_info')
    return [
      gl.drawingBufferWidth,
      gl.drawingBufferHeight,
      gl.getParameter(info?.UNMASKED_RENDERER_WEBGL ?? gl.RENDERER),
      gl
        .getSupportedExtensions()
        .filter((name) => name.includes('compressed_texture'))
        .join(' '),
    ]
  })
  console.log(browser.version(), ...device)

  async function turn() {
    return page.evaluate(async () => {
      const key = (key) => window.dispatchEvent(new KeyboardEvent('keydown', { key }))
      // Let Vue queue the camera render before this frame's counter callback.
      // Otherwise two key steps can be coalesced into a single draw.
      const frame = async () => {
        await Promise.resolve()
        return new Promise(requestAnimationFrame)
      }
      key('h')
      for (let i = 0; i < 10; i++) {
        key(i < 5 ? 'ArrowLeft' : 'ArrowRight')
        await frame()
      }
      const t = performance.now()
      window.probe.frames = 0
      let previous = t
      const intervals = []
      for (let i = 0; i < 72; i++) {
        key('ArrowRight')
        await frame()
        const now = performance.now()
        intervals.push(now - previous)
        previous = now
      }
      const fps = (1000 * window.probe.frames) / (performance.now() - t)
      key('Escape')
      if (window.probe.frames !== 72) throw Error('Unexpected sky draws: ' + window.probe.frames)
      if (window.probe.textures.size !== 1) throw Error('Check panorama texture disposal')
      return { fps, p95: intervals.sort((a, b) => a - b)[68] }
    })
  }
  const landscape = page.getByRole('combobox', { name: 'Landscape', exact: true })
  const quality = page.getByRole('combobox', { name: 'Landscape quality' })
  const details = page.locator('[data-landscape] summary:visible')
  async function select(control, value) {
    if (control === quality && !(await quality.isVisible())) await details.click()
    await control.selectOption(value)
    await expect(control).toHaveAttribute('aria-busy', 'false', { timeout: 15000 })
    await expect(control).toHaveValue(value)
  }
  const results = []
  // Auto starts in High at this viewport. Include both same-tier landscape
  // swaps and both cross-tier paths, retaining one texture after each commit.
  for (const [control, value, width] of [
    [null, 'startup', 8192],
    [quality, 'compact', 4096],
    [landscape, 'mountain-valley', 4096],
    [quality, 'high', 8192],
    [landscape, 'open-prairie', 8192],
  ]) {
    if (control) await select(control, value)
    const stats = await page.evaluate(() => {
      const probe = window.probe
      if (probe.samples.length !== 1) throw Error('Expected a single panorama upload')
      const sample = { ...probe.samples.shift(), maskReadMs: probe.maskReadMs }
      probe.maskReadMs = 0
      return sample
    })
    if (stats.textures !== (control ? 2 : 1)) throw Error('Unexpected texture overlap')
    if (stats.width !== width) throw Error('Expected both High and Compact panorama support')
    const { fps, p95 } = await turn()
    const rounded = Object.entries({ ...stats, fps, p95 }).map(([k, v]) => [k, +v.toFixed(1)])
    results.push({ scene: await landscape.inputValue(), ...Object.fromEntries(rounded) })
  }
  console.log(
    'Display textures · requested RGBA8 mip storage, including outgoing texture in swapMiB',
  )
  console.table(results)
  await click('Close sky controls', 'Explore', 'Explore a fireball')
  await expect(page.getByLabel('Flight time', { exact: true })).toHaveAttribute(
    'aria-valuetext',
    '08:01:28.297 UTC',
    { timeout: 15000 },
  )
  await click(
    'Tools',
    'Illumination',
    'Landscape',
    'Frame landscape',
    'Sky + landscape',
    'Close panel',
  )
  await expect(page.getByRole('slider', { name: 'Flight time' })).toBeVisible()
  const lit = []
  async function record(scene, tier) {
    const { fps, p95 } = await turn()
    const allocations = await page.evaluate(() => {
      const { textures, peakMiB } = window.probe
      const live = [...textures.values()].reduce((a, b) => a + b, 0)
      return { liveMiB: +live.toFixed(2), peakMiB: +peakMiB.toFixed(2) }
    })
    lit.push({ scene, tier, fps: +fps.toFixed(1), p95ms: +p95.toFixed(1), ...allocations })
  }
  async function configure(scene, tier) {
    await click('Observing conditions')
    if ((await landscape.inputValue()) !== scene) await select(landscape, scene)
    await select(quality, tier)
    await expect(quality).toHaveAccessibleDescription(
      tier === 'high' ? /Using High/ : /Using Compact/,
    )
    await click('Close panel')
  }
  const layers = [
    ['mountain-valley', 'high'],
    ['mountain-valley', 'compact'],
    ['open-prairie', 'compact'],
    ['open-prairie', 'high'],
  ]
  for (const [scene, tier] of layers) {
    await configure(scene, tier)
    await record(scene, tier)
  }
  console.log('1 kg peak, 72 frames per turn')
  console.table(lit)
  // Sample the visible, advancing cursor separately from the fixed peak
  // turns. Timings include the WebGL frame, physics, scheduling and chart.
  const replay = []
  const loop = page.getByRole('button', { name: 'Loop', exact: true })
  if ((await loop.getAttribute('aria-pressed')) !== 'true') await loop.click()
  await page.getByRole('combobox', { name: 'Playback speed' }).selectOption('1')
  for (const [scene, tier] of layers.toReversed()) {
    await configure(scene, tier)
    await click('Replay')
    const stats = await page.evaluate(async () => {
      const cursor = document.querySelector('[aria-label="Flight time"]')
      const tick = () => new Promise(requestAnimationFrame)
      for (let i = 0; i < 12; i++) await tick()
      const start = performance.now()
      let previous = start,
        last = cursor.value
      const dt = []
      for (let i = 0; i < 240; i++) {
        await tick()
        if (last === cursor.value) continue
        last = cursor.value
        const now = performance.now()
        dt.push(now - previous)
        previous = now
      }
      if (dt.length < 2) throw Error('Replay cursor stalled')
      return {
        fps: +((1000 * dt.length) / (performance.now() - start)).toFixed(1),
        p95ms: +dt.sort((a, b) => a - b)[Math.floor(dt.length * 0.95)].toFixed(1),
      }
    })
    replay.push({ scene, tier, ...stats })
    await click('Pause')
  }
  console.log('Advancing 1× trial with chart, 240 callbacks each')
  console.table(replay)
  const [error] = await page.pageErrors()
  if (error) throw error
}
