import { expect, type Browser } from '@playwright/test'

// Include the gap crossing the start of a window. Dropping the first interval
// could hide the cost of submitting the first meteor frame.
function cadence(stamps: number[], fromMs: number, toMs: number) {
  const intervals: number[] = []
  for (let i = 1; i < stamps.length; i++) {
    const t = stamps[i]!
    if (t > fromMs && t <= toMs) intervals.push(t - stamps[i - 1]!)
  }
  if (!intervals.length) throw Error(`No frame intervals between ${fromMs} and ${toMs} ms`)
  intervals.sort((a, b) => a - b)
  return {
    count: intervals.length,
    fps: +((1000 * intervals.length) / intervals.reduce((a, b) => a + b)).toFixed(1),
    p95Ms: +intervals[Math.ceil(intervals.length * 0.95) - 1]!.toFixed(2),
    maxMs: +intervals.at(-1)!.toFixed(2),
  }
}

// Use real playback in a fresh production page. Screenshot encoding, readback,
// simulated clocks and the deterministic scene runner must stay out of this pass.
export async function measurePerformance(
  browser: Browser,
  url: string,
  viewport: { width: number; height: number },
  dpr: number,
  grassMotion?: boolean,
) {
  const page = await browser.newPage({
    viewport,
    deviceScaleFactor: dpr,
    reducedMotion: 'no-preference',
  })
  try {
    await page.goto(url)
    await expect(page).toHaveURL(url)
    await expect(page).toHaveTitle(/Emberwane/)
    await expect(page.locator('vite-error-overlay')).toHaveCount(0)
    const button = (name: string) => page.getByRole('button', { name, exact: true })
    const time = page.getByLabel('Simulation UTC')
    await button('Pause').click()
    await button('Rewind 10 seconds').click()
    if (grassMotion !== undefined) {
      // Keep the V02 flight and clock. Lower and widen the view to put
      // about 41% of the center column below the geometric horizon.
      const sky = page.getByRole('complementary', { name: 'Sky map details' })
      await button('Sky map 14 Dec 2026').click()
      await button('Atmosphere').click()
      await button('Sky conditions').click()
      const landscape = sky.getByRole('combobox', { name: 'Landscape', exact: true })
      await landscape.selectOption('open-prairie')
      await expect(landscape).toHaveAttribute('aria-busy', 'false', { timeout: 15000 })
      await expect(landscape).toHaveValue('open-prairie')
      await sky.getByText('Landscape details', { exact: true }).click()
      await expect(sky.getByLabel('Landscape quality')).toHaveAccessibleDescription(/Using High/)
      const motion = sky.getByRole('checkbox', { name: 'Grass motion', exact: true })
      await expect(motion).toBeEnabled()
      await motion.setChecked(grassMotion)
      await expect(motion).toBeChecked({ checked: grassMotion })
      await page.getByLabel('Field of view', { exact: true }).fill('90')
      await button('Close sky controls').click()
      for (const key of ['Shift+ArrowDown', 'Shift+ArrowDown', 'ArrowDown'])
        await page.keyboard.press(key)
      await expect(page.getByTestId('azimuth')).toHaveText('349°')
      await expect(page.getByTestId('altitude')).toHaveText('10°')
      await expect(page.getByLabel('Field of view', { exact: true })).toHaveValue('90')
    }
    await expect(time).toHaveAttribute('datetime', '2026-12-14T08:01:20.000Z')
    await expect(page.getByLabel('Playback speed')).toHaveValue('1')
    await expect(page.locator('canvas[aria-label="Night sky"]')).toHaveAttribute(
      'data-milky-way',
      'ready',
    )
    await page.keyboard.press('h')
    await expect(button('Play')).toBeHidden()
    // Very faint Geminids also submit light in the opening seconds. Use
    // the actual flight switch for a consistently meteor-free control.
    await page.keyboard.press('v')

    const probe = await page.evaluate(async () => {
      const gl = document
        .querySelector<HTMLCanvasElement>('canvas[aria-label="Night sky"]')
        ?.getContext('webgl2')
      if (!gl || gl.isContextLost()) throw Error('WebGL 2 required for visual timing')
      const debug = gl.getExtension('WEBGL_debug_renderer_info')
      const device = {
        renderer: String(gl.getParameter(debug?.UNMASKED_RENDERER_WEBGL ?? gl.RENDERER)),
        width: gl.drawingBufferWidth,
        height: gl.drawingBufferHeight,
        floating: !!(
          gl.getExtension('EXT_color_buffer_float') ||
          gl.getExtension('EXT_color_buffer_half_float')
        ),
      }
      const raf: number[] = []
      const catalog: number[] = []
      const sweeps: number[] = []
      let origin = performance.now()
      const frame = async () => {
        await new Promise(requestAnimationFrame)
        if (document.hidden || gl.isContextLost()) throw Error('Interrupted timing run')
        raf.push(performance.now() - origin)
      }
      for (let i = 0; i < 5; i++) await frame()
      const arrays = gl.drawArrays.bind(gl)
      const instanced = gl.drawElementsInstanced.bind(gl)
      gl.drawArrays = (mode, first, count) => {
        if (mode === gl.POINTS && count === 8870) catalog.push(performance.now() - origin)
        arrays(mode, first, count)
      }
      // In the opening sky, guides and trains are off. Only refined meteor
      // segments submit instanced indexed quads.
      gl.drawElementsInstanced = (mode, count, type, offset, instances) => {
        if (mode === gl.TRIANGLES && count === 6 && instances > 0)
          sweeps.push(performance.now() - origin)
        instanced(mode, count, type, offset, instances)
      }
      // The terrain is an indexed plane. Detect a stray ground-only
      // redraw even when the renderer can reuse a cached sky.
      const indexed = gl.drawElements
      let indexedDraws = 0
      gl.drawElements = (...args) => {
        indexedDraws++
        indexed.apply(gl, args)
      }
      origin = performance.now()
      for (let i = 0; i < 20; i++) await frame()
      gl.drawElements = indexed
      const paused = {
        durationMs: +(performance.now() - origin).toFixed(1),
        catalogDraws: catalog.length,
        meteorDraws: sweeps.length,
        indexedDraws,
      }
      if (catalog.length || sweeps.length || indexedDraws)
        throw Error('Unexpected redraws while paused')
      raf.length = 0
      // Space resumes the ordinary 1× clock from the verified opening UTC.
      // Vue sets its epoch on the next microtask in the same turn.
      window.dispatchEvent(new KeyboardEvent('keydown', { key: ' ' }))
      await Promise.resolve()
      origin = performance.now()
      while (performance.now() - origin < 5200) await frame()
      window.dispatchEvent(new KeyboardEvent('keydown', { key: 'v' }))
      while (performance.now() - origin < 8200) await frame()
      window.dispatchEvent(new KeyboardEvent('keydown', { key: ' ' }))
      return { device, paused, catalog, sweeps, raf }
    })
    await expect(time).toHaveAttribute('datetime', /^2026-12-14T08:01:28/)
    expect(await page.pageErrors()).toEqual([])
    expect(
      (await page.consoleMessages()).filter((m) => m.type() === 'error').map((m) => m.text()),
    ).toEqual([])
    const windowStats = (fromMs: number, toMs: number) => ({
      fromMs,
      toMs,
      raf: cadence(probe.raf, fromMs, toMs),
      catalog: cadence(probe.catalog, fromMs, toMs),
      meteorDraws: probe.sweeps.filter((t) => t > fromMs && t <= toMs).length,
    })
    const quiet = windowStats(1000, 5000)
    const meteor = windowStats(7000, 8000)
    if (quiet.meteorDraws || !probe.sweeps.some((t) => t >= 7239 && t <= 7538))
      throw Error('Opening meteor timing did not match the expected scene')
    return { device: probe.device, paused: probe.paused, quiet, meteor }
  } finally {
    await page.close()
  }
}
