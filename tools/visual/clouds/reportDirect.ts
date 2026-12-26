// Recheck a local D.1 comparison without running the renderer or loading
// user settings. All links and labels in the HTML use fixed study IDs.
import assert from 'node:assert/strict'
import { readFile, writeFile, access } from 'node:fs/promises'
import { parseArgs } from 'node:util'
import { resolve, join } from 'node:path'
import { sha256 } from '../../release/artifact.ts'
import type { directEvidence } from './directEvidence.ts'
import { directTimeline, directTracks, treatments } from './directGallery.ts'
import { framePrefix } from './qualificationGallery.ts'
import { variation, verifyWindow } from './reconstructionTiming.ts'
import type { Shot, measureTrial } from './playbackTrial.ts'

const { values } = parseArgs({ options: { out: { type: 'string' } } })
assert(values.out, 'Use --out <evidence directory>')
const root = resolve(values.out)
async function read<T>(name: string): Promise<T> {
  return JSON.parse(await readFile(join(root, name + '.json'), 'utf8'))
}
const science = await read<ReturnType<typeof directEvidence>>('science/results')
assert.equal(science.edition, 'D.1')
assert.equal(science.paths.length, 1280)
assert.equal(science.slabs.length, 120)
assert.equal(science.disks.length, 7)
assert.equal(science.crossings.length, 6)
for (const p of science.paths) assert(Math.abs(p.fraction - p.reference) < 0.01)
for (const d of science.disks) assert(Math.abs(d.disk.mean - d.reference) < 0.02)
for (const s of science.slabs) assert(Math.abs(s.actual - s.expected) < 1e-8)
for (const s of science.crossings)
  assert(Math.abs(s.visual - s.reference) < 0.05 && Math.abs(s.science - s.reference) < 0.01)
const browsers = ['chromium', 'webkit']
for (const engine of browsers) {
  const report = await read<{
    edition: string
    engine: string
    initial: { utc: number }
    recovered: { id: string; prior: string; clear: string; directImage: string }[]
  }>('browser-' + engine + '/checks')
  assert.equal(report.edition, 'D.1')
  assert.equal(report.engine, engine)
  assert.equal(report.initial.utc, 1734163567913.3237)
  assert.deepEqual(
    report.recovered.map((r) => r.id),
    ['CL22', 'CL06', 'CL36', 'CL37', 'CL38', 'CL07', 'CL08', 'CL12'],
  )
  for (const s of report.recovered) {
    if (s.id === 'CL12') assert.equal(s.clear, s.directImage)
    else {
      assert.notEqual(s.clear, s.directImage)
      assert.notEqual(s.prior, s.directImage)
    }
  }
}

type Track = ReturnType<typeof directTimeline>
interface Clip {
  id: string
  utcMs: number
  profile: string
  clip: Omit<Track, 'poses'> & {
    frames: (Track['poses'][number] & { files: string[]; hashes: string[] })[]
  }
}
const motion = await read<{ edition: string; quick: boolean; results: Clip[] }>('motion/results')
assert.equal(motion.edition, 'D.1')
await access(join(root, 'motion/index.html'))
assert.deepEqual(
  motion.results.map((s) => s.id),
  directTracks.map((s) => s.id),
)
let files = 0
const tiles = []
for (const [i, track] of directTracks.entries()) {
  const { id, utcMs, profile, clip } = motion.results[i]!
  assert.equal(profile, 'balanced')
  const marks = clip.markers.map((m) => ({ label: m.label, utcMs: clip.frames[m.index]!.utcMs }))
  const { poses, ...plan } = directTimeline(track, utcMs, marks, motion.quick)
  const { frames, ...recorded } = clip
  assert.deepEqual(recorded, plan)
  assert.equal(poses.length, frames.length)
  for (const [j, frame] of frames.entries()) {
    assert.deepEqual([frame.utcMs, frame.atMs], [poses[j]!.utcMs, poses[j]!.atMs])
    assert.equal(frame.files.length, treatments.length)
    assert.equal(frame.hashes.length, treatments.length)
    for (const [k, mode] of treatments.entries()) {
      const file = framePrefix(id, j) + '-' + mode + '.png'
      assert.equal(frame.files[k], file)
      assert.equal(sha256(await readFile(join(root, 'motion', file))), frame.hashes[k], file)
      files++
    }
  }
  tiles.push(
    `<a href="motion/index.html#${id}"><img alt="" src="motion/${frames[clip.key]!.files[0]}"><small>${id}</small> ${track.cue}</a>`,
  )
}

type Trial = Awaited<ReturnType<typeof measureTrial>>
type Pair = { direct: Trial; previous: Trial }
type Results = {
  edition: string
  profile: string
  device: { dpr: number; gpuTimer: boolean }
  repeats: number
  ids: string[]
  results: (Shot & { rounds: Pair[] })[]
}
const rows: string[] = []
let windows = 0
for (const ratio of [1, 2]) {
  const trial = await read<Results>('gpu' + ratio + '/results')
  assert.equal(trial.edition, 'D.1')
  assert.equal(trial.profile, 'balanced')
  assert.equal(trial.device.dpr, ratio)
  assert(Number.isInteger(trial.repeats) && trial.repeats >= 1)
  assert.deepEqual(
    trial.results.map((v) => v.id),
    trial.ids,
  )
  assert(trial.ids.length > 0 && new Set(trial.ids).size === trial.ids.length)
  for (const s of trial.results) {
    assert(/^CL\d\d$/.test(s.id))
    assert.equal(s.rounds.length, trial.repeats)
    for (const round of s.rounds) {
      assert.deepEqual({ ...round.previous.actual, directMode: 'direct' }, round.direct.actual)
      for (const mode of ['previous', 'direct'] as const) {
        const r = round[mode]
        assert.equal(r.id, s.id)
        assert.equal(r.actual.directMode, mode)
        assert.deepEqual(r.actual.field, s.field)
        assert.deepEqual(r.view, s.view)
        assert.deepEqual(r.solo.widths, [448])
        assert(r.pacing && !!r.timed === trial.device.gpuTimer)
        for (const v of [r.pacing, r.timed]) {
          if (!v) continue
          assert.deepEqual({ ...v, ...verifyWindow(s.interval, v.draws, v === r.timed) }, v)
          windows++
        }
      }
    }
    const gpu = trial.device.gpuTimer
      ? variation(s.rounds.map((r) => r.direct.timed!.gpu!.median - r.previous.timed!.gpu!.median))
      : null
    const paced = s.rounds.map((r) => r.direct.pacing!.cadence!)
    const fps = variation(paced.map((r) => r.perSecond))!
    rows.push(
      `<tr><th>${s.id}</th><td>${ratio}×</td><td>${fps.median.toFixed(2)}</td><td>${Math.max(...paced.map((v) => v.p95!)).toFixed(2)}</td><td>${gpu ? gpu.median.toFixed(2) + (gpu.inconclusive ? ' *' : '') : 'Unavailable'}</td></tr>`,
    )
  }
}
const pct = (value: number) => (100 * value).toFixed(2) + '%'
const disks = science.disks.map(
  (d) =>
    `<tr><th>${d.id === 'CL23' ? 'Sun' : 'Moon'} · ${Number(d.seconds)} s</th><td>${pct(d.disk.center)}</td><td>${pct(d.disk.mean)}</td><td>${pct(d.disk.minimum)} – ${pct(d.disk.maximum)}</td></tr>`,
)
const report = `<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>Emberwane · Direct light</title>
<style>
:root{color-scheme:dark;background:#101216;color:#f3f4f5;font:15px/1.5 system-ui}body{max-width:1090px;margin:auto;padding:26px 16px 64px}
h1,h2{font-weight:550;letter-spacing:-.03em;line-height:1.1}h1{font-size:clamp(24px,4vw,38px);margin:.55rem 0}h2{margin-top:1.6em;font-size:20px}p{color:#bdc7d3;max-width:84ch}
small{color:#c1d3e3}a{color:#d1ecff}nav{display:flex;flex-wrap:wrap;gap:.5rem;margin:18px 0}nav a{background:#29313a;padding:.55rem .85rem;border-radius:5px;text-decoration:none}
a:hover{text-decoration:underline}section{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(286px,100%),1fr));gap:20px 12px}
section a{color:inherit;text-decoration:none;font-weight:500}img{width:100%;height:auto;display:block;margin-bottom:.4rem;border-radius:5px}
div{overflow:auto}table{border-collapse:collapse;white-space:nowrap;width:100%;font-variant-numeric:tabular-nums}td,th{border-bottom:1px solid #364049;text-align:right;padding:.42rem .6rem}th{font-weight:500}th:first-child{text-align:left}
</style><main><small>EMBERWANE &nbsp; / &nbsp; PHASE D.1</small><h1>Direct light through moving clouds</h1>
<p>Compare the same sky through D.1, C.5.5 and Clear. Both sides follow the same clock. Select a peak to inspect a moment between regular samples.</p>
<nav><a href="motion/index.html#CL22">Watch the Geminid ↗</a><a href="motion/index.html#CL37">Compare fragments</a><a href="motion/index.html#CL38">Follow the train</a></nav>
<section>${tiles.join('')}</section>
<h2>How much of the disk gets through?</h2><p>Cloud transmission across the projected disk. The lunar mean weights the sunlit face. Foreground glow and observer detection are separate.</p>
<div><table><thead><tr><th>Source</th><th>Center</th><th>Mean</th><th>Range</th></tr></thead><tbody>${disks.join('')}</tbody></table></div>
<h2>Live comparisons · Balanced 448</h2>
<p>Median submissions per second, worst p95 submission interval, and paired median change in total GPU time relative to C.5.5. Negative values favor D.1. * marks a difference too variable to rank. Gallery playback is independent of these measurements.</p>
<div><table><thead><tr><th>Scene</th><th>Pixel density</th><th>Draws/s</th><th>p95 gap (ms)</th><th>GPU Δ (ms)</th></tr></thead><tbody>${rows.join('')}</tbody></table></div>
<nav><a href="science/results.json">Numerical probes</a><a href="gpu1/results.json">1× GPU</a><a href="gpu2/results.json">2× GPU</a><a href="browser-chromium/checks.json">Chromium</a><a href="browser-webkit/checks.json">WebKit</a></nav>
<small>${files} verified PNGs · ${windows} playback windows · ${science.paths.length} direct rays · ${science.slabs.length} uniform paths</small></main></html>`
await writeFile(join(root, 'index.html'), report)
console.log(files, 'verified PNGs,', windows, 'playback windows')
