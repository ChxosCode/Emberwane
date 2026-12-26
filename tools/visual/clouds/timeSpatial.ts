// Keep capture jobs and other timing tools idle during this measurement.
import assert from 'node:assert/strict'
import { mkdir, writeFile } from 'node:fs/promises'
import { dirname, join, resolve } from 'node:path'
import { parseArgs } from 'node:util'
import { chromium } from '@playwright/test'
import { chromiumOptions, measureTrial, openStudy, select } from './playbackTrial.ts'
import { spatialLabel } from './spatial.ts'
import {
  aggregate,
  profiles,
  repeated,
  scenes,
  trialOrder,
  verifySpatial,
  type Profile,
  type Run,
  type SpatialTimingResult,
} from './spatialTiming.ts'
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
url.search = '?phase=c544a'
const dpr = Number(values.dpr)
const repeats = values.repeats === undefined ? null : Number(values.repeats)
const ids = values.scenes?.split(',') ?? scenes
const selected = values.profiles?.split(',') as Profile[] | undefined
assert(
  values.out &&
    [1, 2].includes(dpr) &&
    ids.length === new Set(ids).size &&
    ids.every((id) => /^CL(0[1-9]|[12][0-9]|3[0-5])$/.test(id) && id !== 'CL12') &&
    (repeats === null || (Number.isInteger(repeats) && repeats >= 1 && repeats <= 8)),
  'Use --out <new folder> [--dpr 1|2] [--scenes CL03,CL24] [--profiles <list>] [--repeats 1…8] [--bytes]',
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
const edition = 'C.5.4.4a'

function report(results: SpatialTimingResult[], timer: boolean) {
  const fmt = (v?: number) => (v === undefined ? '—' : v.toFixed(2))
  const paired = (v: ReturnType<typeof variation>) =>
    v
      ? fmt(v.median) + ' [' + fmt(v.low) + ', ' + fmt(v.high) + ']' + (v.inconclusive ? ' *' : '')
      : '—'
  const table = (
    title: string,
    cols: string,
    rows: string[][],
  ) => `<div role="region" tabindex="0" aria-label="${title}"><table><caption>${title}</caption>
    <thead><tr>${cols
      .split('|')
      .map((k) => '<th scope="col">' + k + '</th>')
      .join('')}</tr></thead>
    <tbody>${rows.map(([id, ...r]) => '<tr><th scope="row">' + id + '</th>' + r.map((v) => '<td>' + v + '</td>').join('') + '</tr>').join('')}</tbody></table></div>`
  const live: string[][] = [],
    warm: string[][] = []
  const used = new Set<Profile>()
  for (const s of results) {
    for (const c of s.comparisons) {
      used.add(c.name)
      const trials = s.rounds.flat().filter((t) => t.trial === c.name)
      const cadence = trials.flatMap((t) => t.pacing?.cadence?.p95 ?? [])
      const { solo, split, warm: passes } = trials[0]!
      const width = solo.widths[0]!
      live.push([
        s.id,
        c.name,
        String(trials.length),
        paired(c.added),
        paired(c.controlDifference),
        paired(c.p95Difference),
        fmt(cadence.length ? Math.max(...cadence) : undefined),
      ])
      warm.push([
        s.id,
        c.name,
        width + ' × ' + (width * 5) / 8,
        solo.diffuseFormat,
        fmt(passes?.volume.median),
        fmt(passes?.composite.median),
        String(solo.noiseBytes),
        fmt(solo.bytes / 2 ** 20),
        fmt(split ? split.bytes / 2 ** 20 : undefined),
      ])
    }
  }
  return `<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>${edition} · Spatial timing</title>
<style>:root{color-scheme:dark;background:#101113;color:#eef0f1;font:15px/1.5 system-ui}main{margin:auto;max-width:1120px;padding:12px}p{max-width:85ch}div{overflow:auto;margin-block:18px}table{border-collapse:collapse;white-space:nowrap;font-variant-numeric:tabular-nums}td,th{text-align:right;padding:6px 10px;border-bottom:1px solid #434549}caption,th:first-child,td:nth-child(2){text-align:left}caption{font-weight:600;font-size:18px}a{color:#b3e3ff}</style>
<main><h1>${edition} · Spatial reconstruction · ${dpr}×</h1>
<a href="results.json">Raw draws, GPU queries, configurations and memory</a>
<p>Configuration B uses Combined sampling up to 64 steps at a 350 m target. Control uses 512 px Screen and Linear. Each trial shares the same viewing direction, sky and UTC interval as its paired Clear and Control. Meteor windows span two seconds. Other runs span half a second.</p>
${timer ? '' : '<p>GPU timers unavailable. Only frame pacing and memory were measured.</p>'}
<details><summary>Treatments</summary>${[...used].map((k) => '<p><b>' + k + '</b> · ' + spatialLabel(profiles[k]) + '</p>').join('')}</details>
<p>GPU milliseconds per frame, median [minimum, maximum] across matched rounds. Negative differences favor the trial. * marks fewer than three pairs or a range as large as the effect. P95 compares whole-frame percentiles. The gap is the worst p95 draw interval from independent untimed playback.</p>
${table('Live playback', 'Scene|Trial|Rounds|Above Clear|Δ vs Control|P95 above Clear|Gap (ms)', live)}
<p>Independent first-round stage medians in milliseconds. Never sum these columns. Texture estimates exclude shared optical tables and driver overhead.</p>
${table('Paused rendering and storage', 'Scene|Trial|Buffer|Format|Volume|Composite|Noise bytes|Solo MiB|Split MiB', warm)}
</main></html>`
}

await mkdir(dirname(out), { recursive: true })
await mkdir(out)
const browser = await chromium.launch(chromiumOptions)
try {
  const { p, device, errors, warnings } = await openStudy(browser, url, /spatial/i, dpr)
  const results: SpatialTimingResult[] = []
  for (const id of ids) {
    const shot = await select(p, id)
    const rounds: Run[][] = []
    const count = repeats ?? (repeated.has(id) ? 4 : 1)
    for (let n = 0; n < count; n++) {
      const runs: Run[] = []
      for (const trial of trialOrder(id, n, selected)) {
        const choice = profiles[trial === 'clear' ? 'control' : trial]
        const pace = trial === 'clear' || trial === 'control' || trial === 'candidate' || !!selected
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
            optView: 'final',
            spatialMode: 'combined',
            spatialView: 'final',
            spatialLeft: choice,
            spatialRight: choice,
          },
          n === 0,
          device.gpuTimer,
          pace,
        )
        assert.deepEqual(errors, [])
        runs.push({ trial, ...row })
        console.log(id, n + 1, trial, row.timed?.gpu?.median.toFixed(2) ?? 'GPU timing unavailable')
      }
      rounds.push(runs)
    }
    const result = { ...shot, rounds, comparisons: aggregate(rounds) }
    verifySpatial(result)
    results.push(result)
    const data = {
      edition,
      device,
      chromium: browser.version(),
      quality: 'standard',
      precision,
      ids,
      profiles,
      selected,
      repeats,
      warnings: [...warnings],
      results,
    }
    await writeFile(join(out, 'results.json'), JSON.stringify(data, null, 2))
  }
  await writeFile(join(out, 'index.html'), report(results, device.gpuTimer))
} finally {
  await browser.close()
}
