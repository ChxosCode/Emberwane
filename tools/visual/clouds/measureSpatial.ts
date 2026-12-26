// Measure the diffuse transmission signal *after* the spatial filter. The
// sharp-source beam and separate meteor worker are not sampled here.
import assert from 'node:assert/strict'
import { mkdir, writeFile } from 'node:fs/promises'
import { dirname, resolve, join } from 'node:path'
import { parseArgs } from 'node:util'
import { chromium, type Page } from '@playwright/test'
import { cloudFrame, cloudTransmission } from '../../../src/simulation/clouds/field.ts'
import { resolveField } from './morphology.ts'
import { selectShot } from './captureReview.ts'
import { chromiumOptions, openStudy } from './playbackTrial.ts'
import { profiles, type Profile } from './spatialTiming.ts'
import {
  crops,
  probePixels,
  scoreTransmission,
  mean,
  halfCode,
  columns,
  rows,
} from './spatialTransmission.ts'

const { values } = parseArgs({
  options: {
    url: { type: 'string', default: 'http://127.0.0.1:5196/' },
    out: { type: 'string' },
    scenes: { type: 'string' },
    profiles: { type: 'string' },
  },
})
const url = new URL(values.url)
assert(
  url.protocol === 'http:' &&
    ['localhost', '127.0.0.1'].includes(url.hostname) &&
    !url.username &&
    !url.password,
)
url.search = '?phase=c544a'
assert(values.out, 'Use --out <new folder> [--scenes CL24,CL31] [--profiles control,candidate]')
const out = resolve(values.out)
const ids = values.scenes?.split(',') ?? Object.keys(crops)
const choices = (values.profiles?.split(',') ?? [
  'control',
  'candidate',
  'linear384',
  'width448',
  'width384',
  'width320',
  'angular384',
  'blue',
  'blue75',
  'midpoint',
  'direction',
  'adaptive',
  'edge',
  'refine',
]) as Profile[]
assert(ids.every((id) => Object.hasOwn(crops, id)) && new Set(ids).size === ids.length)
assert(choices.every((k) => Object.hasOwn(profiles, k)) && new Set(choices).size === choices.length)
export type TransmissionStudy = Awaited<ReturnType<typeof readScene>>
async function readScene(p: Page, id: string) {
  const crop = crops[id]!
  const shot = await selectShot(p, id, true)
  const { settings, top, center } = await p.evaluate(() => {
    const { settings, terrain } = window.cloudStudy
    if (!terrain?.columns || terrain.projection === 'valley')
      throw Error('Expected panoramic horizon mask')
    return { settings, top: Array.from(terrain.columns.top), center: terrain.centerAzimuthDeg ?? 0 }
  })
  const weather = resolveField(settings, 'left')
  const frame = cloudFrame(weather, shot.utcMs)
  const points = probePixels(shot.view, crop, top, center)
  assert(points.length > 0, 'No open sky in ' + id)
  const pixels = points.map((a) => a.pixel)
  const estimate = (steps: number) =>
    points.map(({ ray }) => cloudTransmission(frame, ray, Infinity, steps))
  const reference = estimate(1280),
    comparison = estimate(640)
  const convergence = reference.map((r, i) => 100 * Math.abs(r - comparison[i]!))
  const convergencePP = mean(convergence)
  const rows = []
  for (const profile of choices) {
    const choice = profiles[profile]
    const actual = await p.evaluate(async (choice) => {
      const s = window.cloudStudy,
        cfg = s.settings
      Object.assign(cfg, { spatialLeft: choice, spatialMode: 'combined', spatialView: 'rendered' })
      await s.settle()
      const r = window.cloudResources!()
      if (
        !s.ready ||
        s.playing ||
        document.hidden ||
        cfg.split ||
        cfg.method !== 'B' ||
        cfg.maxSamples !== 64 ||
        cfg.spacingM !== 350 ||
        cfg.quality !== 'standard' ||
        cfg.spatialView !== 'rendered' ||
        cfg.frozen ||
        cfg.isolation !== 'both' ||
        cfg.precision !== 'auto' ||
        r.targets !== 1 ||
        r.widths[0] !== choice.width
      )
        throw Error(s.error || 'Unexpected transmission settings')
      return {
        utcMs: s.utcMs,
        id: s.scene.id,
        view: { ...s.view },
        settings: cfg,
        format: r.diffuseFormat,
      }
    }, choice)
    assert.equal(actual.utcMs, shot.utcMs)
    assert.equal(actual.id, id)
    assert.deepEqual(actual.view, shot.view)
    assert.deepEqual(actual.settings.spatialLeft, choice)
    assert.deepEqual(resolveField(actual.settings, 'left'), weather)
    const png = await p.screenshot({ clip: crop })
    const codes = await p.evaluate(
      async ({ crop, pixels, data }) => {
        const img = new Image()
        img.src = 'data:image/png;base64,' + data
        await img.decode()
        if (img.naturalWidth !== crop.width || img.naturalHeight !== crop.height)
          throw Error('Unexpected diagnostic scale')
        const ctx = new OffscreenCanvas(crop.width, crop.height).getContext('2d')!
        ctx.drawImage(img, 0, 0)
        const rgba = ctx.getImageData(0, 0, crop.width, crop.height).data
        return pixels.map((k) => {
          const i = 4 * ((Math.floor(k / 1280) - crop.y) * crop.width + (k % 1280) - crop.x)
          if (rgba[i] !== rgba[i + 1] || rgba[i] !== rgba[i + 2] || rgba[i + 3] !== 255)
            throw Error('Non-grayscale diagnostic at display pixel ' + k)
          return rgba[i]!
        })
      },
      { crop, pixels, data: png.toString('base64') },
    )
    rows.push({
      profile,
      choice,
      format: actual.format,
      codes,
      ...scoreTransmission(codes, reference, comparison),
    })
  }
  console.log(id, points.length, 'rays · MAE pp', rows.map((x) => x.maePP.toFixed(2)).join(' / '))
  return {
    id,
    crop,
    utcMs: shot.utcMs,
    view: shot.view,
    weather,
    rays: pixels.length,
    pixels,
    reference,
    comparison,
    convergencePP,
    maxConvergencePP: Math.max(...convergence),
    rows,
  }
}
await mkdir(dirname(out), { recursive: true })
await mkdir(out)
const browser = await chromium.launch(chromiumOptions)
try {
  const { p, errors, warnings, device } = await openStudy(browser, url, /spatial/i, 1)
  const results = []
  for (const id of ids) {
    results.push(await readScene(p, id))
    assert.deepEqual(errors, [])
  }
  const rays = results.reduce((s, r) => s + r.rays, 0)
  const report = {
    edition: 'C.5.4.4a',
    device,
    version: browser.version(),
    quality: 'standard',
    maxSamples: 64,
    spacingM: 350,
    columns,
    rows,
    steps: 1280,
    checkSteps: 640,
    rays,
    choices,
    halfCodePP: 100 * halfCode,
    warnings: [...warnings],
    results,
  }
  await writeFile(join(out, 'results.json'), JSON.stringify(report))
  const table = results
    .map((s) =>
      s.rows
        .map((r) => {
          const cells = [
            s.id,
            r.profile,
            s.rays,
            r.maePP.toFixed(3),
            r.p95PP.toFixed(3),
            r.falseClear,
            r.falseBlocked,
            r.uncertain,
            s.convergencePP.toFixed(4),
            s.maxConvergencePP.toFixed(3),
          ]
          return '<tr>' + cells.map((x) => '<td>' + x + '</td>').join('') + '</tr>'
        })
        .join(''),
    )
    .join('')
  const html = `<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
 <title>Reconstructed transmission · C.5.4.4a</title><style>:root{color-scheme:dark;background:#101113;color:#f3f4f5;font:15px/1.5 system-ui}body{max-width:1140px;margin:auto;padding:24px}p{max-width:86ch;color:#cacccd}a{color:inherit}div{overflow:auto;max-height:72vh}table{border-collapse:collapse;white-space:nowrap;font-variant-numeric:tabular-nums;width:100%}th,td{text-align:right;padding:6px 9px}th{position:sticky;top:0;background:#26272c}td:nth-child(-n+2),th:nth-child(-n+2){text-align:left}tr:hover{background:#26272c}</style>
 <main><h1>Reconstructed transmission</h1><a href="results.json">Raw display codes, CPU estimates and sky settings</a>
 <p>${rays.toLocaleString('en-US')} sky rays across ${results.length} crops. Each 40 × 20 grid uses jittered pixel centers shared by all profiles. Samples within 0.35° of the nearby terrain were excluded. CL24 covers the main towers. Pixel addresses count from top left, row × 1280 + column.</p>
 <p>The 8-bit rendered transmission map uses the active reconstruction and both layers. Compare to a CPU point ray at 1,280 low-cloud midpoints plus the high sheet. Narrow boundaries naturally differ from filtered edges. These crops do not estimate meteor visibility.</p>
 <p>Mean and p95 are absolute errors in percentage points. The last two columns compare the CPU estimate with 640 low steps. Half a display code is ${(100 * halfCode).toFixed(3)} pp. Interpret small changes within this scale cautiously.</p>
 <p>False clear means display above 95% and CPU below 50%. False blocked reverses those thresholds. A crossing that fails either threshold after allowing half a display code and the local CPU disagreement counts only as uncertain.</p>
 <div tabindex="0" role="region" aria-label="Transmission results"><table><thead><tr>${['Scene', 'Profile', 'Rays', 'Mean', 'p95', 'False clear', 'False blocked', 'Uncertain', 'CPU mean Δ', 'CPU max Δ'].map((x) => '<th scope="col">' + x + '</th>').join('')}</tr></thead><tbody>${table}</tbody></table></div></main></html>`
  await writeFile(join(out, 'index.html'), html)
  console.log('Reconstructed transmission', rays, 'rays', choices.length, 'profiles')
} finally {
  await browser.close()
}
