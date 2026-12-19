import assert from 'node:assert/strict'
import type { Browser, Page } from '@playwright/test'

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
  panoramaDecodeMs: number
  compileCalls: number
  linkCalls: number
  shaderCpuMs: number
  interrupted: boolean
}

export interface StartupSample extends Opening {
  phase: 'P01' | 'P02'
  profile: 'desktop' | 'compact'
  repeat: number
  mbps: 10 | 4
  tier: 'high' | 'compact'
  inputToDrawMs: number
  surveyMs: number
  panoramaMs: number
  encodedBytes: number
  transferBytes: number
  cachedResources: number
  resources: number
  settledEncodedBytes: number
  settledTransferBytes: number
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
    panoramaDecodeMs: 0,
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
        sample.panoramaDecodeMs = performance.now() - start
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

async function visit(page: Page, url: string) {
  await page.goto(url, { waitUntil: 'commit' })
  await page.waitForFunction(() => window.emberwaneOpening.settledMs, null, { timeout: 50000 })
  const sample = await page.evaluate(() => {
    const timings = window.emberwaneOpening
    // Same-origin completed subresources only. Ignore blob reads, HTML and
    // unrelated requests. Keep network transfer distinct from body size.
    const all = (performance.getEntriesByType('resource') as PerformanceResourceTiming[]).filter(
      (r) => r.name.startsWith(location.origin + '/') && r.responseEnd <= timings.settledMs,
    )
    const initial = all.filter((r) => r.responseEnd <= timings.controlsMs)
    const images = initial.filter((r) => /\/open-prairie-(4096|8192)-/.test(r.name))
    const survey = all.find((r) => r.name.includes('/milky-way-'))
    if (images.length !== 1 || !survey) throw Error('Expected one prairie tier and the Milky Way')
    const panorama = images[0]!
    return {
      ...timings,
      tier: panorama.name.includes('prairie-8192-') ? ('high' as const) : ('compact' as const),
      panoramaMs: panorama.responseEnd,
      surveyMs: survey.responseEnd,
      inputToDrawMs: timings.usableMs - timings.inputMs,
      encodedBytes: initial.reduce((sum, r) => sum + r.encodedBodySize, 0),
      transferBytes: initial.reduce((sum, r) => sum + r.transferSize, 0),
      cachedResources: initial.filter((r) => r.transferSize === 0 && r.encodedBodySize > 0).length,
      resources: initial.length,
      settledEncodedBytes: all.reduce((sum, r) => sum + r.encodedBodySize, 0),
      settledTransferBytes: all.reduce((sum, r) => sum + r.transferSize, 0),
    }
  })
  assert.equal(sample.interrupted, false, 'Lost context or visibility during startup')
  assert.equal(sample.firstUtc, '2026-12-14T08:01:20.000Z')
  assert.equal(sample.initialAzimuth, 349)
  assert.equal(sample.drawnAzimuth, 354)
  assert.ok(sample.skyMs > 0 && sample.skyMs <= sample.controlsMs)
  assert.ok(sample.controlsMs <= sample.inputMs && sample.inputToDrawMs >= 0)
  assert.ok(sample.settledMs >= sample.surveyMs && sample.encodedBytes > 0)
  assert.ok(sample.compileCalls && sample.linkCalls && sample.panoramaDecodeMs > 0)
  assert.deepEqual(await page.pageErrors(), [])
  return sample
}

export async function startup(
  browser: Browser,
  url: string,
  repeats: number,
  record: (sample: StartupSample) => void,
): Promise<void> {
  assert.ok(Number.isInteger(repeats) && repeats > 0)
  for (let repeat = 1; repeat <= repeats; repeat++) {
    for (const { profile, width, height, dpr, tier } of profiles) {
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
            const sample = await visit(page, url)
            assert.equal(sample.tier, tier)
            if (phase === 'P01') assert.equal(sample.cachedResources, 0, 'Cold visit used cache')
            else assert.ok(sample.cachedResources > 0, 'Warm visit did not reuse cached resources')
            record({ phase, profile, repeat, mbps, ...sample })
          }
        } finally {
          await page.close()
        }
      }
    }
  }
}
