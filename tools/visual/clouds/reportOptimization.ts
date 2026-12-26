// Rebuild the local review only after checking both capture sets and all
// live playback windows. This command never starts the viewer or a browser.
import assert from 'node:assert/strict'
import { existsSync } from 'node:fs'
import { access, readFile, writeFile } from 'node:fs/promises'
import { join, resolve } from 'node:path'
import { parseArgs } from 'node:util'
import { sha256 } from '../../release/artifact.ts'
import { aggregate, profiles } from './optimizationTiming.ts'
import type { OptimizationTimingResult } from './timeOptimization.ts'
import type { Look, imageStats } from './optimizationGallery.ts'
import { verifyWindow } from './reconstructionTiming.ts'

const { values } = parseArgs({ options: { out: { type: 'string' } } })
assert(values.out, 'Use --out <evidence directory>')
const root = resolve(values.out)
const read = async (path: string) => JSON.parse(await readFile(join(root, path), 'utf8'))
async function load<T>(dir: string) {
  await access(join(root, dir, 'index.html'))
  const data = await read(dir + '/results.json')
  const ratio = dir === 'gpu2' ? 2 : 1
  assert.equal(data.edition, 'C.5.4.3')
  assert.equal(data.quality, 'standard')
  assert.equal(data.device.dpr, ratio)
  assert.equal(data.device.width, 1280 * ratio)
  assert.equal(data.device.height, 800 * ratio)
  assert(data.results.length, 'Empty ' + dir)
  if (dir.startsWith('gpu'))
    assert.deepEqual(
      data.ids,
      data.results.map((s: { id: string }) => s.id),
    )
  else {
    assert.equal(data.mode, dir)
    assert.equal(data.filter, 'linear')
    assert.equal(data.maxSamples, 64)
    assert.equal(data.spacingM, 350)
  }
  return data.results as T[]
}
type Image = Look & {
  file: string
  hash: string
  stats: Awaited<ReturnType<typeof imageStats>>
  placement?: { edgeMAE: number; edgeMagnitude: number; referenceEdgeMagnitude: number }
  residual?: { mean: number }
}
type Capture = Record<string, unknown> & {
  id: string
  images: Image[]
  clip?: { key: number; frames: { files: string[]; hashes: string[] }[] }
}
const escape = (x: string | number) =>
  String(x).replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;')
const fixed = (v: number) => {
  assert(Number.isFinite(v))
  return v.toFixed(3)
}
const table = (title: string, columns: string, rows: (string | number)[][]) =>
  !rows.length
    ? ''
    : `
<div tabindex="0" role="region" aria-label="${title}"><table><caption>${title}</caption>
<thead><tr>${columns
        .split('|')
        .map((c) => '<th scope="col">' + c + '</th>')
        .join('')}</tr></thead>
<tbody>${rows.map(([first, ...rest]) => '<tr><th scope="row">' + escape(first!) + '</th>' + rest.map((v) => '<td>' + escape(v) + '</td>').join('') + '</tr>').join('')}</tbody></table></div>`
type Rows = Parameters<typeof table>[2]
const stills = await load<Capture>('stills'),
  motion = await load<Capture>('motion')
const checked = new Set<string>()
async function verify(dir: string, file: string, hash: string) {
  const path = dir + '/' + file
  assert(
    /^(frames\/)?[a-zA-Z0-9_-]+\.png$/.test(file) && !checked.has(path),
    'Invalid or duplicate capture ' + path,
  )
  assert.equal(sha256(await readFile(join(root, path))), hash, 'Changed capture ' + path)
  checked.add(path)
}

const highlights: Rows = [],
  pans: Rows = []
for (const s of stills) {
  assert(s.images.length)
  for (const v of s.images) {
    await verify('stills', v.file, v.hash)
    if (
      /^CL2[37]/.test(s.id) &&
      ['clear', 'background', 'control', 'shoulder', 'source', 'candidate'].includes(v.key)
    ) {
      const { total, outside, halo, disk } = v.stats
      assert(outside && halo && disk && outside.white + disk.white === total.white)
      highlights.push([
        s.id,
        v.label,
        total.white,
        outside.white,
        outside.nearWhite,
        fixed(disk.meanLuma),
        fixed(halo.meanLuma),
      ])
    }
  }
}
const stillCount = checked.size
for (const s of motion) {
  const clip = s.clip
  assert(clip?.frames.length && s.images.length === 2)
  for (const frame of clip.frames) {
    assert.equal(frame.files.length, s.images.length)
    assert.equal(frame.hashes.length, frame.files.length)
    for (const [i, file] of frame.files.entries()) await verify('motion', file, frame.hashes[i]!)
  }
  for (const [i, v] of s.images.entries()) {
    assert.equal(v.file, clip.frames[clip.key]!.files[i])
    if (!v.residual) continue
    const still = stills.find((x) => x.id === s.id)
    assert(still, 'Missing matching still for ' + s.id)
    const fields =
      'utcMs view field structure generator air tuning crop landscape sunlight moonlight'
    for (const key of fields.split(' ')) {
      assert(Object.hasOwn(still, key), s.id + ' missing ' + key)
      assert.deepEqual(still[key], s[key], s.id + ' mismatched ' + key)
    }
    const frame = still.images.find((x) => x.key === v.key)
    assert(frame?.placement)
    assert.deepEqual(frame.choice, v.choice)
    const m = frame.placement
    pans.push([
      s.id,
      v.label,
      fixed(v.residual.mean),
      fixed(m.edgeMAE),
      fixed(m.edgeMagnitude),
      fixed(m.referenceEdgeMagnitude),
    ])
  }
}

const timings: Rows = [],
  crossings: Rows = [],
  checks: Rows = []
let windows = 0
const average = (a: number[]) => (a.length ? fixed(a.reduce((s, v) => s + v, 0) / a.length) : '—')
for (const ratio of [1, 2]) {
  const scenes = await load<OptimizationTimingResult>('gpu' + ratio)
  for (const scene of scenes) {
    const offsets: number[] = [],
      gaps: number[] = []
    assert(
      scene.rounds.length &&
        scene.rounds.every(
          (r) => r.some((t) => t.trial === 'control') && r.some((t) => t.trial === 'clear'),
        ),
    )
    for (const r of scene.rounds.flat()) {
      assert(r.timed || r.pacing)
      if (r.trial !== 'clear') {
        assert.deepEqual(r.actual.optLeft, profiles[r.trial])
        assert.equal(r.actual.optView, 'final')
        assert.equal(r.actual.maxSamples, 64)
        assert.equal(r.actual.spacingM, 350)
      }
      for (const key of ['timed', 'pacing'] as const) {
        const sample = r[key]
        if (!sample) continue
        const verified = verifyWindow(scene.interval, sample.draws, key === 'timed')
        assert.deepEqual({ ...sample, ...verified }, sample, scene.id + ' invalid ' + key)
        windows++
        for (const p of verified.peaks) {
          offsets.push(Math.abs(p.offsetMs))
          gaps.push(p.gapMs)
        }
      }
    }
    assert.deepEqual(aggregate(scene.rounds), scene.comparisons)
    if (scene.interval.peaks) {
      const { cloudy, clear } = scene.interval.peaks
      assert.equal(cloudy - clear, scene.id === 'CL06' ? -3.25 : -78.15625)
      crossings.push([
        ratio + '×',
        scene.id,
        cloudy - clear,
        fixed(Math.max(...offsets)),
        fixed(Math.max(...gaps)),
      ])
    }
  }
  for (const name of new Set(scenes.flatMap((s) => s.comparisons.map((c) => c.name)))) {
    const rows = scenes.flatMap((s) => s.comparisons.filter((c) => c.name === name))
    const passes = scenes.flatMap((s) => s.rounds[0]!.filter((t) => t.trial === name))
    const pairs = rows.flatMap((c) => c.controlDifference ?? [])
    timings.push([
      ratio + '×',
      name,
      rows.length,
      average(passes.flatMap((r) => r.warm?.volume.median ?? [])),
      average(passes.flatMap((r) => r.warm?.composite.median ?? [])),
      average(rows.flatMap((c) => c.added?.median ?? [])),
      average(pairs.map((p) => p.median)),
      pairs.length ? pairs.filter((p) => p.inconclusive).length + ' / ' + pairs.length : '—',
      fixed(Math.max(...passes.map((r) => r.solo.bytes)) / 2 ** 20),
    ])
  }
}

for (const folder of ['check', 'webkit']) {
  const { engine, version, optics } = await read(folder + '/checks.json')
  assert.equal(engine, folder === 'check' ? 'chromium' : 'webkit')
  assert(version && Array.isArray(optics) && optics.length === 44)
  const samples = optics as Record<string, number>[]
  for (const steps of [7, 18]) {
    const rows = samples.filter((r) => r.steps === steps)
    assert.equal(rows.length, 22)
    checks.push([
      engine + ' ' + version,
      steps,
      rows.length,
      ...[
        'sharedError',
        'incrementalError',
        'sharedAddedError',
        'incrementalAddedError',
        'dualError',
      ].map((k) => {
        const max = Math.max(...rows.map((r) => r[k]!))
        assert(Number.isFinite(max), k)
        return max.toPrecision(3)
      }),
    ])
  }
}
const tours = [
  ['CL23', 'Sun at the cloud edge'],
  ['CL27', 'Lunar passage'],
  ['CL22', 'Geminid through the gap'],
  ['CL24', 'Midpoint on towers'],
  ['CL31', 'Midpoint near the horizon'],
  ['CL28', 'Sunset'],
] as const
const shortcuts = tours
  .filter(([id]) => motion.some((s) => s.id === id))
  .map(([id, title]) => `<a href="motion/index.html#${id}">${title} ↗</a>`)
  .join(' ')
const photos = Object.entries({
  'check/CL23-final': 'CL23 final',
  'check/CL23-background': 'Captured sky',
  'check/CL23-saturation': 'Highlight saturation',
  'check/CL22-steps': 'Atmospheric evaluations',
  'check/desktop': 'Desktop view',
  'webkit/panel-390': 'Phone controls',
})
  .filter(([f]) => existsSync(join(root, f + '.png')))
  .map(([f, label]) => `<a href="${f}.png">${label} ↗</a>`)
  .join(' ')
const html = `<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Cloud illumination · C.5.4.3</title>
<style>:root{color-scheme:dark;background:#101113;color:#eef0f1;font:15px/1.55 system-ui}main{max-width:1120px;margin:auto;padding:12px}p{max-width:84ch}
nav{display:flex;flex-wrap:wrap;gap:12px}a{color:#b3e3ff;padding:6px 0}div{overflow:auto;margin:18px 0}table{border-collapse:collapse;white-space:nowrap;font-variant-numeric:tabular-nums}td,th{text-align:right;padding:6px 12px;border-bottom:1px solid #414346}caption,th:first-child{text-align:left}caption{font-weight:600;font-size:18px;margin-bottom:6px}</style>
<main><h1>Cloud illumination · C.5.4.3</h1><nav aria-label="Evidence"><a href="stills/index.html">Compare ${stillCount} stills</a>
<a href="motion/index.html">Play ${motion.length} synchronized clips</a><a href="gpu1/index.html">1× timings</a><a href="gpu2/index.html">2× timings</a>
<a href="check/checks.json">Chromium checks</a><a href="webkit/checks.json">WebKit checks</a></nav>
<p>Control uses Analytical lighting and Phase B air. Candidate combines Optimized lighting, Contrast air and Source highlights. Both use Linear reconstruction and Combined sampling with a ceiling of 64 and a 350 m spacing target.</p>
<nav aria-label="Jump to replay">${shortcuts}</nav>
<p>Inspect the cloud edge with the divider, then play the passage. In the Midpoint clips look for horizontal bands on the towers even when the pan measurements improve.</p>
<nav aria-label="Diagnostic images">${photos}</nav>
<h2>Sun and Moon</h2><p>The top 640 rows of each frame cover 1,280 pixels across. White requires 255 on every channel. Near white includes values at or above 250 on all channels. Mean luma is measured in display codes. The 3° region excludes the disk.</p>
${table('Source crossings', 'Scene|Treatment|White|White outside disk|Near white outside|Disk luma|3° luma', highlights)}
<h2>Placement and motion</h2><p>Control uses Screen placement. Each pan advances half a degree over frozen weather. Compare the aligned brightness change with edge error and strength in the same crop. The dense visual reference also increases lighting frequency.</p>
${table('Screen and Midpoint in display codes', 'Scene|Placement|Pan residual|Edge error|Strength|Dense strength', pans)}
<h2>GPU measurements</h2><p>Each row averages scene medians in milliseconds over its own selection. Compare a trial with its paired control in the same scenes. Warm volume and composite were measured independently while paused. Added is the live increase over Clear. Δ is the paired live difference from control.</p>
<p>Uncertain counts scenes with fewer than three pairs or a range at least as large as the absolute median difference. A dash marks unavailable comparisons. See the timing pages for individual ranges. Texture estimates exclude driver overhead.</p>
${table('By pixel ratio and treatment', 'Ratio|Trial|Scenes|Volume|Composite|Added|Δ|Uncertain|Max solo MiB', timings)}
${table('Live coverage across all meteor peaks in milliseconds', 'Ratio|Scene|Cloudy − clear|Max offset|Max gap', crossings)}
<h2>Optical checks</h2><p>T is transmission. Light measures single scattering relative to the CPU reference. Dual compares shared and separate GPU paths with both sources active and checks the return to a nearer point.</p>
${table('Maximum absolute errors', 'Engine|Steps|Paths|Shared T|Incremental T|Shared light|Incremental light|Dual', checks)}
<p>Verified ${checked.size} PNG hashes and ${windows} playback windows from raw draws.</p></main></html>`
await writeFile(join(root, 'index.html'), html)
console.log(checked.size, 'captures and', windows, 'windows verified')
