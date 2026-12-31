// Run against the separate, loopback-only study server. Keep screenshots out of source control.
import assert from 'node:assert/strict'
import { mkdir, writeFile } from 'node:fs/promises'
import { resolve, join } from 'node:path'
import { parseArgs } from 'node:util'
import { chromium, expect, type Page } from '@playwright/test'

const { values } = parseArgs({
  options: { port: { type: 'string', default: '5199' }, out: { type: 'string' } },
})
const port = Number(values.port)
assert(Number.isInteger(port) && port > 0 && port < 65536)
const out = values.out && resolve(values.out)
if (out) await mkdir(out, { recursive: true })

// Measure the longest bright run through the Moon, or the near-white core
// of the washed-out Sun (a glare diagnostic, not its geometric diameter).
// The first three PNGs are A, D, E. If present the fourth is the D/E wipe.
async function checkFrames(p: Page, frames: string[], solar = false) {
  return p.evaluate(
    async ({ frames, solar }) => {
      const images = await Promise.all(
        frames.map(async (b64) => {
          const blob = new Blob([Uint8Array.from(atob(b64), (c) => c.charCodeAt(0))], {
            type: 'image/png',
          })
          const image = await createImageBitmap(blob)
          const ctx = new OffscreenCanvas(image.width, image.height).getContext('2d')!
          ctx.drawImage(image, 0, 0)
          const pixels = ctx.getImageData(0, 0, image.width, image.height)
          image.close()
          return pixels
        }),
      )
      const { width, height } = images[0]!
      const radius = Math.ceil(height / 6)
      const spans = images.slice(0, 3).map(({ data }) => {
        let longest = 0
        for (let y = height / 2 - radius; y < height / 2 + radius; y++) {
          let run = 0
          for (let x = width / 2 - radius; x < width / 2 + radius; x++) {
            const i = (y * width + x) * 4
            const bright = solar
              ? Math.min(data[i]!, data[i + 1]!, data[i + 2]!) >= 252
              : data[i]! > 140
            run = bright ? run + 1 : 0
            longest = Math.max(longest, run)
          }
        }
        return longest
      })
      const split = images[3]?.data
      let wipeErrors = 0
      if (split)
        for (let i = 0; i < split.length; i += 4) {
          const reference = images[(i / 4) % width < width / 2 ? 1 : 2]!.data
          if ([0, 1, 2].some((c) => Math.abs(split[i + c]! - reference[i + c]!) > 2)) wipeErrors++
        }
      return { spans, wipeErrors }
    },
    { frames, solar },
  )
}

const browser = await chromium.launch({
  args: [
    '--enable-gpu',
    ...(process.platform === 'darwin' ? ['--use-gl=angle', '--use-angle=metal'] : []),
  ],
})
try {
  const results = []
  for (const viewport of [
    { width: 390, height: 844 },
    { width: 1440, height: 900 },
  ]) {
    const page = await browser.newPage({
      viewport,
      screen: viewport,
      hasTouch: true,
      reducedMotion: 'reduce',
    })
    const errors: string[] = []
    page.on('pageerror', (err) => errors.push(err.message))
    page.on('console', (m) => {
      if (m.type() === 'error') errors.push(m.text())
    })
    const button = (name: string) => page.getByRole('button', { name, exact: true })
    const canvas = page.locator('canvas')
    const time = () => page.locator('time').getAttribute('datetime')
    const capture = async (id: string) => {
      await page.evaluate(
        () =>
          new Promise<void>((done) =>
            requestAnimationFrame(() => requestAnimationFrame(() => done())),
          ),
      )
      const png = await page.screenshot()
      if (out) await writeFile(join(out, viewport.width + '-' + id + '.png'), png)
      return png.toString('base64')
    }
    const compare = async (prefix: string, split: boolean, solar = false) => {
      const before = await time()
      await button('Hide controls').click()
      const frames = []
      for (const key of split ? 'adew' : 'ade') {
        await page.keyboard.press(key)
        frames.push(await capture(prefix + key))
      }
      const metrics = await checkFrames(page, frames, solar)
      await canvas.tap()
      expect(await time()).toBe(before)
      await expect(button('Enhanced')).toHaveAttribute('aria-pressed', 'true')
      if (split) {
        await expect(page.getByRole('combobox', { name: 'Left comparison' })).toHaveValue(
          'adaptive',
        )
        expect(metrics.wipeErrors).toBe(0)
        await button('Split comparison').click()
      }
      return metrics
    }

    const centers = async (fov?: number) => {
      await button('Disk measurements').click()
      if (fov) await button(fov + '°').click()
      const projected = (await page.locator('tbody tr td:nth-child(3)').allTextContents()).map(
        Number,
      )
      expect(projected).toHaveLength(3)
      await page.keyboard.press('Escape')
      return projected
    }
    const measureMoon = async (prefix: string, fov?: number) => {
      const projected = await centers(fov)
      const { spans: diameters, wipeErrors } = await compare(prefix, !fov)
      for (const [index, width] of diameters.entries())
        expect(Math.abs(width - projected[index]!)).toBeLessThan(Math.max(2, width * 0.02))
      return { projected, diameters, wipeErrors }
    }

    await page.goto('http://127.0.0.1:' + port + '/')
    await expect(canvas).toHaveAttribute('aria-busy', 'false', { timeout: 60000 })
    await expect(button('Enhanced')).toHaveAttribute('aria-pressed', 'true')
    const opening = await time()
    await capture('start')
    const prairie = await measureMoon('')
    await button('Split comparison').click()
    await page.keyboard.down('q')
    await expect(button('Astronomical')).toHaveAttribute('aria-pressed', 'true')
    await page.keyboard.up('q')
    await expect(button('Enhanced')).toHaveAttribute('aria-pressed', 'true')
    await expect(button('Split comparison')).toHaveAttribute('aria-pressed', 'true')
    expect(await time()).toBe(opening)
    const divider = page.getByRole('slider', { name: 'Comparison divider' })
    await divider.press('ArrowLeft')
    expect(Number(await divider.inputValue())).toBeLessThan(50)
    await button('Split comparison').click()
    await button('Display calibration').click()
    await button('Calibrate with a ruler').click()
    await expect(page.getByRole('slider', { name: 'Screen diagonal in inches' })).toBeDisabled()
    await page
      .getByRole('slider', { name: '20 mm calibration line length in pixels' })
      .press('Home')
    await page.keyboard.press('Escape')
    const calibrated = await centers()
    expect(calibrated[0]).toBe(prairie.projected[0])
    expect(calibrated[1]!).toBeLessThan(prairie.projected[1]!)
    expect(calibrated[2]).toBe(prairie.projected[2])
    await button('Display calibration').click()
    await button('Use diagonal estimate instead').click()
    await page.keyboard.press('Escape')
    let landscape
    if (viewport.width === 390) {
      expect(prairie.projected[2]!).toBeGreaterThanOrEqual(22)
      expect(prairie.projected[2]!).toBeLessThanOrEqual(24)
      await page.setViewportSize({ width: viewport.height, height: viewport.width })
      landscape = await measureMoon('landscape-')
      expect(landscape.projected[2]!).toBeCloseTo(15.1, 0)
      await page.setViewportSize(viewport)
    }
    const zoom = []
    let previous = prairie.diameters
    for (const fov of [32, 10, 2]) {
      const measured = await measureMoon(fov + 'deg-', fov)
      expect(measured.diameters[2]!).toBeGreaterThan(previous[2]!)
      if (fov === 32) expect(Math.abs(measured.diameters[1]! - previous[1]!)).toBeLessThanOrEqual(2)
      else expect(measured.diameters[2]).toBe(measured.diameters[0])
      zoom.push({ fov, ...measured })
      previous = measured.diameters
    }
    await expect(button('Enhanced')).toContainText('1×')
    await button('Reset opening').click()
    expect(await time()).toBe(opening)
    await canvas.focus()
    const field = page.getByRole('slider', { name: 'Vertical field of view' })
    for (const [i, degrees] of [72, 32, 10, 2].entries()) {
      await page.keyboard.press(String(i + 1))
      await expect(field).toHaveValue(String(degrees))
    }
    await page.keyboard.press('0')
    await expect(field).toHaveValue('72')
    expect(await time()).toBe(opening)
    let glare
    for (const name of [
      'Crescent and Venus',
      'Valley moonrise',
      'Passing clouds',
      'Ridge sunset',
      'Midnight Sun',
      'High Sun',
      'Open sunset',
    ]) {
      await button('Choose a sky').click()
      await page.getByRole('button', { name: new RegExp(name) }).click()
      await expect(canvas).toHaveAttribute('aria-label', new RegExp(name), { timeout: 60000 })
      await expect(canvas).toHaveAttribute('aria-busy', 'false', { timeout: 60000 })
      const before = await time()
      await button('Astronomical').click()
      await button('Adaptive').click()
      await button('Enhanced').click()
      expect(await time()).toBe(before)
      await capture(name.replaceAll(' ', '-'))
      if (name === 'High Sun') {
        const automatic = await compare('solar-', true, true)
        await button('Reduce glare').click()
        await capture('reduced')
        const reduced = await compare('solar-reduced-', true, true)
        glare = { automatic, reduced }
        expect(automatic.spans[2]!).toBeGreaterThan(0)
        expect(automatic.spans[2]!).toBeLessThan(automatic.spans[1]!)
        expect(reduced.spans[1]!).toBeLessThan(automatic.spans[1]!)
        await button('Reduce glare').click()
      }
      if (['Valley moonrise', 'Ridge sunset', 'Open sunset'].includes(name)) {
        await button('Crossing').click()
        await expect(button('Adaptive')).toContainText('1×')
        await expect(button('Enhanced')).toContainText('1×')
      }
    }
    expect(errors).toEqual([])
    const result = { viewport, ...prairie, landscape, zoom, glare }
    console.log(JSON.stringify(result))
    results.push(result)
    await page.close()
  }
  if (out) await writeFile(join(out, 'measurements.json'), JSON.stringify(results, null, 2) + '\n')
} finally {
  await browser.close()
}
