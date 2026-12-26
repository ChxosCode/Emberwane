import type { Candidate, ProfileTimingResult } from './profileTiming.ts'
import { profileLabels } from './profiles.ts'
import type { variation } from './reconstructionTiming.ts'

const labels: Record<Candidate, string> = {
  ...profileLabels,
  legacy: 'Prior Detail',
  priorSmooth: 'Prior Smooth',
  priorLinear: 'Prior Linear',
  prefilter: 'Prefilter Smooth',
}
const fmt = (v?: number | null) => (v == null ? '—' : v.toFixed(2))
const paired = (v: ReturnType<typeof variation>) =>
  v
    ? fmt(v.median) + ' [' + fmt(v.low) + ', ' + fmt(v.high) + ']' + (v.inconclusive ? ' *' : '')
    : '—'
const escape = (v: string) =>
  v.replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;')
const table = (title: string, cols: string, rows: string[][]) =>
  !rows.length
    ? ''
    : `<div role="region" tabindex="0" aria-label="${title}"><table>
  <caption>${title}</caption><thead><tr>${cols
    .split('|')
    .map((k) => '<th scope="col">' + escape(k) + '</th>')
    .join('')}</tr></thead>
  <tbody>${rows.map(([first, ...rest]) => '<tr><th scope="row">' + escape(first!) + '</th>' + rest.map((v) => '<td>' + escape(v) + '</td>').join('') + '</tr>').join('')}</tbody></table></div>`

export function timingReport(
  results: ProfileTimingResult[],
  edition: 'C.5.4.5' | 'C.5.5' = 'C.5.4.5',
) {
  const { profiles, timer, dpr } = results[0]!
  const fixed: string[][] = [],
    moving: string[][] = [],
    warm: string[][] = [],
    peaks: string[][] = []
  for (const s of results) {
    for (const c of s.comparisons) {
      const runs = s.rounds.flat().filter((r) => r.trial === c.name)
      const gaps = runs.flatMap((r) => r.pacing?.cadence?.p95 ?? [])
      const { solo, warm: passes } = runs[0]!,
        label = labels[c.name]
      ;(s.motion ? moving : fixed).push([
        s.id,
        label,
        String(runs.length),
        paired(c.whole),
        paired(c.added),
        paired(c.controlDifference),
        paired(c.p95Difference),
        fmt(gaps.length ? Math.max(...gaps) : undefined),
      ])
      if (!s.motion)
        warm.push([
          s.id,
          label,
          solo.diffuseFormat,
          fmt(passes?.sky.median),
          fmt(passes?.volume.median),
          fmt(passes?.composite.median),
          fmt(passes?.combined.median),
          fmt(solo.bytes / 2 ** 20),
        ])
      if (s.interval.peaks) {
        const offsets = runs.flatMap((r) => [...(r.pacing?.peaks ?? []), ...(r.timed?.peaks ?? [])])
        peaks.push([
          s.id + (s.motion ? ' pan' : ''),
          label,
          String(offsets.length),
          fmt(Math.max(...offsets.map((o) => Math.abs(o.offsetMs)))),
          fmt(Math.max(...offsets.map((o) => o.gapMs))),
        ])
      }
    }
  }
  const headings =
    'Scene|View|Rounds|Whole frame|Above Clear|Δ vs ' +
    labels[profiles[0]!] +
    '|P95 above Clear|Gap (ms)'
  return `<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>${edition} · Cloud profiles · ${dpr}×</title>
<style>:root{color-scheme:dark;background:#101113;color:#eef0f1;font:15px/1.5 system-ui}main{margin:auto;max-width:1250px;padding:12px}p{max-width:85ch}div{overflow:auto;margin-block:18px}table{border-collapse:collapse;white-space:nowrap;font-variant-numeric:tabular-nums}td,th{text-align:right;padding:6px 10px;border-bottom:1px solid #434549}caption,th:first-child,td:nth-child(2){text-align:left}caption{font-weight:600;font-size:18px}a{color:#b3e3ff}</style>
<main><h1>${edition} · Cloud profiles · ${dpr}×</h1>
<a href="results.json">Raw draws, GPU queries, profiles and memory</a>
<p>Each round plays the same half second or two seconds around a Geminid crossing. GPU times are milliseconds per draw. Entries show median [minimum, maximum] over matched rounds. Negative differences favor the trial. * flags fewer than three runs or a range at least as large as the effect.</p>
${timer ? '' : '<p>GPU timing unavailable. Only pacing and storage are reported.</p>'}
<p>Above Clear compares whole-frame medians within a round. P95 compares whole-frame percentiles. Gap is the worst 95th percentile interval between draw submissions measured separately without GPU queries.</p>
${table('Stationary camera', headings, fixed)}
${moving.length ? '<p>The exploratory pan spans 8% of the vertical field of view in azimuth. It follows simulation time while the weather advances.</p>' : ''}
${table('Moving camera', headings, moving)}
<p>Independent paused medians in milliseconds. Do not add the columns. The blend includes terrain. Solo texture estimates exclude driver allocations, programs and shared optical tables.</p>
${table('Paused stages and allocation', 'Scene|View|Format|Sky|Volume|Blend|Combined|Solo MiB', warm)}
${table('Crossing coverage', 'Scene|View|Peak checks|Largest absolute offset (ms)|Largest bracketing gap (ms)', peaks)}
</main></html>`
}
