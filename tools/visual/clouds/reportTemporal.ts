// Rebuild the offline report from the saved captures and raw playback windows.
import assert from 'node:assert/strict'
import { access, readFile, writeFile } from 'node:fs/promises'
import { join, resolve } from 'node:path'
import { parseArgs } from 'node:util'
import { sha256 } from '../../release/artifact.ts'
import { isTemporal, temporalClips, temporalLabels } from './temporalGallery.ts'
import { verifyTemporal, type TemporalTimingResult } from './temporalTiming.ts'
import type { TemporalMotion } from './reviewTemporal.ts'
import { cropFor, towerCrop } from './spatialGallery.ts'

const { values } = parseArgs({ options: { out: { type: 'string' } } })
assert(values.out, 'Use --out <evidence directory>')
const root = resolve(values.out)
const read = async (path: string) => JSON.parse(await readFile(join(root, path), 'utf8'))
async function load<T>(dir: string) {
  await access(join(root, dir, 'index.html'))
  const data = await read(dir + '/results.json')
  const dpr = dir === 'gpu2' ? 2 : 1
  assert.equal(data.edition, 'C.5.4.4b')
  assert.equal(data.quality, 'standard')
  assert.equal(data.device.dpr, dpr)
  assert.equal(data.device.width, dpr * 1280)
  assert.equal(data.device.height, dpr * 800)
  const ids = data.results.map((s: { id: string }) => s.id)
  assert(ids.length && ids.length === new Set(ids).size, 'Missing or duplicate scenes')
  if (dir === 'motion') {
    assert.equal(data.mode, 'motion')
    assert.equal(data.maxSamples, 64)
    assert.equal(data.spacingM, 350)
  } else assert.deepEqual(data.ids, ids)
  return data.results as T[]
}
const fmt = (x: number) => {
  assert(Number.isFinite(x))
  return x.toFixed(3)
}
type Rows = (number | string)[][]
const escape = (v: string | number) =>
  String(v).replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;')
const table = (title: string, heads: string, rows: Rows) =>
  !rows.length
    ? ''
    : `<div role="region" tabindex="0" aria-label="${title}"><table>
  <caption>${title}</caption><thead><tr>${heads
    .split('|')
    .map((x) => '<th scope="col">' + x + '</th>')
    .join('')}</tr></thead>
  <tbody>${rows.map(([first, ...rest]) => '<tr><th scope="row">' + escape(first!) + '</th>' + rest.map((v) => '<td>' + escape(v) + '</td>').join('') + '</tr>').join('')}</tbody>
</table></div>`

const files = new Set<string>()
async function verify(file: string, hash: string) {
  assert(
    /^frames\/[a-zA-Z0-9_-]+\.png$/.test(file) && !files.has(file),
    'Invalid or repeated frame ' + file,
  )
  assert.equal(sha256(await readFile(join(root, 'motion', file))), hash, 'Changed frame ' + file)
  files.add(file)
}
type Signal = { errors: number[]; mean: number }
function aligned(s: Signal | undefined, count: number, required: boolean) {
  if (!s) {
    assert(!required, 'Missing motion samples')
    return '—'
  }
  assert.equal(s.errors.length, count - 1)
  assert(s.errors.every((n) => Number.isFinite(n) && n >= 0))
  assert.equal(s.mean, s.errors.reduce((a, b) => a + b, 0) / s.errors.length)
  return fmt(s.mean)
}
const motion = await load<TemporalMotion>('motion')
const images: Rows = [],
  live: Rows = [],
  crossings: Rows = []
for (const s of motion) {
  assert(
    temporalClips.some((c) => c.id === s.sceneId && c.track === s.track) &&
      /^CL\d\d[DZ]?$/.test(s.id),
  )
  assert.equal(s.historyStrength, 65)
  assert.deepEqual(s.crop, cropFor(s.sceneId))
  if (s.sceneId === 'CL24') assert.deepEqual(s.towerCrop, towerCrop)
  const { frames, key, markers } = s.clip
  const keys = s.images.map((i) => i.key)
  const linear = keys.indexOf('linear'),
    dense = keys.indexOf('dense')
  assert(linear >= 0 && keys.length >= 2 && new Set(keys).size === keys.length)
  assert.equal(dense >= 0, s.track === 'pan')
  const frozen = s.track === 'pan' || s.track === 'diagonal' || s.track === 'zoom'
  assert(frames.length >= 6 && frames[key]?.utcMs === s.utcMs)
  for (const [i, frame] of frames.entries()) {
    if (frozen) assert.equal(frame.utcMs, s.utcMs)
    else if (i) assert(frame.utcMs > frames[i - 1]!.utcMs)
    for (const a of [frame.files, frame.hashes, frame.used, frame.status])
      assert.equal(a.length, keys.length)
    for (const [j, file] of frame.files.entries()) {
      await verify(file, frame.hashes[j]!)
      assert(typeof frame.used[j] === 'boolean' && frame.status[j])
    }
  }
  if (dense >= 0) {
    assert.equal(s.reference.file, frames[key]!.files[dense])
    assert.equal(s.reference.hash, frames[key]!.hashes[dense])
  } else await verify(s.reference.file, s.reference.hash)
  if (s.track === 'crossing') {
    assert.equal(markers.length, 3)
    const times = markers.map((m) => frames[m.index]!.utcMs)
    assert.equal(times[2]! - times[1]!, s.sceneId === 'CL06' ? -3.25 : -78.15625)
  }
  for (const [i, v] of s.images.entries()) {
    assert.equal(v.label, temporalLabels[v.key])
    assert.equal(v.file, frames[key]!.files[i])
    assert.equal(v.eligible, frames.filter((f) => f.used[i]).length)
    assert(!frames[0]!.used[i])
    const trial = v.key !== 'dense' && isTemporal(v.key)
    if (!trial) assert.equal(v.eligible, 0)
    if (v.key !== 'dense') {
      assert.equal(v.endHash, v.freshHash)
      assert.equal(v.freshHash, frames.at(-1)!.hashes[trial ? linear : i])
      if (trial) assert.equal(frames[0]!.hashes[i], frames[0]!.hashes[linear])
    }
    if (s.track === 'zoom') assert(!frames.at(-1)!.used[i])
    for (const tower of s.sceneId === 'CL24' ? [false, true] : [false]) {
      const m = tower ? v.tower : v.detail
      assert(m)
      const pan = aligned(tower ? v.towerResidual : v.residual, frames.length, frozen)
      const error = aligned(
        tower ? v.towerErrorResidual : v.errorResidual,
        frames.length,
        dense >= 0 && i !== dense,
      )
      images.push([
        s.id + (tower ? ' towers' : ''),
        v.label,
        v.eligible + '/' + frames.length,
        pan,
        error,
        fmt(m.lumaMAE),
        fmt(m.edgeMAE),
        fmt(m.rowDelta),
        fmt(m.edgeMagnitude),
        fmt(m.referenceEdgeMagnitude),
      ])
    }
  }
}

let windows = 0
for (const ratio of [1, 2]) {
  const results = await load<TemporalTimingResult>('gpu' + ratio)
  for (const s of results) {
    windows += verifyTemporal(s)
    const clip = motion.find((c) => c.sceneId === s.id)
    if (clip) {
      assert.equal(s.at, clip.utcMs)
      for (const k of [
        'view',
        'field',
        'generator',
        'structure',
        'landscape',
        'air',
        'tuning',
        'sunlight',
        'moonlight',
      ] as const)
        assert.deepEqual(s[k], clip[k], s.id + ' mismatched ' + k)
    }
    if (s.interval.peaks) {
      const samples = s.rounds
        .flat()
        .flatMap((r) => [...(r.timed?.peaks ?? []), ...(r.pacing?.peaks ?? [])])
      crossings.push([
        ratio + '×',
        s.id,
        s.interval.peaks.cloudy - s.interval.peaks.clear,
        fmt(Math.max(...samples.map((p) => Math.abs(p.offsetMs)))),
        fmt(Math.max(...samples.map((p) => p.gapMs))),
      ])
    }
    for (const c of s.comparisons) {
      const runs = s.rounds.flat().filter((r) => r.trial === c.name)
      const usage = runs.flatMap((r) => [
        r.eligibility.pacing,
        ...(r.eligibility.timed ? [r.eligibility.timed] : []),
      ])
      const eligible = usage.reduce((n, r) => n + r.eligible, 0)
      const total = usage.reduce((n, r) => n + r.total, 0)
      const delta = c.controlDifference
      const gap = runs.flatMap((r) => r.pacing?.cadence?.p95 ?? [])
      live.push([
        ratio + '×',
        s.id,
        c.name,
        runs.length,
        isTemporal(c.name) ? eligible + '/' + total : 'Independent',
        c.added ? fmt(c.added.median) : '—',
        delta ? fmt(delta.median) + (delta.inconclusive ? ' *' : '') : '—',
        gap.length ? fmt(Math.max(...gap)) : '—',
        fmt(Math.max(...runs.map((r) => r.solo.bytes)) / 2 ** 20),
      ])
    }
  }
}
for (const [dir, engine] of [
  ['check', 'chromium'],
  ['webkit', 'webkit'],
] as const) {
  const check = await read(dir + '/checks.json')
  assert(check.engine === engine && check.version)
}
const clips = motion
  .map((s) => `<a href="motion/index.html#${s.id}">${s.id} · ${escape(s.track)}</a>`)
  .join(' ')
const html = `<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>Temporal reconstruction · C.5.4.4b</title>
<style>:root{color-scheme:dark;background:#101113;color:#eef0f1;font:15px/1.55 system-ui}main{max-width:1150px;margin:auto;padding:12px}p{max-width:84ch}
nav{display:flex;flex-wrap:wrap;gap:6px 16px}a{color:#b3e3ff;padding:5px 0}div{overflow:auto;margin:18px 0}table{border-collapse:collapse;white-space:nowrap;font-variant-numeric:tabular-nums}td,th{text-align:right;padding:6px 10px;border-bottom:1px solid #414346}caption,th:first-child,td:nth-child(2){text-align:left}caption{font-weight:600;font-size:18px}</style>
<main><h1>Temporal reconstruction · C.5.4.4b</h1>
<nav aria-label="Comparisons"><a href="motion/index.html">Replay ${motion.length} synchronized clips</a><a href="gpu1/index.html">1× timings</a><a href="gpu2/index.html">2× timings</a></nav>
<p>Compare Camera, Sequence and Wind against the independent Linear rendering at 384 px. Detail uses 512 px and Smooth uses Adaptive filtering at 384 px. Each temporal view can use one prior cloud image with up to 65% weight.</p>
<nav aria-label="Study checks"><a href="check/desktop.png">Desktop</a><a href="webkit/panel-390.png">Phone controls</a><a href="check/weight.png">History weight</a><a href="check/checks.json">Chromium checks</a><a href="webkit/checks.json">WebKit checks</a></nav>
<h2>Motion and detail</h2><nav aria-label="Individual replays">${clips}</nav>
<p>Only frozen skies have aligned change scores. Error change measures instability after subtracting the moving dense reference. Review contours and row variation too. Blur can lower the motion score. Brightness, edge and row measurements use the key frame in display codes.</p>
<p>Eligible counts frames that could reuse a previous image. Individual pixels can still reject it. The first draw is independent. Each recorded stop matched a direct seek at the final pose.</p>
${table('Synchronized images', 'Track|View|Eligible|Aligned change|Error change|Brightness error|Edge error|Row change|Strength|Dense strength', images)}
<h2>Live playback</h2><p>Fixed camera and moving clock. GPU milliseconds per frame above Clear and paired differences against 384 px Linear. * marks too few pairs or high variation. Gap is the largest p95 submission interval in separate pacing runs. Eligibility covers both timed and untimed draws. Zero eligible draws measure fallback only. Follow the timing links for the recorded reasons.</p>
${table('Whole-frame timing and cloud texture memory', 'Ratio|Scene|Trial|Rounds|Eligible|Above Clear|Δ vs Linear|Gap (ms)|Solo MiB', live)}
${table('Measured crossings in milliseconds', 'Ratio|Scene|Cloudy − clear|Max offset|Max gap', crossings)}
<p>Verified ${files.size} capture hashes and ${windows} playback windows.</p></main></html>`
await writeFile(join(root, 'index.html'), html)
console.log(files.size, 'captures and', windows, 'windows verified')
