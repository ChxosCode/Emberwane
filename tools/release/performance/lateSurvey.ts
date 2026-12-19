import { strict as assert } from 'node:assert'
import { expect, type Browser } from '@playwright/test'
import { installProbe } from './probe.ts'
import { openingWindows } from './metrics.ts'

// Keep the real connection, clock, camera and controls. Deliver the completed
// survey to the app during the protected crossing, even on a faster machine.
export async function lateSurvey(browser: Browser, url: string) {
  const page = await browser.newPage({
    viewport: { width: 1280, height: 800 },
    deviceScaleFactor: 1,
    reducedMotion: 'no-preference',
  })
  try {
    const cdp = await page.context().newCDPSession(page)
    await cdp.send('Network.enable')
    await cdp.send('Network.emulateNetworkConditions', {
      offline: false,
      latency: 80,
      downloadThroughput: 500000,
      uploadThroughput: 500000,
    })
    await page.addInitScript(installProbe)
    await page.addInitScript(() => {
      // Readiness follows a fade. Check the first actual upload as well,
      // since a fade that starts too soon could still report "loading".
      const gl = WebGL2RenderingContext.prototype
      const storage = gl.texStorage2D
      gl.texStorage2D = function (target, levels, format, w, h) {
        if (format === this.R8 && w === 4096 && h === 2048) performance.mark('survey-upload')
        return storage.call(this, target, levels, format, w, h)
      }
      const fetch = window.fetch
      window.fetch = async (input, init) => {
        const response = await fetch(input, init)
        if (/\/milky-way-[^/]+\.bin$/.test(response.url)) {
          const clock = () =>
            document.querySelector<HTMLTimeElement>('time[aria-label="Simulation UTC"]')?.dateTime
          while ((clock() ?? '') < '2026-12-14T08:01:27.000Z' && performance.now() < 25000)
            await new Promise(requestAnimationFrame)
          performance.mark('survey-delivery', { detail: clock() })
        }
        return response
      }
    })
    await page.goto(url, { waitUntil: 'commit' })
    const time = page.getByLabel('Simulation UTC')
    await expect(time).toHaveAttribute('datetime', '2026-12-14T08:01:20.000Z', { timeout: 20000 })
    await page.waitForFunction(() => performance.getEntriesByName('survey-delivery').length)
    await page.waitForTimeout(550)
    const sky = page.getByLabel('Night sky', { exact: true })
    await expect(sky).toHaveAttribute('data-milky-way', 'loading')
    await expect(sky).toHaveAttribute('data-milky-way', 'ready')
    await expect(
      page.getByRole('button', { name: 'Inspect featured Geminid', exact: true }).first(),
    ).toBeVisible()
    const { raw, delivered, uploads } = await page.evaluate(() => ({
      raw: window.emberProbe.sample(),
      uploads: performance.getEntriesByName('survey-upload').map((e) => e.startTime),
      delivered: (performance.getEntriesByName('survey-delivery')[0] as PerformanceMark)
        .detail as string,
    }))
    assert.equal(delivered, '2026-12-14T08:01:27.000Z')
    assert(!raw.hidden && !raw.contextLost)
    assert.deepEqual(await page.pageErrors(), [])
    assert.equal(uploads.length, 1)
    const uploadMs = uploads[0]! - raw.firstDraw
    // V02 reference samples the streak and short wake through +7.720 s.
    assert(uploadMs > 7720, 'Survey upload interrupted the crossing')
    return { delivered, uploadMs, ...openingWindows(raw) }
  } finally {
    await page.close()
  }
}
