// Cold profiles used in the Gold review. Measure the opening and the final
// display layer independently, without preventing the simulation from playing.
import assert from 'node:assert/strict'
import { resolve } from 'node:path'
import { chromium } from '@playwright/test'
import { preview } from 'vite'

const port = 4194
// A.2 predates the survey readiness marker. Opt into that comparison only
// for a known historical distribution, never for a current candidate.
const legacy = process.argv.includes('--legacy')
const [dist = 'dist'] = process.argv.slice(2).filter((arg) => arg !== '--legacy')
const server = await preview({
  configFile: false,
  build: { outDir: resolve(dist) },
  preview: { host: '127.0.0.1', port, strictPort: true },
})
let browser
try {
  browser = await chromium.launch({ args: ['--enable-unsafe-swiftshader'] })
  for (const [width, height, mbps] of [
    [1280, 800, 0],
    [1280, 800, 10],
    [390, 844, 4],
  ]) {
    const page = await browser.newPage({ viewport: { width, height }, hasTouch: width === 390 })
    const cdp = await page.context().newCDPSession(page)
    await cdp.send('Network.enable')
    await cdp.send('Network.setCacheDisabled', { cacheDisabled: true })
    if (mbps)
      await cdp.send('Network.emulateNetworkConditions', {
        offline: false,
        latency: 80,
        downloadThroughput: (mbps * 1e6) / 8,
        uploadThroughput: (mbps * 1e6) / 8,
      })
    await page.addInitScript(() => {
      const sample = (window.openingSample = {})
      const observer = new MutationObserver(() => {
        const clock = document.querySelector('time[aria-label="Simulation UTC"]')
        if (!clock) return
        if (!sample.firstUtc) sample.firstUtc = clock.dateTime
        const pause = document.querySelector('button[aria-label="Pause"]')
        if (!pause?.getClientRects().length) return
        if (!sample.controlsMs) {
          sample.controlsMs = Math.round(performance.now())
          sample.encodedBytes = performance
            .getEntriesByType('resource')
            .reduce((sum, r) => sum + r.encodedBodySize, 0)
        }
        const survey = document.querySelector('canvas').dataset.milkyWay
        if (survey === 'loading') return
        sample.survey = survey ?? 'legacy'
        sample.settledMs = Math.round(performance.now())
        observer.disconnect()
      })
      observer.observe(document, { attributes: true, childList: true, subtree: true })
    })
    await page.goto('http://127.0.0.1:' + port + '/', { waitUntil: 'commit' })
    await page.waitForFunction(() => window.openingSample.settledMs, null, { timeout: 50000 })
    const sample = await page.evaluate(() => {
      const survey = performance
        .getEntriesByType('resource')
        .find((r) => r.name.includes('/milky-way-'))
      return {
        ...window.openingSample,
        surveyMs: Math.round(survey.responseEnd),
        surveyBytes: survey.encodedBodySize,
      }
    })
    console.log(JSON.stringify({ width, height, mbps, ...sample }))
    assert.equal(sample.firstUtc, '2026-12-14T08:01:20.000Z')
    assert.ok(
      sample.survey === 'ready' || (legacy && sample.survey === 'legacy'),
      'Survey did not settle',
    )
    await page.close()
  }
} finally {
  await browser?.close()
  await server.close()
}
