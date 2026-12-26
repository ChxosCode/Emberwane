// Keep capture jobs and other timing tools idle during this measurement.
import assert from 'node:assert/strict'
import { mkdir, writeFile } from 'node:fs/promises'
import { dirname, join, resolve } from 'node:path'
import { parseArgs } from 'node:util'
import { chromium } from '@playwright/test'
import { chromiumOptions, measureTrial, openStudy, select } from './playbackTrial.ts'
import { labels } from './temporal.ts'
import type { TemporalProfile } from '../../../src/renderer/clouds/temporal.ts'
import {
  aggregate,
  profiles,
  repeated,
  scenes,
  trialOrder,
  verifyTemporal,
  temporal,
  withEligibility,
  type Run,
  type TemporalTimingResult,
} from './temporalTiming.ts'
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
url.search = '?phase=c544b'
const dpr = Number(values.dpr)
const repeats = values.repeats === undefined ? null : Number(values.repeats)
const ids = values.scenes?.split(',') ?? scenes
const selected = values.profiles?.split(',') as TemporalProfile[] | undefined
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
    selected.length === new Set(selected).size && selected.every((t) => profiles.includes(t)),
    'Choose unique profiles from ' + profiles.join(', ') + '. Clear and Linear always run.',
  )
const out = resolve(values.out)
const precision = values.bytes ? 'byte' : 'auto'
const edition = 'C.5.4.4b'

function report(results: TemporalTimingResult[], timer: boolean) {
  const fmt = (v?: number) => (v === undefined ? '—' : v.toFixed(2))
  const paired = (v: ReturnType<typeof variation>) =>
    v
      ? fmt(v.median) + ' [' + fmt(v.low) + ', ' + fmt(v.high) + ']' + (v.inconclusive ? ' *' : '')
      : '—'
  const escape = (s: string) =>
    s.replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;')
  const table = (
    title: string,
    cols: string,
    rows: string[][],
  ) => `<div role="region" tabindex="0" aria-label="${title}"><table><caption>${title}</caption>
    <thead><tr>${cols
      .split('|')
      .map((k) => '<th scope="col">' + k + '</th>')
      .join('')}</tr></thead>
    <tbody>${rows.map(([id, ...r]) => '<tr><th scope="row">' + id + '</th>' + r.map((v) => '<td>' + escape(v) + '</td>').join('') + '</tr>').join('')}</tbody></table></div>`
  const live: string[][] = [],
    reuse: string[][] = []
  for (const scene of results) {
    for (const c of scene.comparisons) {
      const trials = scene.rounds.flat().filter((t) => t.trial === c.name)
      const eligible = trials.flatMap((t) => [
        t.eligibility.pacing,
        ...(t.eligibility.timed ? [t.eligibility.timed] : []),
      ])
      const total = eligible.reduce((sum, r) => sum + r.total, 0)
      const used = eligible.reduce((sum, r) => sum + r.eligible, 0)
      const reasons = new Map<string, number>()
      for (const sample of eligible)
        for (const [reason, n] of Object.entries(sample.reasons))
          reasons.set(reason, (reasons.get(reason) ?? 0) + n)
      const gaps = trials.flatMap((t) => t.pacing?.cadence?.p95 ?? [])
      const gap = gaps.length ? Math.max(...gaps) : undefined
      const { solo } = trials[0]!
      const label = labels[c.name]
      const state = temporal(c.name)
        ? used === 0
          ? 'Fallback only'
          : used === total
            ? 'Eligible'
            : 'Mixed'
        : 'Independent'
      live.push([
        scene.id,
        label,
        state,
        String(trials.length),
        paired(c.whole),
        paired(c.added),
        paired(c.controlDifference),
        paired(c.p95Difference),
        fmt(gap),
      ])
      reuse.push([
        scene.id,
        label,
        solo.diffuseFormat,
        fmt(solo.bytes / 2 ** 20),
        fmt(solo.historyBytes / 2 ** 20),
        used + '/' + total,
        [...reasons].map(([key, n]) => key + ' × ' + n).join(' · '),
      ])
    }
  }
  return `<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>${edition} · Temporal timing</title>
<style>:root{color-scheme:dark;background:#101113;color:#eef0f1;font:15px/1.5 system-ui}main{margin:auto;max-width:1120px;padding:12px}p{max-width:85ch}div{overflow:auto;margin-block:18px}table{border-collapse:collapse;white-space:nowrap;font-variant-numeric:tabular-nums}td,th{text-align:right;padding:6px 10px;border-bottom:1px solid #434549}caption,th:first-child,td:nth-child(2){text-align:left}caption{font-weight:600;font-size:18px}a{color:#b3e3ff}</style>
<main><h1>${edition} · Temporal reconstruction · ${dpr}×</h1>
<a href="results.json">Raw draws, GPU queries, configurations and memory</a>
<p>Fixed camera and normal playback. Clear, 384 px Linear and each trial use matching UTC intervals. Geminid windows span two seconds at the measured peaks. Others span half a second. Every trial has a separate pass for frame pacing without GPU queries.</p>
<p>Detail uses 512 px Linear. Smooth uses 384 px Adaptive. All three history trials start from 384 px Linear with 65% maximum history strength. Weather keeps moving as time advances.</p>
${timer ? '' : '<p>GPU timing unavailable. Only pacing and memory were measured.</p>'}
<p>GPU milliseconds per frame. Δ uses within-round medians relative to Linear. P95 uses differences of whole-frame percentiles relative to Clear. Ranges include all rounds. * marks fewer than three pairs or a range at least as large as the median effect. Gap is the worst p95 submission interval.</p>
${table('Live playback', 'Scene|View|History|Rounds|Whole frame|Above Clear|Δ vs Linear|P95 above Clear|Gap (ms)', live)}
<p>Eligibility counts timed and untimed draws within each window. Individual pixels can reject history even on eligible draws. Mixed runs include fallback draws. A fallback-only result cannot measure the benefit of reconstruction. History memory is included in total cloud textures. Estimates exclude drivers and shared sky tables.</p>
${table('History and allocation', 'Scene|View|Format|Solo MiB|History MiB|Eligible draws|Status counts', reuse)}
</main></html>`
}

await mkdir(dirname(out), { recursive: true })
await mkdir(out)
const browser = await chromium.launch(chromiumOptions)
try {
  const { p, device, errors, warnings } = await openStudy(browser, url, /temporal/i, dpr)
  const results: TemporalTimingResult[] = []
  for (const id of ids) {
    const shot = await select(p, id)
    const rounds: Run[][] = []
    const count = repeats ?? (repeated.has(id) ? 4 : 1)
    for (let n = 0; n < count; n++) {
      const runs: Run[] = []
      for (const trial of trialOrder(id, n, selected)) {
        const profile = trial === 'clear' ? 'linear' : trial
        const measured = await measureTrial(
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
            temporalView: 'final',
            temporalLeft: profile,
            temporalRight: profile,
            historyStrength: 65,
          },
          false, // Paused lab timings do not exercise temporal reconstruction.
          device.gpuTimer,
          true,
          true,
        )
        assert.deepEqual(errors, [])
        const row = withEligibility(trial, measured, shot.interval)
        runs.push(row)
        console.log(
          id,
          n + 1,
          trial,
          row.timed?.gpu?.median.toFixed(2) ?? 'GPU timing unavailable',
          row.eligibility.pacing.reasons,
        )
      }
      rounds.push(runs)
    }
    const result = { ...shot, rounds, comparisons: aggregate(rounds) }
    verifyTemporal(result)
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
