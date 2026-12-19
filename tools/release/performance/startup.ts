import assert from 'node:assert/strict'
import type { Browser, CDPSession, Page } from '@playwright/test'

const profiles = [
  { profile: 'desktop', width: 1280, height: 800, dpr: 1, tier: 'high' },
  { profile: 'compact', width: 390, height: 844, dpr: 2, tier: 'compact' },
] as const

interface Opening {
  firstUtc: string
  skyMs: number
  controlsMs: number
  inputMs: number
  usableMs: number
  settledMs: number
  initialAzimuth: number
  drawnAzimuth: number
  maskReadyMs: number
  panoramaDecodeStartMs: number
  panoramaDecodeEndMs: number
  panoramaDecodeMs: number
  panoramaUploadStartMs: number
  panoramaUploadEndMs: number
  compileCalls: number
  linkCalls: number
  shaderCpuMs: number
  interrupted: boolean
}

export interface StartupResource {
  path: string
  startMs: number
  responseStartMs: number
  endMs: number
  encodedBytes: number
  transferBytes: number
  initial: boolean
}

export interface StartupSample extends Opening {
  fixed: boolean
  width: number
  height: number
  dpr: number
  phase: 'P01' | 'P02'
  profile: 'desktop' | 'compact'
  repeat: number
  mbps: 10 | 4
  tier: 'high' | 'compact'
  inputToDrawMs: number
  surveyMs: number
  maskMs: number
  panoramaStartMs: number
  panoramaMs: number
  panoramaUploadMs: number
  encodedBytes: number
  transferBytes: number
  cachedResources: number
  resources: number
  settledEncodedBytes: number
  settledTransferBytes: number
  resourcesByPath: StartupResource[]
  heapBytes: number
  backingBytes: number | null
}

declare global {
  interface Window {
    emberwaneOpening: Opening
  }
}

// Runs before app initialization. Observe the actual star draw and the bearing
// Three supplied to it. A moving clock or a HUD update alone cannot qualify.
// This measures CPU submission, without GPU readback or a claim of presentation.
function observeOpening() {
  const sample: Opening = (window.emberwaneOpening = {
    firstUtc: '',
    skyMs: 0,
    controlsMs: 0,
    inputMs: 0,
    usableMs: 0,
    settledMs: 0,
    initialAzimuth: -1,
    drawnAzimuth: -1,
    maskReadyMs: 0,
    panoramaDecodeStartMs: 0,
    panoramaDecodeEndMs: 0,
    panoramaDecodeMs: 0,
    panoramaUploadStartMs: 0,
    panoramaUploadEndMs: 0,
    compileCalls: 0,
    linkCalls: 0,
    shaderCpuMs: 0,
    interrupted: document.hidden,
  })
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) sample.interrupted = true
  })
  document.addEventListener('webglcontextlost', () => (sample.interrupted = true), true)
  const gl = WebGL2RenderingContext.prototype
  const {
    useProgram,
    getUniformLocation,
    uniformMatrix4fv,
    drawArrays,
    compileShader,
    linkProgram,
  } = gl
  // Count only time inside these calls up to the changed draw. Compilation
  // can continue asynchronously or block elsewhere in the browser.
  gl.compileShader = function (shader) {
    const start = performance.now()
    compileShader.call(this, shader)
    sample.shaderCpuMs += performance.now() - start
    sample.compileCalls++
  }
  gl.linkProgram = function (program) {
    const start = performance.now()
    linkProgram.call(this, program)
    sample.shaderCpuMs += performance.now() - start
    sample.linkCalls++
  }
  // Time the CPU submission of the panorama through its mipmap generation.
  // A finish or readback here would serialize GL and change the startup path.
  const { texStorage2D, generateMipmap } = gl
  gl.texStorage2D = function (target, levels, format, width, height) {
    if (target === this.TEXTURE_2D && levels > 1 && format === this.RGBA8 && width >= 4096)
      sample.panoramaUploadStartMs = performance.now()
    texStorage2D.call(this, target, levels, format, width, height)
  }
  gl.generateMipmap = function (target) {
    generateMipmap.call(this, target)
    if (target === this.TEXTURE_2D && sample.panoramaUploadStartMs) {
      sample.panoramaUploadEndMs = performance.now()
      Object.assign(gl, { texStorage2D, generateMipmap })
    }
  }
  // The canonical horizon is read in strips. Its packing and checksum run
  // synchronously after getImageData, so mark the end of that task without
  // sampling or copying any pixels in the benchmark.
  const canvas = CanvasRenderingContext2D.prototype
  const read = canvas.getImageData
  canvas.getImageData = function (...args) {
    const pixels = read.apply(this, args)
    if (this.canvas.width === 2048 && this.canvas.height === 364) {
      canvas.getImageData = read
      queueMicrotask(() => {
        sample.maskReadyMs = performance.now()
      })
    }
    return pixels
  }
  let active: WebGLProgram | null = null
  const locations = new WeakMap<WebGLUniformLocation, WebGLProgram>()
  const bearings = new WeakMap<WebGLProgram, number>()
  gl.useProgram = function (program) {
    useProgram.call(this, program)
    active = program
  }
  gl.getUniformLocation = function (program, name) {
    const location = getUniformLocation.call(this, program, name)
    if (location && name === 'modelViewMatrix') locations.set(location, program)
    return location
  }
  gl.uniformMatrix4fv = function (...args) {
    uniformMatrix4fv.apply(this, args)
    const [location, , matrix] = args
    const program = location && locations.get(location)
    if (program && matrix instanceof Float32Array) {
      // Stars are at the origin. The first row of the inverse camera
      // transform gives the right vector, independent of altitude.
      const angle = (Math.atan2(matrix[8]!, matrix[0]!) * 180) / Math.PI
      bearings.set(program, (Math.round(angle) + 360) % 360)
    }
  }
  gl.drawArrays = function (mode, first, count) {
    drawArrays.call(this, mode, first, count)
    if (!active || mode !== this.POINTS || count !== 8870 || sample.usableMs) return
    const bearing = bearings.get(active)
    if (bearing === undefined) return
    if (!sample.skyMs) {
      sample.skyMs = performance.now()
      sample.initialAzimuth = bearing
    } else if (sample.inputMs && bearing !== sample.initialAzimuth) {
      sample.usableMs = performance.now()
      sample.drawnAzimuth = bearing
      Object.assign(gl, {
        useProgram,
        getUniformLocation,
        uniformMatrix4fv,
        drawArrays,
        compileShader,
        linkProgram,
      })
    }
  }
  const decode = window.createImageBitmap
  window.createImageBitmap = new Proxy(decode, {
    async apply(target, self, args: Parameters<typeof decode>) {
      const start = performance.now()
      const bitmap = await target.apply(self, args)
      if (bitmap.width === 4096 || bitmap.width === 8192) {
        sample.panoramaDecodeStartMs = start
        sample.panoramaDecodeEndMs = performance.now()
        sample.panoramaDecodeMs = sample.panoramaDecodeEndMs - start
        window.createImageBitmap = decode
      }
      return bitmap
    },
  })
  const observer = new MutationObserver(() => {
    const clock = document.querySelector<HTMLTimeElement>('time[aria-label="Simulation UTC"]')
    if (!clock) return
    sample.firstUtc ||= clock.dateTime
    if (!sample.controlsMs) {
      const pause = document.querySelector('button[aria-label="Pause"]')
      if (!pause?.getClientRects().length) return
      sample.controlsMs = performance.now()
      // Synthetic in-page input uses the normal keyboard handler. Avoid a
      // round trip to the test runner before exercising the first controls.
      const input = new KeyboardEvent('keydown', { key: 'ArrowRight', cancelable: true })
      sample.inputMs = performance.now()
      window.dispatchEvent(input)
    }
    if (document.querySelector('canvas[data-milky-way="ready"]')) {
      sample.settledMs = performance.now()
      observer.disconnect()
    }
  })
  observer.observe(document, { attributes: true, childList: true, subtree: true })
}

// Check the whole observed visit, including requests after the controls appear.
// A second tier or the same asset fetched under another query would otherwise
// conceal the bandwidth cost of an earlier first frame.
export function checkStartupResources(resources: StartupResource[]) {
  const paths = new Set<string>()
  for (const r of resources) {
    if (paths.has(r.path)) throw Error('Repeated startup resource: ' + r.path)
    paths.add(r.path)
  }
  const images = resources.filter((r) => /\/open-prairie-(4096|8192)-/.test(r.path))
  assert.equal(images.length, 1, 'Expected only the selected panorama')
  const panorama = images[0]!
  const mask = resources.find((r) => r.path.includes('/open-prairie-mask-'))
  const survey = resources.find((r) => r.path.includes('/milky-way-'))
  assert.ok(panorama.initial && mask?.initial && survey, 'Missing panorama, horizon or survey')
  return { panorama, mask, survey }
}

async function visit(page: Page, url: string, cdp: CDPSession) {
  await page.goto(url, { waitUntil: 'commit' })
  await page.waitForFunction(() => window.emberwaneOpening.settledMs, null, { timeout: 50000 })
  // Both readings are taken once the survey has settled. They describe
  // the main target only and are subject to normal garbage collection.
  const memory = await cdp.send('Runtime.getHeapUsage')
  const { timings, resourcesByPath } = await page.evaluate(() => {
    const timings = window.emberwaneOpening
    // Same-origin completed subresources only. Ignore blob reads, HTML and
    // unrelated requests. Keep network transfer distinct from body size.
    const all = (performance.getEntriesByType('resource') as PerformanceResourceTiming[]).filter(
      (r) => r.name.startsWith(location.origin + '/') && r.responseEnd <= timings.settledMs,
    )
    return {
      timings,
      resourcesByPath: all.map((r) => ({
        path: new URL(r.name).pathname,
        startMs: r.startTime,
        responseStartMs: r.responseStart,
        endMs: r.responseEnd,
        encodedBytes: r.encodedBodySize,
        transferBytes: r.transferSize,
        initial: r.responseEnd <= timings.controlsMs,
      })),
    }
  })
  const { panorama, mask, survey } = checkStartupResources(resourcesByPath)
  const initial = resourcesByPath.filter((r) => r.initial)
  const sample = {
    ...timings,
    resourcesByPath,
    tier: panorama.path.includes('prairie-8192-') ? ('high' as const) : ('compact' as const),
    panoramaStartMs: panorama.startMs,
    panoramaMs: panorama.endMs,
    panoramaUploadMs: timings.panoramaUploadEndMs - timings.panoramaUploadStartMs,
    maskMs: mask.endMs,
    surveyMs: survey.endMs,
    inputToDrawMs: timings.usableMs - timings.inputMs,
    encodedBytes: initial.reduce((sum, r) => sum + r.encodedBytes, 0),
    transferBytes: initial.reduce((sum, r) => sum + r.transferBytes, 0),
    cachedResources: initial.filter((r) => r.transferBytes === 0 && r.encodedBytes > 0).length,
    resources: initial.length,
    settledEncodedBytes: resourcesByPath.reduce((sum, r) => sum + r.encodedBytes, 0),
    settledTransferBytes: resourcesByPath.reduce((sum, r) => sum + r.transferBytes, 0),
    heapBytes: memory.usedSize,
    backingBytes: memory.backingStorageSize ?? null,
  }
  assert.equal(sample.interrupted, false, 'Lost context or visibility during startup')
  assert.equal(sample.firstUtc, '2026-12-14T08:01:20.000Z')
  assert.equal(sample.initialAzimuth, 349)
  assert.equal(sample.drawnAzimuth, 354)
  assert.ok(sample.skyMs > 0 && sample.skyMs <= sample.controlsMs)
  assert.ok(sample.controlsMs <= sample.inputMs && sample.inputToDrawMs >= 0)
  assert.ok(sample.settledMs >= sample.surveyMs && sample.encodedBytes > 0)
  assert.ok(sample.compileCalls && sample.linkCalls && sample.panoramaDecodeMs > 0)
  assert.ok(
    sample.maskReadyMs > 0 && sample.maskReadyMs <= sample.panoramaUploadStartMs,
    'Missing verified horizon readback',
  )
  assert.ok(
    sample.panoramaDecodeStartMs > 0 && sample.panoramaDecodeEndMs <= sample.panoramaUploadStartMs,
  )
  assert.ok(sample.panoramaUploadMs >= 0 && sample.panoramaUploadEndMs <= sample.skyMs)
  assert.deepEqual(await page.pageErrors(), [])
  return sample
}

export async function startup(
  browser: Browser,
  url: string,
  repeats: number,
  record: (sample: StartupSample) => void,
  fixed = false,
): Promise<void> {
  assert.ok(Number.isInteger(repeats) && repeats > 0)
  for (let repeat = 1; repeat <= repeats; repeat++) {
    for (const { profile, tier } of profiles) {
      // At this fixed CSS viewport and DPR, Auto selects High with a fine
      // pointer and Compact with a coarse pointer. No app override is needed.
      const { width, height, dpr } = fixed || profile === 'desktop' ? profiles[0] : profiles[1]
      for (const mbps of [10, 4] as const) {
        // Each pair starts in a new isolated browser context. Keep caching
        // enabled during the first visit so it can populate the second one.
        const page = await browser.newPage({
          viewport: { width, height },
          deviceScaleFactor: dpr,
          hasTouch: profile === 'compact',
          reducedMotion: 'no-preference',
        })
        try {
          const cdp = await page.context().newCDPSession(page)
          await cdp.send('Network.enable')
          await cdp.send('Network.emulateNetworkConditions', {
            offline: false,
            latency: 80,
            downloadThroughput: (mbps * 1e6) / 8,
            uploadThroughput: (mbps * 1e6) / 8,
          })
          await page.addInitScript(observeOpening)
          for (const phase of ['P01', 'P02'] as const) {
            if (phase === 'P02') await page.goto('about:blank')
            const sample = await visit(page, url, cdp)
            assert.equal(sample.tier, tier)
            if (phase === 'P01') assert.equal(sample.cachedResources, 0, 'Cold visit used cache')
            else assert.ok(sample.cachedResources > 0, 'Warm visit did not reuse cached resources')
            record({ phase, profile, fixed, width, height, dpr, repeat, mbps, ...sample })
          }
        } finally {
          await page.close()
        }
      }
    }
  }
}
