import { strict as assert } from 'node:assert'
import { expect, type Browser } from '@playwright/test'
import { visit } from './capture.ts'
import { cadence } from './metrics.ts'

// Instrument only the benchmark page. The view and clock stay fixed, so
// catalog cadence is intentionally idle. A separate rAF samples the browser's
// ability to handle input while the old sky stays on screen.
function installTiming() {
  let start = 0,
    times: number[] = []
  const elapsed = () => performance.now() - start
  function empty() {
    return {
      bitmapMs: 0,
      readMs: 0,
      maskStart: 0,
      maskEnd: 0,
      uploadStart: 0,
      uploadEnd: 0,
      installed: 0,
      firstDraw: 0,
      width: 0,
      strips: 0,
    }
  }
  let row = empty()
  const bitmap = window.createImageBitmap
  window.createImageBitmap = new Proxy(bitmap, {
    async apply(fn, self, args: Parameters<typeof bitmap>) {
      const before = performance.now()
      const image = await fn.apply(self, args)
      if (start && image.width >= 4096) row.bitmapMs = performance.now() - before
      return image
    },
  })
  const ctx = CanvasRenderingContext2D.prototype
  const draw = ctx.drawImage,
    read = ctx.getImageData
  ctx.drawImage = new Proxy(draw, {
    apply(fn, self: CanvasRenderingContext2D, args: unknown[]) {
      const image = args[0]
      if (start && image instanceof HTMLImageElement && image.naturalWidth === 8192) {
        const before = elapsed()
        row.maskStart ||= before
        Reflect.apply(fn, self, args)
        row.readMs += elapsed() - before
      } else Reflect.apply(fn, self, args)
    },
  })
  ctx.getImageData = function (...args) {
    const before = elapsed()
    const image = read.apply(this, args)
    if (start && row.maskStart && this.canvas.width === 2048) {
      row.readMs += elapsed() - before
      row.strips++
      // This follows the synchronous packing, column scan and checksum.
      queueMicrotask(() => {
        row.maskEnd = elapsed()
      })
    }
    return image
  }
  const gl = WebGL2RenderingContext.prototype
  const storage = gl.texStorage2D,
    mip = gl.generateMipmap,
    points = gl.drawArrays
  gl.texStorage2D = function (...args) {
    const [target, levels, format, width] = args
    if (
      start &&
      target === this.TEXTURE_2D &&
      levels > 1 &&
      format === this.RGBA8 &&
      width >= 4096
    ) {
      row.width = width
      row.uploadStart = elapsed()
    }
    storage.apply(this, args)
  }
  gl.generateMipmap = function (target) {
    mip.call(this, target)
    if (start && row.uploadStart && !row.uploadEnd) row.uploadEnd = elapsed()
  }
  const close = ImageBitmap.prototype.close
  ImageBitmap.prototype.close = function () {
    if (start && row.uploadEnd && !row.installed) row.installed = elapsed()
    close.call(this)
  }
  gl.drawArrays = function (mode, first, count) {
    points.call(this, mode, first, count)
    if (start && row.installed && !row.firstDraw && mode === this.POINTS && count === 8870)
      row.firstDraw = elapsed()
  }
  function tick() {
    times.push(elapsed())
    if (!row.firstDraw) requestAnimationFrame(tick)
    else window.switchTiming = { ...row, times }
  }
  document.addEventListener(
    'change',
    (e) => {
      if (
        !(e.target instanceof HTMLSelectElement) ||
        e.target.getAttribute('aria-label') !== 'Landscape'
      )
        return
      row = empty()
      times = []
      start = performance.now()
      requestAnimationFrame(tick)
    },
    true,
  )
  return { ...row, times }
}

declare global {
  interface Window {
    switchTiming?: ReturnType<typeof installTiming>
  }
}
export interface SwitchResult extends ReturnType<typeof installTiming> {
  scene: string
  tier: 'high' | 'compact'
  cycle: number
  longTasks: number[]
  gapMs: number
}
export async function switches(
  browser: Browser,
  url: string,
  cycles: number,
  record: (row: SwitchResult) => void,
) {
  await visit(browser, url, 2, async (page, _, read) => {
    const button = (name: string) => page.getByRole('button', { name, exact: true })
    await button('Pause').click()
    await button('Rewind 10 seconds').click()
    await page.locator('canvas[data-milky-way="ready"]').waitFor()
    for (let i = 0; i < 2; i++) await page.keyboard.press('Shift+ArrowDown')
    const details = button('Sky map 14 Dec 2026')
    if ((await details.getAttribute('aria-expanded')) === 'false') await details.click()
    await button('Atmosphere').click()
    await button('Sky conditions').click()
    const scene = page.getByRole('combobox', { name: 'Landscape', exact: true })
    const quality = page.getByRole('combobox', { name: 'Landscape quality' })
    await page.locator('[data-landscape] summary:visible').click()
    await page.evaluate(installTiming)
    for (const tier of ['high', 'compact'] as const) {
      await quality.selectOption(tier)
      await expect(quality).toHaveAttribute('aria-busy', 'false')
      for (let cycle = 1; cycle <= cycles; cycle++) {
        for (const id of ['mountain-valley', 'open-prairie']) {
          await read('setup')
          await page.evaluate(() => {
            delete window.switchTiming
          })
          await scene.selectOption(id)
          const row = await (await page.waitForFunction(() => window.switchTiming)).jsonValue()
          assert(row)
          const { raw } = await read(id)
          await expect(scene).toHaveValue(id)
          await expect(scene).toHaveAttribute('aria-busy', 'false')
          assert.equal(row.width, tier === 'high' ? 8192 : 4096)
          assert.equal(row.strips, 4)
          assert(row.maskEnd > row.maskStart && row.maskStart > 0 && row.uploadStart >= row.maskEnd)
          assert(
            row.firstDraw >= row.installed &&
              row.installed >= row.uploadEnd &&
              row.uploadEnd >= row.uploadStart,
          )
          assert(
            !raw.hidden && !raw.contextLost && raw.utc === raw.endUtc && raw.catalog.length > 0,
          )
          record({
            ...row,
            scene: id,
            tier,
            cycle,
            longTasks: raw.longTasks,
            gapMs: cadence(row.times, 0, row.firstDraw).gapMs,
          })
        }
      }
    }
  })
}
