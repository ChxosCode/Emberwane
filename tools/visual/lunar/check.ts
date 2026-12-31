// npm run check:lunar -- --out <directory> while the local study is running.
import assert from 'node:assert/strict'
import { mkdir, writeFile } from 'node:fs/promises'
import { join, resolve } from 'node:path'
import { parseArgs } from 'node:util'
import { chromium, expect, type Page } from '@playwright/test'
import { eventById, windowStart, windowEnd } from './catalog.ts'

const { values } = parseArgs({
  options: {
    out: { type: 'string' },
    port: { type: 'string', default: '5200' },
    replay: { type: 'boolean' },
  },
})
const port = Number(values.port)
assert(Number.isInteger(port) && port > 0 && port <= 65535)
const out = values.out && resolve(values.out)
if (out) await mkdir(out, { recursive: true })
const url = 'http://127.0.0.1:' + port + '/'
const event = eventById('2025-03-14')!

// Compare rendered pixels independent of the physical model. In Detail
// all three methods must share every pixel outside the same lunar limb.
async function measure(page: Page, frames: string[]) {
  return page.evaluate(async (captures) => {
    const images = await Promise.all(
      captures.map(async (f) => {
        const data = Uint8Array.from(atob(f), (ch) => ch.charCodeAt(0))
        const img = await createImageBitmap(new Blob([data], { type: 'image/png' }))
        const ctx = new OffscreenCanvas(img.width, img.height).getContext('2d')!
        ctx.drawImage(img, 0, 0)
        const pixels = ctx.getImageData(0, 0, img.width, img.height)
        img.close()
        return pixels
      }),
    )
    const { width, height } = images[0]!
    const [a, b, c, wipe] = images.map((im) => im.data)
    let outside = 0,
      seam = 0,
      n = 0
    const light = [0, 0, 0]
    for (let y = 0; y < height; y++)
      for (let x = 0; x < width; x++) {
        const offset = 4 * (y * width + x)
        const ref = x < width / 2 ? a! : c!
        const r2 = (x - width / 2) ** 2 + (y - height / 2) ** 2
        for (let channel = 0; channel < 3; channel++) {
          const i = offset + channel
          if (Math.abs(wipe![i]! - ref[i]!) > 2) seam++
          if (r2 > (height * 0.15) ** 2 && (a![i] !== b![i] || a![i] !== c![i])) outside++
          if (r2 < (height * 0.11) ** 2) {
            light[0]! += a![i]!
            light[1]! += b![i]!
            light[2]! += c![i]!
            n++
          }
        }
      }
    return { outside, seam, mean: light.map((v) => Math.round(v / n)) }
  }, frames)
}

const browser = await chromium.launch({
  args: [
    '--enable-gpu',
    ...(process.platform === 'darwin'
      ? ['--use-gl=angle', '--use-angle=metal']
      : ['--enable-unsafe-swiftshader']),
  ],
})
try {
  const page = await browser.newPage({
    viewport: { width: 1440, height: 900 },
    screen: { width: 1440, height: 900 },
    hasTouch: true,
    reducedMotion: 'reduce',
  })
  const errors: string[] = []
  page.on('pageerror', (e) => errors.push(e.message))
  page.on('console', (msg) => {
    if (msg.type() === 'error') errors.push(msg.text())
  })
  const button = (name: string | RegExp) =>
    page.getByRole('button', { name, exact: typeof name === 'string' })
  const click = async (name: string | RegExp) => button(name).click()
  const key = (value: string) => page.keyboard.press(value)
  const canvas = page.locator('canvas')
  const clock = () => page.locator('.clock time').getAttribute('datetime')
  const settle = async () => {
    await expect(canvas).toHaveAttribute('aria-busy', 'false', { timeout: 45000 })
    await page.evaluate(
      () =>
        new Promise<void>((done) =>
          requestAnimationFrame(() => requestAnimationFrame(() => done())),
        ),
    )
  }
  const shot = async (name: string) => {
    await settle()
    const png = await page.screenshot()
    if (out) await writeFile(join(out, name + '.png'), png)
    return png.toString('base64')
  }
  const single = async (name: string) => {
    await canvas.focus()
    await key('h')
    const image = await shot(name)
    await key('h')
    return image
  }
  const scrub = async (time: string) => {
    const target = Date.parse(time + 'Z') - windowStart(event)
    await page.getByRole('slider', { name: 'Eclipse timeline' }).evaluate((input, n) => {
      const el = input as HTMLInputElement
      el.value = String(n)
      el.dispatchEvent(new Event('input', { bubbles: true }))
    }, target)
    await settle()
    expect(await clock()).toBe(time + 'Z')
  }
  await page.goto(url)
  await settle()
  await expect(button('Atmospheric')).toHaveAttribute('aria-pressed', 'true')
  await expect(button('Current phase')).toContainText('Totality')
  const peak = await clock()
  expect(peak).toBe(
    new Date(Math.round(event.peak / 1000) * 1000).toISOString().replace('.000', ''),
  )
  await shot('opening')
  const sky = await single('eclipsed-sky')
  await click('Without eclipse')
  expect(await single('ordinary-sky')).not.toBe(sky)
  expect(await clock()).toBe(peak)
  await click('Eclipse readings')
  await expect(page.locator('aside')).toContainText('18.10 mag/arcsec')
  await key('Escape')
  await click('Restore eclipse')
  await click('Eclipse readings')
  await expect(page.locator('aside')).toContainText('21.70 mag/arcsec')
  await shot('readings')
  await key('Escape')
  expect(await single('eclipsed-return')).toBe(sky)
  await click('Detail view')
  const frames: string[] = []
  for (const label of ['Natural', 'Cinematic', 'Atmospheric']) {
    await click(label)
    frames.push(await single('peak-' + label))
    expect(await clock()).toBe(peak)
  }
  await click('Split comparison')
  await page.getByLabel('Left treatment').selectOption('0')
  await shot('split')
  frames.push(await single('wipe'))
  const metrics = await measure(page, frames)
  console.log('Outside differences, split errors and mean channels (A/B/C)', metrics)
  expect(metrics.outside).toBe(0)
  expect(metrics.seam).toBe(0)
  expect(metrics.mean[0]!).toBeLessThan(metrics.mean[2]!)
  expect(metrics.mean[2]!).toBeLessThan(metrics.mean[1]!)
  const grip = page.locator('.grip')
  const rect = await grip.boundingBox()
  assert(rect)
  await page.mouse.move(rect.x + 14, rect.y + 15)
  await page.mouse.down()
  await page.mouse.move(310, rect.y + 15, { steps: 5 })
  await page.mouse.up()
  expect(Number(await page.getByLabel('Comparison divider').inputValue())).toBeLessThan(25)
  await click('Swap treatments')
  await expect(button('Natural')).toHaveAttribute('aria-pressed', 'true')
  await click('Split comparison')
  for (const [id, time] of [
    ['early', '04:20:00'],
    ['ingress', '05:45:00'],
    ['sliver', '06:22:00'],
    ['exit', '08:10:00'],
  ] as const) {
    await scrub('2025-03-14T' + time)
    for (const label of ['Natural', 'Cinematic', 'Atmospheric']) {
      await click(label)
      await single(id + '-' + label)
    }
  }
  await click('Peak')
  await click('Sky conditions')
  await click('Astronomical')
  await key('Escape')
  expect(await single('physical-detail')).toBe(frames[2])
  await click('Wide view')
  await single('astronomical-wide')
  await click('Sky conditions')
  await click('Enhanced')
  await page.getByLabel('Clouds', { exact: true }).selectOption('scattered')
  await settle()
  await page.getByLabel('Landscape', { exact: true }).selectOption('mountain-valley')
  await settle()
  await key('Escape')
  const cloud = await single('mountain')
  await click('Without eclipse')
  expect(await single('mountain-ordinary')).not.toBe(cloud)
  await click('Restore eclipse')
  expect(await single('mountain-again')).toBe(cloud)
  await click('Sky conditions')
  await click('Restore clear conditions')
  await settle()
  await page.getByLabel('Landscape', { exact: true }).selectOption('open-prairie')
  await settle()
  await key('Escape')
  if (values.replay) {
    await click('Detail view')
    await click('Replay eclipse')
    await expect(button('Pause')).toBeVisible()
    await expect(button('Play')).toBeVisible({ timeout: 56000 })
    expect(await clock()).toBe(new Date(windowEnd(event)).toISOString().replace('.000', ''))
    await click('Peak')
    expect(await clock()).toBe(peak)
  }
  await click('Wide view')
  for (const [city, when, stage] of [
    ['Chicago', '3 Mar 2026', 'Totality'],
    ['Atacama', '28 Aug 2026', 'Partial eclipse'],
    ['Kelso Dunes', '25 Mar 2024', 'Penumbral shading'],
    ['Honolulu', '4 Apr 2015', 'Totality'],
    ['Johannesburg', '27 Jul 2018', 'Totality'],
    ['Kelso Dunes', '8 Nov 2022', 'Totality'],
    ['Tokyo', '7 Sep 2025', 'Totality'],
    ['Tokyo', '31 Dec 2028', 'Totality'],
  ] as const) {
    await click('Choose an eclipse')
    await click(new RegExp(when + ' · ' + city))
    await settle()
    await expect(button('Current phase')).toContainText(stage)
    await shot(when.replaceAll(' ', '-'))
    if (when === '3 Mar 2026') {
      const same = await clock()
      await click('Place and time')
      await click('New York')
      await settle()
      expect(await clock()).toBe(same)
      await expect(button('Current phase')).toContainText('Below horizon')
      await click('Previous stage')
      await expect(button('Current phase')).not.toContainText('Below horizon')
    }
  }
  await click('Choose an eclipse')
  await page.getByLabel('Catalog year').fill('1900')
  await click(/13 Jun 1900/)
  await settle()
  await expect(button('Current phase')).toContainText('Penumbral shading')
  await click('Place and time')
  await page.getByLabel('UTC date and time').fill('2026-02-02T01:00')
  await page.getByLabel('Latitude').fill('41.9')
  await page.getByLabel('Longitude').fill('-87.63')
  await click('Open observation')
  await settle()
  await expect(button('Current phase')).toContainText('Outside eclipse')
  await expect(canvas).toHaveAttribute('aria-label', /Custom site/)
  await page.setViewportSize({ width: 390, height: 844 })
  await button('Choose an eclipse').tap()
  await button(/14 Mar 2025 · Chicago/).tap()
  await settle()
  await button('Detail view').tap()
  await button('Split comparison').tap()
  await shot('touch')
  await page.setViewportSize({ width: 568, height: 320 })
  await shot('rotated')
  await button('Swap treatments').tap()
  expect(await clock()).toBe(peak)
  expect(errors).toEqual([])
  console.log('Nine events, comparison, stage navigation, observer, UTC, weather and touch passed.')
} finally {
  await browser.close()
}
