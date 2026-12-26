// GPU low-cloud integral before display filtering, compared with the same
// field at dense, deterministic CPU midpoints. No screen brightness here.
import assert from 'node:assert/strict'
import { mkdir, writeFile } from 'node:fs/promises'
import { resolve, dirname, join } from 'node:path'
import { parseArgs } from 'node:util'
import { chromium } from '@playwright/test'
import { cloudFrame, interval, opticalDepth } from '../../../src/simulation/clouds/field.ts'
import { sampling } from '../../../src/renderer/clouds/sampling.ts'
import { skyRay } from './weather.ts'
import { withRegions } from './lab.ts'
import { horizons } from './reconstructionEvidence.ts'
import { adaptiveSettings } from './adaptive.ts'
import { timedSamplers } from './reviewSampling.ts'
import type { Weather } from '../../../src/simulation/clouds/weather.ts'
import type { RayPoint } from './marchProbe.ts'
import type { View } from '../../../src/observer/view.ts'
import type { Marcher, Pattern } from '../../../src/renderer/clouds/adaptive.ts'
const { values } = parseArgs({
  options: {
    url: { type: 'string', default: 'http://127.0.0.1:5196/' },
    out: { type: 'string' },
    scenes: { type: 'string' },
  },
})
const url = new URL(values.url)
assert(
  url.protocol === 'http:' &&
    ['127.0.0.1', 'localhost'].includes(url.hostname) &&
    !url.username &&
    !url.password,
)
url.search = '?phase=c542'
assert(values.out, 'Use --out <fresh folder>')
const out = resolve(values.out)
await mkdir(dirname(out), { recursive: true })
await mkdir(out)
type Trial = Parameters<NonNullable<Window['probeMarch']>>[3][number]
const settings = adaptiveSettings()
const trial = (marchLeft: Marcher, patternLeft: Pattern = 'screen', hierarchy = true): Trial => ({
  marchLeft,
  patternLeft,
  hierarchy,
  spacingM: settings.spacingM,
  maxSamples: settings.maxSamples,
})
const cases: Trial[] = [
  ...timedSamplers.map((m) => trial(m)),
  trial('skip', 'screen', false),
  trial('combined', 'screen', false),
  trial('fixed', 'midpoint'),
  trial('fixed', 'direction'),
  trial('fixed', 'world'),
  trial('combined', 'midpoint'),
  trial('combined', 'direction'),
  trial('combined', 'world'),
  ...[18, 36, 48, 96].map((maxSamples) => ({ ...trial('combined'), maxSamples })),
]
const defaultScenes = [
  'CL02',
  'CL03',
  'CL04',
  'CL06',
  'CL11',
  'CL15',
  'CL18',
  'CL21',
  'CL22',
  'CL24',
  'CL25',
  'CL26',
  'CL27',
  'CL30',
  'CL31',
  'CL32',
  'CL33',
  'CL34',
  'CL35',
]
const ids = values.scenes?.split(',') ?? defaultScenes
assert(ids.every((id) => defaultScenes.includes(id)))
const mean = (xs: number[]) => xs.reduce((s, v) => s + v, 0) / xs.length
const maximum = (xs: number[]) => Math.max(...xs)
function directions(id: string, view: View) {
  const crop = horizons[id] ?? { x: 0, y: 0, width: 1280, height: 640 }
  const points: RayPoint[] = []
  for (let i = 0; i < 16; i++)
    for (let j = 0; j < 96; j++) {
      // Actual Standard framebuffer centers nearest the grid. WebGL y points up.
      const x = Math.floor((crop.x + (crop.width * (j + 0.5)) / 96) / 2.5)
      const y = 319 - Math.floor((crop.y + (crop.height * (i + 0.5)) / 16) / 2.5)
      const ray = skyRay(view, (x + 0.5) / 256 - 1, (y + 0.5) / 160 - 1, 1.6)
      if (ray.y > 0) points.push({ ...ray, pixel: y * 4096 + x })
    }
  return { points, crop }
}
const browser = await chromium.launch({
  args: [
    '--enable-gpu',
    ...(process.platform === 'darwin' ? ['--use-gl=angle', '--use-angle=metal'] : []),
  ],
})
try {
  const p = await browser.newPage({
    viewport: { width: 1280, height: 800 },
    reducedMotion: 'reduce',
  })
  const errors: string[] = []
  p.on('pageerror', (e) => errors.push(e.message))
  p.on('console', (m) => {
    if (m.type() === 'error') errors.push(m.text())
  })
  await p.goto(url.href)
  await p.waitForFunction(
    () => window.cloudStudy?.error || (window.cloudStudy?.ready && !!window.probeMarch),
  )
  assert.deepEqual(errors, [])
  assert.equal(await p.evaluate(() => window.cloudStudy.error), '')
  await p.evaluate(() => {
    const s = window.cloudStudy
    if (s.playing) s.toggle()
  })
  async function run(w: Weather, at: number, points: RayPoint[], trials: Trial[], slab = false) {
    const readings = await p.evaluate(
      ({ w, at, points, trials, slab }) => window.probeMarch!(w, at, points, trials, slab),
      { w, at, points, trials, slab },
    )
    assert.deepEqual(errors, [])
    return readings.map((b, k) => {
      const t = trials[k]!,
        q = sampling[t.quality ?? 'standard']
      const limit = ['skip', 'fixed'].includes(t.marchLeft) ? q.steps : t.maxSamples
      return points.map((_, i) => {
        const a = i * 4,
          z = a + 4 * points.length
        assert.equal(b[z + 3], 255, 'Missing probe output')
        assert.equal(b[z + 1], 0, 'Skipped nonempty span')
        const count = b[a + 2]!,
          lights = b[a + 3]! & 127
        assert(
          count <= limit && lights <= Math.ceil(q.steps / q.group),
          'Sampling or lighting budget exceeded',
        )
        return {
          T: (b[a]! * 256 + b[a + 1]!) / 65535,
          count,
          lights,
          capped: b[a + 3]! >= 128,
          checked: b[z]!,
        }
      })
    })
  }
  async function scene(id: string) {
    return p.evaluate(async (id) => {
      const s = window.cloudStudy
      await s.select(id)
      if (!s.ready || s.scene.id !== id) throw Error(s.error || id)
      s.resetView()
      s.seek(s.scene.peakMs)
      await s.settle()
      const field = s.settings.field!
      return {
        at: s.utcMs,
        view: { ...s.view },
        w: {
          ...field,
          morphology: {
            version: 1 as const,
            generator: id === 'CL03' ? ('sculpted' as const) : ('specialized' as const),
            ...s.settings.structure,
          },
        },
      }
    }, id)
  }
  // All candidates must integrate a constant medium once over the whole
  // curved path, including budgets that don't divide the light groups.
  const { w: original, at: epoch, view } = await scene('CL02')
  const slab = { ...original, low: { ...original.low, depth: 0.22 } }
  const slabPoints = directions('CL02', view).points.slice(0, 64)
  // Grazing rays can have a final, partial light group. Check them at
  // every quality and cap, including caps below Fine's native count.
  for (let i = 0; i <= 32; i++) {
    const up = i / 320
    slabPoints.push({ x: Math.sqrt(1 - up * up), y: up, z: 0, pixel: i })
  }
  const targets = slabPoints.map((r) => {
    const { start, end } = interval(cloudFrame(slab, epoch).low, r.y)
    return Math.exp((-(end - start) * slab.low.depth) / slab.low.thickness)
  })
  const budgets: Trial[] = []
  for (const quality of ['light', 'standard', 'fine'] as const)
    for (const m of timedSamplers)
      for (const maxSamples of [18, 37, 64, 96])
        budgets.push({ ...trial(m), quality, maxSamples, spacingM: 100 })
  const slabError = maximum(
    (await run(slab, epoch, slabPoints, budgets, true)).flatMap((row) =>
      row.map((v, i) => Math.abs(v.T - targets[i]!)),
    ),
  )
  assert(slabError < 0.00015, 'Uniform slab integral ' + slabError)
  const results = []
  for (const id of ids) {
    const { w, at, view } = await scene(id),
      { points, crop } = directions(id, view)
    const frame = cloudFrame(w, at).low
    const readings = await run(w, at, points, cases)
    const reference = points.map((ray) => Math.exp(-opticalDepth(frame, ray, Infinity, 2560)))
    const convergence = points.map((r, i) =>
      Math.abs(reference[i]! - Math.exp(-opticalDepth(frame, r, Infinity, 640))),
    )
    const rows = readings.map((values, k) => {
      const t = cases[k]!
      if (t.marchLeft === 'skip')
        assert.deepEqual(
          values.map((v) => v.T),
          readings[0]!.map((v) => v.T),
          id + ' unsafe skip',
        )
      const err = values.map((v, i) => Math.abs(v.T - reference[i]!)).sort((a, b) => a - b)
      return {
        ...t,
        transmission16: values.map((v) => Math.round(v.T * 65535)),
        mae: mean(err),
        p95: err[Math.ceil(err.length * 0.95) - 1],
        maxError: maximum(err),
        samples: mean(values.map((v) => v.count)),
        groups: mean(values.map((v) => v.lights)),
        budgetLimited: values.filter((v) => v.capped).length,
        missed: values.filter((v, i) => v.T > 0.95 && reference[i]! < 0.5).length,
        blocked: values.filter((v, i) => v.T < 0.5 && reference[i]! > 0.95).length,
        emptySpans: values.reduce((a, b) => a + b.checked, 0),
      }
    })
    results.push({
      id,
      at,
      w,
      view,
      crop,
      rays: points.length,
      pixels: points.map((p) => p.pixel),
      reference,
      convergence: { mae: mean(convergence), max: maximum(convergence) },
      rows,
    })
    console.log(
      id,
      'MAE pp',
      rows
        .slice(0, 5)
        .map((r) => (r.mae * 100).toFixed(3))
        .join(' / '),
      'samples',
      rows
        .slice(0, 5)
        .map((r) => r.samples.toFixed(1))
        .join(' / '),
    )
  }
  // Wind, shear, eight overlapping edits and every generator. Vary the
  // direction and the stratum offsets without involving display filtering.
  const stress = []
  for (const generator of ['original', 'sculpted', 'cellular', 'specialized'] as const) {
    const { morphology, ...base } = original
    const w = withRegions(
      generator === 'original'
        ? base
        : {
            ...base,
            morphology: { ...morphology, generator, low: { ...morphology.low, shear: 1 } },
          },
      view,
      epoch,
      8,
    )
    for (const dt of [0, 50000, -100000]) {
      const points = directions('CL02', { ...view, altitude: 38, fov: 80 }).points
      const data = await run(w, epoch + dt, points, [
        trial('fixed'),
        trial('skip'),
        trial('skip', 'screen', false),
        trial('combined'),
      ])
      for (const row of data.slice(1, 3))
        assert.deepEqual(
          row.map((v) => v.T),
          data[0]!.map((v) => v.T),
        )
      stress.push({
        generator,
        dt,
        rays: points.length,
        emptySpans: data[1]!.reduce((a, b) => a + b.checked, 0),
      })
    }
  }
  const report = { slabError, slabCases: slabPoints.length * budgets.length, results, stress }
  await writeFile(join(out, 'results.json'), JSON.stringify(report, null, 2))
  const content = results.flatMap((s) =>
    s.rows.map((row, i) => {
      const label =
        row.marchLeft +
        (row.hierarchy ? '' : ' · analytical bounds') +
        (row.maxSamples !== settings.maxSamples ? ' · cap ' + row.maxSamples : '')
      const cols = [
        s.id,
        label,
        row.patternLeft,
        String(s.rays),
        (100 * row.mae).toFixed(3),
        (100 * row.p95!).toFixed(2),
        row.samples.toFixed(1),
        row.groups.toFixed(2),
        String(row.missed),
        String(row.blocked),
        String(row.budgetLimited),
      ]
      return (
        '<tr' +
        (i === 0 ? ' class="start"' : '') +
        '>' +
        cols.map((x) => '<td>' + x + '</td>').join('') +
        '</tr>'
      )
    }),
  )
  const html = `<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
 <title>Transmission accuracy · C.5.4.2</title><style>:root{color-scheme:dark;background:#101113;color:#f3f4f5;font:15px/1.5 system-ui}body{max-width:1140px;margin:auto;padding:24px}p{max-width:86ch;color:#cacccd}a{color:inherit}div{overflow:auto;max-height:72vh}table{border-collapse:collapse;white-space:nowrap;font-variant-numeric:tabular-nums;width:100%}th,td{text-align:right;padding:6px 9px}th{position:sticky;top:0;background:#26272c}td:nth-child(-n+3),th:nth-child(-n+3){text-align:left}tr.start{border-top:1px solid #6b6f75}tr:hover{background:#26272c}</style>
 <h1>Low cloud transmission</h1><a href="results.json">Raw results and weather</a>
 <p>Standard GPU sampler compared with 2,560 CPU midpoints on each ray before filtering. Mean absolute and 95th percentile errors are in percentage points. Counts show average full density samples and occupied lighting groups. The cost of preliminary tests is separate.</p>
 <p>Missed counts rays over 95% clear when the reference transmits under 50%. Blocked is the reverse. Capped counts rays that requested more precision than available. The default limit is 64. Fixed and Skip keep the original intervals.</p>
 <div><table><thead><tr>${['Scene', 'Method', 'Pattern', 'Rays', 'Mean', '95th', 'Samples', 'Groups', 'Missed', 'Blocked', 'Capped'].map((x) => '<th>' + x + '</th>').join('')}</tr></thead><tbody>${content.join('')}</tbody></table></div></html>`
  await writeFile(join(out, 'index.html'), html)
  console.log('Slab', report.slabCases, slabError, 'edited skies', stress.length)
} finally {
  await browser.close()
}
