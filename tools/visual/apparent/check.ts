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

// Measure the bright lunar limb in actual PNGs at native CSS resolution.
// A single long red-channel run rejects stars. The reported diameter excludes
// the outer glow and differs slightly off-axis and at subpixel edges.
async function checkFrames(p: Page, frames: string[]) {
  return p.evaluate(async (frames) => {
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
    const diameters = images.slice(0, 4).map(({ data }) => {
      let longest = 0
      for (let y = Math.floor(0.34 * height); y < 0.51 * height; y++) {
        let run = 0
        for (let x = Math.floor(width / 2) - 60; x < width / 2 + 60; x++) {
          run = data[(y * width + x) * 4]! > 140 ? run + 1 : 0
          longest = Math.max(longest, run)
        }
      }
      return longest
    })
    const original = images[0]!.data,
      adaptive = images[3]!.data,
      split = images[4]!.data
    let wipeErrors = 0
    for (let i = 0; i < split.length; i += 4) {
      const reference = (i / 4) % width < width / 2 ? original : adaptive
      if ([0, 1, 2].some((c) => Math.abs(split[i + c]! - reference[i + c]!) > 2)) wipeErrors++
    }
    return { diameters, wipeErrors }
  }, frames)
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
    await page.goto('http://127.0.0.1:' + port + '/')
    await expect(canvas).toHaveAttribute('aria-busy', 'false', { timeout: 60000 })
    await expect(button('Adaptive')).toHaveAttribute('aria-pressed', 'true')
    const opening = await time()
    await capture('start')
    await button('Disk measurements').click()
    const projected = (await page.locator('tbody tr td:nth-child(3)').allTextContents()).map(Number)
    expect(projected).toHaveLength(4)
    await page.keyboard.press('Escape')
    await button('Hide controls').click()
    const frames = []
    for (const key of ['a', 'b', 'c', 'd', 'w']) {
      await page.keyboard.press(key)
      frames.push(await capture(key))
    }
    const measured = await checkFrames(page, frames)
    const result = { viewport, projected, ...measured }
    console.log(result)
    results.push(result)
    for (const [index, width] of measured.diameters.entries())
      expect(Math.abs(width - projected[index]!)).toBeLessThan(2)
    expect(measured.wipeErrors).toBe(0)
    await canvas.tap()
    await expect(button('Split comparison')).toHaveAttribute('aria-pressed', 'true')
    expect(await time()).toBe(opening)
    const divider = page.getByRole('slider', { name: 'Comparison divider' })
    await divider.press('ArrowLeft')
    expect(Number(await divider.inputValue())).toBeLessThan(50)
    await button('Split comparison').click()
    await button('Display calibration').click()
    await button('Calibrate with a ruler').click()
    await expect(page.getByRole('slider', { name: 'Screen diagonal in inches' })).toBeDisabled()
    await button('Use diagonal estimate instead').click()
    await page.keyboard.press('Escape')
    await button('Disk measurements').click()
    await button('2°').click()
    await page.keyboard.press('Escape')
    await expect(button('Strong')).toContainText('1×')
    await button('Reset opening').click()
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
      expect(await time()).toBe(before)
      await capture(name.replaceAll(' ', '-'))
      if (name === 'High Sun') {
        await button('Reduce glare').click()
        await capture('reduced')
        await button('Reduce glare').click()
      }
      if (['Valley moonrise', 'Ridge sunset', 'Open sunset'].includes(name)) {
        await button('Crossing').click()
        await expect(button('Adaptive')).toContainText('1×')
      }
    }
    expect(errors).toEqual([])
    await page.close()
  }
  if (out) await writeFile(join(out, 'measurements.json'), JSON.stringify(results, null, 2) + '\n')
} finally {
  await browser.close()
}
