// Run against the separate viewer. Compare the same color buffer through
// a clear control, method changes, a split and a backward seek.
import { strict as assert } from 'node:assert'
import { mkdir, writeFile } from 'node:fs/promises'
import { resolve, join } from 'node:path'
import { parseArgs } from 'node:util'
import { chromium, expect } from '@playwright/test'
import { references, type PlateId } from './reference.ts'
import { reviewHistory } from './reviewHistory.ts'
import { reviewDust } from './reviewDust.ts'
import { reviewEvolution } from './reviewEvolution.ts'
import { reviewEnvironment } from './reviewEnvironment.ts'
import type { Study } from './study'
import { listenForResizeErrors } from '../../release/resizeDiagnostics.ts'

declare global {
  interface Window {
    cometStudy: Study
  }
}
const { values } = parseArgs({
  options: {
    url: { type: 'string', default: 'http://127.0.0.1:5197/' },
    out: { type: 'string' },
    'dust-only': { type: 'boolean', default: false },
    'environment-only': { type: 'boolean', default: false },
  },
})
const url = new URL(values.url)
assert(!(values['dust-only'] && values['environment-only']), 'Choose one study subset')
assert(
  url.protocol === 'http:' &&
    url.hostname === '127.0.0.1' &&
    !url.username &&
    !url.password &&
    !url.search,
  'Use the local study root',
)
const folder = resolve(values.out ?? 'release-evidence/comets-' + Date.now())
await mkdir(resolve(folder, '..'), { recursive: true })
await mkdir(folder)
const browser = await chromium.launch({
  args: [
    '--enable-gpu',
    process.platform === 'darwin' ? '--use-angle=metal' : '--enable-unsafe-swiftshader',
  ],
})
const faults: string[] = []
const frames: Record<string, Record<string, number>> = {}
const report = {
  browser: browser.version(),
  url: url.href,
  dustOnly: values['dust-only'],
  environmentOnly: values['environment-only'],
  frames,
  faults,
  completed: false,
}
async function review() {
  const p = await browser.newPage({
    viewport: { width: 1280, height: 800 },
    reducedMotion: 'reduce',
  })
  await p.exposeFunction('reportResizeError', (msg: unknown) => faults.push(JSON.stringify(msg)))
  await p.addInitScript(listenForResizeErrors)
  p.on('pageerror', (e) => faults.push(e.message))
  p.on('console', (m) => {
    if (m.type() === 'error') faults.push(m.text())
  })
  p.on('request', (r) => {
    if (![url.origin, 'null'].includes(new URL(r.url()).origin))
      faults.push('Unexpected resource ' + r.url())
  })
  const button = (name: string) => p.getByRole('button', { name, exact: true })
  const menu = (name: string) => p.getByRole('combobox', { name, exact: true })
  const sky = p.getByLabel('Night sky', { exact: true })
  const act = async (key: string) => {
    await sky.press(key)
    await settle()
  }
  const settle = async () => {
    await p.evaluate(() => window.cometStudy.settle())
  }
  const snap = async (name: string) => {
    await settle()
    return p.screenshot({ path: join(folder, name + '.png') })
  }
  const differences = async (
    image: Buffer,
    other: Buffer,
    from = 0,
    to = 1280,
    top = 0,
    bottom?: number,
  ) => {
    return p.evaluate(
      async ({ a, b, from, to, top, bottom }) => {
        async function decode(src: string) {
          const img = new Image()
          img.src = src
          await img.decode()
          const canvas = document.createElement('canvas')
          canvas.width = img.naturalWidth
          canvas.height = img.naturalHeight
          const ctx = canvas.getContext('2d')!
          ctx.drawImage(img, 0, 0)
          return ctx.getImageData(from, top, to - from, (bottom ?? canvas.height) - top).data
        }
        const [x, y] = await Promise.all([decode(a), decode(b)])
        let total = 0,
          brighter = 0
        for (let i = 0; i < x.length; i += 4) {
          const r = x[i]! - y[i]!,
            g = x[i + 1]! - y[i + 1]!,
            b = x[i + 2]! - y[i + 2]!
          total += Math.abs(r) + Math.abs(g) + Math.abs(b)
          // Five displayed code levels per channel on average, above rounding noise.
          if (r + g + b >= 3 * 5) brighter++
        }
        return { total, brighterFraction: brighter / (x.length / 4) }
      },
      {
        a: 'data:image/png;base64,' + image.toString('base64'),
        b: 'data:image/png;base64,' + other.toString('base64'),
        from,
        to,
        top,
        bottom,
      },
    )
  }
  const rgb = async (a: Buffer, b: Buffer, from?: number, to?: number) =>
    (await differences(a, b, from, to)).total
  // At the fixed 1280×800 M2 framing the Paranal M4 fan crosses this
  // broad section of sky, roughly 3° to 7° above the geometric horizon.
  const verifyFan = async (loaded: Buffer, pending: Buffer) => {
    const fan = await differences(loaded, pending, 640, 960, 500, 600)
    frames['M4-dust-only'] = fan
    assert(fan.brighterFraction > 0.5, 'Expected visible dust across most of the M4 sky patch')
  }
  const load = async (id: PlateId) => {
    await menu('Scene').selectOption(id)
    await p.waitForFunction(
      (name) => window.cometStudy.ready && window.cometStudy.scene.id === name,
      id,
    )
    await settle()
    const instant = await p.evaluate(() => window.cometStudy.utcMs)
    assert.equal(instant, Date.parse(references[id].utc))
  }
  if (!values['dust-only']) await reviewEnvironment(p, url, snap, rgb)
  if (values['environment-only']) return
  await reviewDust(p, url, snap, rgb, verifyFan)
  if (values['dust-only']) return
  await reviewEvolution(p, new URL('?phase=c2', url), snap, rgb)
  await reviewHistory(p, new URL('?phase=c1', url), snap)
  await p.goto(new URL('?phase=b', url).href)
  await p.waitForFunction(() => window.cometStudy?.ready)
  await expect(p).toHaveTitle('Emberwane · Comet study')
  await expect(p.locator('vite-error-overlay')).toHaveCount(0)
  await expect(menu('Scene')).toHaveValue('H1')
  await expect(button('C · Hybrid')).toHaveAttribute('aria-pressed', 'true')
  await expect(button('32°')).toHaveAttribute('aria-pressed', 'true')
  await snap('opening')
  for (const id of Object.keys(references) as PlateId[]) {
    await load(id)
    await act('h')
    await act('o')
    const clear = await snap(id + '-sky')
    await act('a')
    const a = await snap(id + '-A')
    await act('b')
    const b = await snap(id + '-B')
    await act('c')
    const c = await snap(id + '-C')
    const values = {
      a: await rgb(a, clear),
      b: await rgb(b, clear),
      c: await rgb(c, clear),
      ab: await rgb(a, b),
      bc: await rgb(b, c),
      ac: await rgb(a, c),
    }
    frames[id] = values
    assert(
      Object.values(values).every((x) => x > 0),
      'Indistinguishable frames at ' + id,
    )
    await act('h')
    assert.equal(await p.evaluate(() => window.cometStudy.utcMs), Date.parse(references[id].utc))
    if (id !== 'H1') continue
    await act('s')
    await menu('Left rendering').selectOption('A')
    await menu('Right rendering').selectOption('C')
    await snap('split')
    await act('h')
    const split = await snap('split-no-overlay')
    assert.equal(await rgb(a, split, 0, 638), 0, 'Split left side differs from A')
    assert.equal(await rgb(c, split, 642), 0, 'Split right side differs from C')
    await act('h')
    const thumb = p.locator('.split-slider .thumb')
    const rect = await thumb.boundingBox()
    assert(rect && Math.abs(rect.x + rect.width / 2 - 640) < 2)
    await p.mouse.move(640, rect.y + rect.height / 2)
    await p.mouse.down()
    await p.mouse.move(870, rect.y + 8, { steps: 8 })
    await p.mouse.up()
    assert(
      await p.evaluate(() => window.cometStudy.settings.divider > 0.64),
      'Drag did not move the split',
    )
    await button('Swap sides').click()
    await expect(menu('Left rendering')).toHaveValue('C')
    await act('s')
    for (const fov of [72, 12, 2]) {
      await button(fov + '°').click()
      await snap('zoom-' + fov)
      assert.equal(await p.evaluate(() => window.cometStudy.view.fov), fov)
    }
    await button('Phase A reference').click()
    const dialog = p.getByRole('dialog', { name: 'Phase A reference' })
    await expect(dialog.getByRole('img')).toBeVisible()
    await button('Match reference').click()
    await expect(button('32°')).toHaveAttribute('aria-pressed', 'true')
    await act('h')
    assert.equal(await rgb(await snap('reference-return'), c), 0)
    // End inside a second, where a paused clock could leave the prior frame
    // on the sky even though the HUD shows the exact requested UTC.
    await p.evaluate(() => {
      window.cometStudy.setRate(10)
      window.cometStudy.seek(19_850)
    })
    const direct = await snap('direct-H1')
    await act('r')
    await p.waitForFunction(() => !window.cometStudy.replaying)
    assert.equal(await p.evaluate(() => window.cometStudy.elapsedMs), 19_850)
    assert.equal(
      await rgb(direct, await snap('replayed-H1')),
      0,
      'Replay did not redraw its endpoint',
    )
    await act('h')
  }
  await load('N3')
  await act('s')
  await button('Sky controls').click()
  const hold = p.getByLabel('Hold comet at N3')
  const height = p.locator('dt').filter({ hasText: 'Head altitude' }).locator('+ dd')
  await hold.check()
  await button('Jump to N4').click()
  await expect(height).toHaveText('14.61°')
  await hold.uncheck()
  await expect(height).toHaveText('10.65°')
  await button('Jump to N3').click()
  const twilight = await snap('twilight')
  await p.getByLabel('Sunlight').uncheck()
  assert((await rgb(twilight, await snap('sun-off'), 0, 630)) > 0)
  await p.getByLabel('Sunlight').check()
  await p.getByLabel('Moonlight').uncheck()
  assert.equal(await p.evaluate(() => window.cometStudy.moonlight), false)
  await p.getByLabel('Moonlight').check()
  await menu('Terrain').selectOption('mountain-valley')
  await settle()
  const cloudsReady = async () => {
    await p.waitForFunction(() => !window.cometStudy.clouds.pending)
    await settle()
    assert.equal(await p.evaluate(() => window.cometStudy.clouds.error), '')
  }
  await menu('Clouds').selectOption('scattered')
  await cloudsReady()
  await snap('scattered')
  await button('Clear at head').click()
  await cloudsReady()
  await expect(button('Remove gap')).toBeEnabled()
  await snap('clearing')
  await button('Remove gap').click()
  await cloudsReady()
  await expect(button('Clear at head')).toBeEnabled()
  await menu('Clouds').selectOption('off')
  await cloudsReady()
  await expect(button('Split')).toHaveAttribute('aria-pressed', 'true')
  assert.equal(await p.evaluate(() => window.cometStudy.utcMs), Date.parse(references.N3.utc))
  await button('Close panel').click()
  await act('s')
  await load('M2')
  await button('2°').click()
  await p.evaluate(() => {
    window.cometStudy.view.altitude += 6
  })
  await act('h')
  const fan = await snap('tail-offscreen-head')
  await act('o')
  assert(
    (await rgb(fan, await snap('same-crop-sky'))) > 0,
    'Cropping the head dropped the entire fan',
  )
  await act('c')
  await act('h')
  await load('M3')
  await button('Jump to M4').click()
  await expect(menu('Scene')).toHaveValue('M4')
  await expect(button('Center head')).toBeDisabled()
  const at = await p.evaluate(() => window.cometStudy.utcMs)
  assert.equal(at, Date.parse(references.M4.utc))
  await button('Jump to M3').click()
  await expect(button('Center head')).toBeEnabled()
  await act('h')
  const restored = await snap('rewind-M3')
  await act('h')
  await button('Jump to M4').click()
  await button('Jump to M3').click()
  await act('h')
  assert.equal(await rgb(restored, await snap('direct-M3')), 0)
  await act('h')
}
try {
  await review()
  assert.deepEqual(faults, [])
  report.completed = true
  console.log(
    values['environment-only']
      ? 'Integrated twilight, readings, reference environments, clouds, terrain and replay checked.'
      : values['dust-only']
        ? 'Refined Hybrid II, after-setting dust, historical comparisons and replay checked.'
        : 'Historical dust, cold seeks, evolution, activity graph, both holds, dates, sites, Follow, replay, Phase B, split, environment and reference checked.',
    folder,
  )
} finally {
  await writeFile(join(folder, 'review.json'), JSON.stringify(report, null, 2) + '\n')
  await browser.close()
}
