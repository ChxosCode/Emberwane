// Recheck the original data every time. The short and full paths cannot
// be mixed. No review outcome promotes a profile or deploys the app.
import assert from 'node:assert/strict'
import { existsSync } from 'node:fs'
import { access, readFile, writeFile } from 'node:fs/promises'
import { join, resolve } from 'node:path'
import { parseArgs } from 'node:util'
import { verifyPlayback, type PlaybackEvidence } from './playbackEvidence.ts'
import { verifyScience, type ScienceReport } from './scienceReport.ts'
import { verifyInteraction, type InteractionEvidence } from './interactionEvidence.ts'
import { verifyVisual } from './qualificationGallery.ts'
import {
  matrix,
  checkGPU,
  matchesMeteorAllocation,
  type ClearCheckpoint,
} from './qualificationPlan.ts'
import type { ProfileSweep } from './profileTiming.ts'
import { profileLabels } from './profiles.ts'

const { values } = parseArgs({ options: { out: { type: 'string' } } })
assert(values.out, 'Pass --out <evidence root>')
const root = resolve(values.out)
const read = async <T>(dir: string): Promise<T> =>
  JSON.parse(await readFile(join(root, dir, 'results.json'), 'utf8'))
const playback = await read<PlaybackEvidence>('playback')
const mode = matrix(playback.quick)
const sessions = verifyPlayback(playback)
const science = verifyScience(await read<ScienceReport>('science'))
const gpu = []
for (const dpr of [1, 2]) {
  const trials = await read<ProfileSweep>('gpu' + dpr)
  await access(join(root, 'gpu' + dpr, 'index.html'))
  assert.equal(trials.device.gpuTimer, playback.device.gpuTimer)
  gpu.push(checkGPU(trials, playback.quick, dpr))
}
type Interaction = InteractionEvidence & {
  summary: ReturnType<typeof verifyInteraction>
  meteorControl: ClearCheckpoint[] | null
}
type Missing = {
  engine: string
  edition: string
  version: string
  status: 'unsupported'
  reason: string
}
const engines = []
const review: string[] = []
const observations: string[] = []
const evidence = ['chromium', 'webkit', 'firefox']
if (existsSync(join(root, 'firefox-reverse', 'results.json'))) evidence.push('firefox-reverse')
for (const dir of evidence) {
  const engine = dir === 'firefox-reverse' ? 'firefox' : dir
  const value = await read<Interaction | Missing>(dir)
  assert.equal(value.engine, engine)
  assert.equal(value.edition, 'C.5.5')
  if ('status' in value) {
    assert(
      engine !== 'chromium' &&
        value.status === 'unsupported' &&
        value.reason === 'WebGL 2 unavailable',
    )
    review.push(engine + ' · ' + value.reason)
    engines.push({ engine, version: value.version, reason: value.reason })
    continue
  }
  assert.equal(value.cycles, engine === 'chromium' ? mode.cycles : 2)
  assert.equal(value.linearFirst ?? false, dir === 'firefox-reverse')
  const summary = verifyInteraction(value)
  assert.deepEqual(value.summary, summary)
  review.push(...summary.review.map((t) => dir + ' · ' + t))
  const control = value.meteorControl
  if (engine === 'chromium') {
    assert(control)
    assert.deepEqual(
      control.map((r) => r.ms),
      [2000, 7991, 2000, 7991],
    )
    assert(control.every((s) => s.cloudBytes === 0))
    const night = playback.runs[0]!
    if (matchesMeteorAllocation(night.samples, control)) {
      observations.push(
        'The first nighttime run added one ' +
          ((control[1]!.bytes - control[0]!.bytes) / 1048576).toFixed(2) +
          ' MiB texture. The clear meteor control reproduced it with zero cloud textures. Both allocations then stayed flat.',
      )
    }
    if (control.slice(2).some((r) => r.bytes !== control[1]!.bytes))
      review.push('Check warm meteor allocations')
  }
  engines.push({
    engine: dir,
    version: value.version,
    fullscreen: value.lifecycle.fullscreen,
    summary,
    control,
  })
}
for (const [i, s] of sessions.entries()) {
  for (const note of s.review) {
    if (i === 0 && observations.length && note === 'retained resources') continue
    review.push(s.id + ' ' + s.profile + ' · ' + note)
  }
}
for (const { scores, dpr } of gpu) {
  for (const r of scores) {
    if (r.mean === null) review.push(profileLabels[r.profile] + ' · GPU timer unavailable')
    else if (r.mean > r.target)
      review.push(
        profileLabels[r.profile] + ' · added GPU cost above ' + r.target + ' ms at ' + dpr + '×',
      )
    if (r.peakMiB > 20)
      review.push(profileLabels[r.profile] + ' · above the benchmark texture objective')
  }
}
const disposition = {
  measurementAndReplay: 'Pass',
  observation: sessions.some((s) => s.review.some((v) => v !== 'retained resources'))
    ? 'Review required'
    : 'Pass',
  interaction: engines.some((e) => !e.summary || e.summary.review.length)
    ? 'Review required'
    : 'Pass',
  resources: review.some((v) => /resource|allocation|texture/.test(v)) ? 'Review required' : 'Pass',
  graphicsBudget: gpu.some((g) =>
    g.scores.some(
      (r) => r.mean === null || r.mean > r.target || (r.tail ?? 0) >= 6 || (r.max ?? 0) > 3.5,
    ),
  )
    ? 'Review required'
    : 'Pass',
  sustained: playback.quick ? 'Pending' : 'Measured',
  physicalPhone: 'Pending',
}
const visual = await verifyVisual(join(root, 'visual'))
await access(join(root, 'visual/index.html'))
assert.equal(visual.quick, playback.quick)
const pending = [
  'Physical phone checks, real lock and battery use',
  'Joint visual review and production decision',
]
if (playback.quick) pending.unshift('Full duration and 20-cycle desktop qualification')
const report = {
  edition: 'C.5.5',
  mode: mode.mode,
  disposition,
  device: playback.device,
  chromium: playback.chromium,
  sessions,
  science,
  gpu,
  engines,
  observations,
  visual,
  review,
  pending,
}
await writeFile(join(root, 'summary.json'), JSON.stringify(report, null, 2))
console.log(
  mode.mode,
  visual.files,
  'verified images,',
  gpu.reduce((n, item) => n + item.windows, 0),
  'matched windows',
  review,
  pending,
)

const esc = (v: string | number) =>
  String(v).replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;')
const fmt = (v: number | null | undefined, n = 2) => (v == null ? '—' : v.toFixed(n))
function table(title: string, columns: string, rows: (string | number)[][]) {
  return `<div tabindex="0" role="region" aria-label="${esc(title)}"><table><caption>${esc(title)}</caption>
 <thead><tr>${columns
   .split('|')
   .map((c) => '<th scope="col">' + esc(c) + '</th>')
   .join('')}</tr></thead>
 <tbody>${rows.map(([name, ...rest]) => '<tr><th scope="row">' + esc(name!) + '</th>' + rest.map((cell) => '<td>' + esc(cell) + '</td>').join('') + '</tr>').join('')}</tbody></table></div>`
}

const titles: Record<string, string> = {
  CL06: 'Moonlit',
  CL02: 'Day',
  CL07: 'Aurora',
  CL28: 'Sunset',
}
const frameRows = sessions.map(({ profile, id, seconds, rate, total, driftMs, longTasks }) => [
  titles[id]!,
  profileLabels[profile],
  seconds,
  rate + '×',
  fmt(total.perSecond),
  fmt(total.p95, 1),
  fmt(total.p99, 1),
  fmt(total.gapMs, 1),
  total.over33,
  fmt(driftMs, 1),
  longTasks,
])
const spans = sessions.map(({ profile, id, split, gpu, peakBytes }) => [
  id,
  profileLabels[profile],
  ...split.map((w) => fmt(w.perSecond)),
  gpu.map((v) => fmt(v.median)).join(' / ') || '—',
  fmt(peakBytes / 1048576),
])
const gpuRows = gpu.flatMap((d) =>
  d.scores.map((r) => [
    d.dpr + '×',
    profileLabels[r.profile],
    fmt(r.mean),
    r.target,
    fmt(r.max),
    fmt(r.tail),
    fmt(r.maxOffset),
    fmt(r.peakMiB),
  ]),
)
const browsers = engines.map((b) =>
  b.summary
    ? [
        b.engine,
        b.version,
        b.summary.replaysPerProfile,
        fmt(b.summary.cameraP95Ms),
        fmt(b.summary.firstPlacementMs),
        fmt(b.summary.repeatPlacementMs),
        fmt(b.summary.recoveryMs),
        b.fullscreen,
        b.summary.stableResources ? 'Stable' : 'Review',
      ]
    : [b.engine, b.version, '—', '—', '—', '—', '—', '—', b.reason],
)
const html = `<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>C.5.5 · Emberwane cloud qualification</title>
<style>
:root{color-scheme:dark;background:#111315;color:#edf0f2;font:15px/1.5 system-ui}
body{max-width:1100px;margin:auto;padding:26px 18px 62px}
h1,h2{font-weight:550;letter-spacing:-.025em;line-height:1.16;margin:.5rem 0}
h1{font-size:clamp(24px,4vw,34px)}h2{margin-top:1.8rem;font-size:20px}
p,li{max-width:85ch;color:#bec5d0}li{padding:.1em 0}
nav{display:flex;gap:.6rem;flex-wrap:wrap;margin:18px 0}a{color:#b2d9ff}
nav a{padding:.6rem .85rem;color:#f2f4f8;background:#283139;border-radius:5px;text-decoration:none}
a:hover{text-decoration:underline}
section{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(210px,100%),1fr));gap:12px}
section a{color:inherit;text-decoration:none}img{display:block;width:100%;height:auto;border-radius:5px;margin-bottom:6px}
div{overflow:auto;margin:1.4rem 0 .5rem}
table{border-collapse:collapse;width:100%;white-space:nowrap;font-variant-numeric:tabular-nums;font-size:14px}
caption{text-align:left;font-weight:550;font-size:18px;margin-bottom:.4rem}
td,th{padding:.4rem .55rem;border-bottom:1px solid #364049;text-align:right}th:first-child,td:nth-child(2){text-align:left}th{font-weight:550}
small{color:#cdd9e3}strong{font-weight:600;color:#fff}
</style>
<main><small>EMBERWANE &nbsp; / &nbsp; C.5.5</small>
<h1>${mode.mode}</h1>
<p>Balanced 448 is the provisional default. Linear 384 is the performance challenger. ${playback.quick ? 'Full-duration qualification remains pending.' : ''} The local study leaves production settings unchanged.</p>
<nav><a href="visual/index.html">Compare ${visual.scenes.length} clips ↗</a><a href="gpu1/index.html">1× GPU trials</a><a href="gpu2/index.html">2× GPU trials</a><a href="summary.json">Verified measurements</a></nav>
<section>${[
  ['CL24', 'Tower pan'],
  ['CL28', 'Sunset'],
  ['CL06', 'Geminid crossing'],
  ['CL07', 'Northern curtains'],
]
  .map(
    ([id, name]) =>
      `<a href="visual/index.html#${id}"><img width="1280" height="800" src="visual/${id}-detail.png" alt="">${id} · ${name} ↗</a>`,
  )
  .join('')}</section>
<p>Thumbnails show Detail 512 at the key instant. The viewer compares the finalists at matching timestamps. ${visual.pairs} paired poses and ${visual.files} verified images.</p>
${table('Playback at 2× pixel density', 'Sky|Profile|Wall s|Speed|Draws/s|p95 ms|p99 ms|Worst ms|>33 ms|Drift ms|Long tasks', frameRows)}
<p><strong>Observation · ${disposition.observation}</strong> · Resources · ${disposition.resources} · Scientific checks and replay · ${disposition.measurementAndReplay}</p>
<p>Measured submission intervals without GPU timers. Drift uses the simulated interval divided by playback speed minus wall time. Both settled ${sessions[0]!.pause} s pauses held the clock with zero draws.</p>
${table('Early, middle and late thirds', 'Scene|Profile|Early /s|Middle /s|Late /s|GPU revisits, ms|Cloud MiB', spans)}
<p>GPU revisits time the whole sky in three separate half-second windows after each 1× run. They cannot diagnose thermal throttling. <a href="playback/results.json">Playback records</a></p>
${table('Added cost over matched clear skies', 'Density|Profile|By light ms|Goal ms|Worst scene ms|Worst Δ p95 ms|Peak offset ms|Solo MiB', gpuRows)}
<p>GPU budget · <strong>${disposition.graphicsBudget}</strong>. Daylight, twilight and the two night crossings together receive equal weight. The worst scene includes the additional grazing-horizon stress case. The p95 column compares whole-frame percentiles. The original research goals include a 3.5 ms worst scene median and a p95 difference below 6 ms. Read the paired ranges above before interpreting differences. Only repeatable savings around 20% justify a Performance label.</p>
${table('Interaction and restoration', 'Engine|Version|Replays per profile|Camera p95 ms|First edit ms|Repeat ms|Restore ms|Fullscreen|Resources', browsers)}
<p>Interaction · <strong>${disposition.interaction}</strong>. Placement timings include settling frames. A reverse run checks Linear first and preserves the initial result. The synthetic page lifecycle check is separate from a physical device lock. Fullscreen and context restoration depend on engine support.</p>
<nav>${engines.map((e) => `<a href="${e.engine}/results.json">${e.engine} evidence</a>`).join('')}<a href="science/results.json">Scientific records</a></nav>
<h2>Scientific consistency</h2>
<p>${science.crossings} crossings using ${science.distinctFlights} independent meteors. The finer sweep changed peak time by at most ${fmt(science.worstPeakMs, 4)} ms. ${science.slabPaths} uniform paths and ${science.fieldRays} procedural rays were checked. The maximum transmission change was ${fmt(100 * science.maxTransmissionError, 3)} percentage points.</p>
${observations.map((v) => '<p>' + esc(v) + '</p>').join('')}
<h2>Review flags</h2><ul>${review.map((v) => '<li>' + esc(v) + '</li>').join('') || '<li>No review flags in this run.</li>'}</ul>
<h2>Pending</h2><ul>${pending.map((v) => '<li>' + esc(v) + '</li>').join('')}</ul>
<small>Chromium ${esc(playback.chromium)} · ${esc(playback.device.renderer)}</small>
</main></html>`
await writeFile(join(root, 'index.html'), html)
