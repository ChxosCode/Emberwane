// Run alone. Clear, control and each challenger share one camera, weather
// field and UTC interval per round. No image capture during playback.
import assert from 'node:assert/strict'
import { mkdir, writeFile } from 'node:fs/promises'
import { dirname, join, resolve } from 'node:path'
import { parseArgs } from 'node:util'
import { chromium } from '@playwright/test'
import { chromiumOptions, measureTrial, openStudy, select, type Shot } from './playbackTrial.ts'
import {
  aggregate,
  profiles,
  repeated,
  scenes,
  trialOrder,
  type Trial,
} from './optimizationTiming.ts'
import { optimizationLabel } from './optimization.ts'
import type { variation } from './reconstructionTiming.ts'

const { values } = parseArgs({
  options: {
    url: { type: 'string', default: 'http://127.0.0.1:5196/' },
    out: { type: 'string' },
    dpr: { type: 'string', default: '1' },
    scenes: { type: 'string' },
    profiles: { type: 'string' },
    repeats: { type: 'string' },
    bytes: { type: 'boolean' },
  },
})
const url = new URL(values.url)
assert(
  url.protocol === 'http:' &&
    ['localhost', '127.0.0.1'].includes(url.hostname) &&
    !url.password &&
    !url.username,
  'Use a loopback study URL',
)
url.search = '?phase=c543'
const dpr = Number(values.dpr)
const repeats = values.repeats === undefined ? null : Number(values.repeats)
const ids = values.scenes?.split(',') ?? scenes
const selected = values.profiles?.split(',') as Trial[] | undefined
assert(
  values.out &&
    [1, 2].includes(dpr) &&
    ids.every((id) => /^CL(0[1-9]|[12][0-9]|3[0-5])$/.test(id) && id !== 'CL12') &&
    ids.length === new Set(ids).size &&
    (repeats === null || (Number.isInteger(repeats) && repeats > 0 && repeats <= 9)),
  'Use --out <new folder> [--dpr 1|2] [--scenes CL03,CL23] [--profiles <list>] [--repeats 1…9] [--bytes]',
)
if (selected)
  assert(
    selected.length === new Set(selected).size && selected.every((t) => Object.hasOwn(profiles, t)),
    'Choose unique profiles from ' +
      Object.keys(profiles).join(', ') +
      '. Clear and control always run.',
  )
const out = resolve(values.out)
const precision = values.bytes ? 'byte' : 'auto'
const edition = 'C.5.4.3'

type Run = Awaited<ReturnType<typeof measureTrial>> & { trial: Trial }
export type OptimizationTimingResult = Shot & {
  rounds: Run[][]
  comparisons: ReturnType<typeof aggregate>
}

function report(results: OptimizationTimingResult[], timer: boolean) {
  const ms = (n?: number) => (n === undefined ? '—' : n.toFixed(2))
  const paired = (v: ReturnType<typeof variation>) =>
    v
      ? ms(v.median) + ' [' + ms(v.low) + ', ' + ms(v.high) + ']' + (v.inconclusive ? ' *' : '')
      : '—'
  const row = (cells: string[]) =>
    '<tr>' + cells.map((s) => '<td>' + s + '</td>').join('') + '</tr>'
  const live = [],
    paused = []
  const used = new Set<Exclude<Trial, 'clear'>>()
  for (const scene of results) {
    for (const c of scene.comparisons) {
      used.add(c.name)
      const trials = scene.rounds.flat().filter((t) => t.trial === c.name)
      const { warm, rebuilt, solo, split } = trials[0]!
      const cadence = trials.flatMap((r) => r.pacing?.cadence?.p95 ?? [])
      live.push(
        row([
          scene.id,
          c.name,
          String(trials.length),
          paired(c.added),
          paired(c.p95Difference),
          paired(c.controlDifference),
          ms(cadence.length ? Math.max(...cadence) : undefined),
        ]),
      )
      paused.push(
        row([
          scene.id,
          c.name,
          solo.diffuseFormat,
          solo.atlas,
          ms(warm?.volume.median),
          ms(warm?.composite.median),
          ms(rebuilt?.field?.median),
          ms(rebuilt?.volume.median),
          ms(solo.bytes / 2 ** 20),
          ms(split ? split.bytes / 2 ** 20 : undefined),
        ]),
      )
    }
  }
  return `<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>${edition} · Illumination timings</title>
<style>:root{color-scheme:dark;background:#101113;color:#eef0f1;font:15px/1.5 system-ui}main{margin:auto;max-width:1180px}table{border-collapse:collapse;white-space:nowrap;font-variant-numeric:tabular-nums}td,th{padding:7px;text-align:right;border-bottom:1px solid #434549}td:nth-child(2){text-align:left}a{color:inherit}div{overflow:auto}p{max-width:84ch}</style>
<main><h1>${edition} · Illumination · ${dpr}× pixel ratio</h1>
<a href="results.json">Raw windows, GPU queries, device and settings</a>
<p>Standard quality · Linear reconstruction · 64 maximum samples · 350 m target. Each treatment uses the same scene, point of view and playback interval. CL06 and CL22 span two seconds across the meteor peaks. Other scenes span half a second.</p>
${timer ? '' : '<p>GPU timing unavailable. Only pacing and memory were measured.</p>'}
<details><summary>Compared treatments</summary>${[...used].map((k) => '<p><b>' + k + '</b> · ' + optimizationLabel(profiles[k]) + '</p>').join('')}</details>
<h2>Matched live playback</h2>
<p>GPU milliseconds per frame. Added and p95 difference compare whole sky percentiles against Clear. The control column compares medians against the C.5.4.2 control in this run. Negative values favor the trial.</p>
<p>Each difference shows the paired median [minimum, maximum]. * indicates fewer than three pairs or a range as large as the effect. A dash indicates an unavailable or inapplicable measurement. Gap is the worst p95 submission interval in separate untimed runs.</p>
<div><table><thead><tr><th>Scene</th><th>Trial</th><th>Rounds</th><th>Added</th><th>p95 difference</th><th>Trial − control</th><th>Gap (ms)</th></tr></thead><tbody>${live.join('')}</tbody></table></div>
<h2>Paused draws and texture estimates</h2>
<p>Independent stage medians in milliseconds from the first round. Rebuilt volume includes a full shadow grid update. Do not sum the columns. Texture memory excludes driver overhead and shared atmosphere tables.</p>
<div><table><thead><tr><th>Scene</th><th>Trial</th><th>Clouds</th><th>Grid</th><th>Warm volume</th><th>Composite</th><th>Grid rebuild</th><th>Rebuilt volume</th><th>Solo MiB</th><th>Split MiB</th></tr></thead><tbody>${paused.join('')}</tbody></table></div>
</main></html>`
}

await mkdir(dirname(out), { recursive: true })
await mkdir(out)
const browser = await chromium.launch(chromiumOptions)
try {
  const { p, device, errors, warnings } = await openStudy(browser, url, /optimization/i, dpr)
  const results: OptimizationTimingResult[] = []
  for (const id of ids) {
    const shot = await select(p, id)
    const rounds: Run[][] = []
    const count = repeats ?? (repeated.has(id) ? 3 : 1)
    for (let n = 0; n < count; n++) {
      const runs: Run[] = []
      for (const trial of trialOrder(id, n, selected, repeats !== null)) {
        const pace = trial === 'clear' || trial === 'control' || trial === 'candidate'
        const choice = trial === 'clear' ? profiles.control : profiles[trial]
        const row = await measureTrial(
          p,
          shot,
          {
            method: trial === 'clear' ? 'off' : 'B',
            precision,
            filterLeft: 'linear',
            filterRight: 'linear',
            maxSamples: 64,
            spacingM: 350,
            samplingDiagnostic: 'final',
            optMode: 'combined',
            optView: 'final',
            optLeft: choice,
            optRight: choice,
          },
          n === 0,
          device.gpuTimer,
          pace,
        )
        assert.deepEqual(errors, [])
        if (trial !== 'clear') {
          // A populated atlas in an Analytical trial or stale occupancy
          // texture in Geometry would invalidate its measured cost.
          const grid = ['hybrid', 'refined'].includes(choice.light)
          if (!grid) assert.equal(row.solo.atlasBytes, 0)
          if (grid && ['CL03', 'CL30'].includes(id)) {
            assert(row.solo.atlasBytes > 0, 'Missing shadow grid')
            if (row.timed) assert(row.timed.rebuilds > 0, 'Missing shadow rebuilds')
          }
          if (choice.sampler !== 'combined') assert.equal(row.solo.boundsBytes, 0)
        }
        runs.push({ trial, ...row })
        console.log(id, n + 1, trial, row.timed?.gpu?.median.toFixed(2) ?? 'GPU timing unavailable')
      }
      rounds.push(runs)
    }
    results.push({ ...shot, rounds, comparisons: aggregate(rounds) })
    await writeFile(
      join(out, 'results.json'),
      JSON.stringify(
        {
          edition,
          device,
          chromium: browser.version(),
          quality: 'standard',
          precision,
          ids,
          profiles,
          selected,
          warnings: [...warnings],
          results,
        },
        null,
        2,
      ),
    )
  }
  await writeFile(join(out, 'index.html'), report(results, device.gpuTimer))
} finally {
  await browser.close()
}
