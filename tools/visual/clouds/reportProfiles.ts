// Assemble a review from the capture and timing directories, without
// pulling private weather or human preferences into the report.
import assert from 'node:assert/strict'
import { access, readFile, writeFile } from 'node:fs/promises'
import { existsSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { parseArgs } from 'node:util'
import { sha256 } from '../../release/artifact.ts'
import {
  mainProfiles,
  primaryScenes,
  verifyProfileSweep,
  type ProfileSweep,
} from './profileTiming.ts'
import {
  benchmarkLabels as profileLabels,
  benchmarkSettings as profileSettings,
  profileScenes,
  type BenchmarkProfile as Profile,
} from './profiles.ts'
import type { ProfileMotion, ProfileStills } from './reviewSpatial.ts'
import { stillMoments } from './spatialGallery.ts'
import { summary } from './passTimer.ts'

const { values } = parseArgs({ options: { out: { type: 'string' } } })
assert(values.out, 'Use --out <folder with stills, motion, gpu1 and gpu2>')
const root = resolve(values.out)
const load = async <T>(dir: string): Promise<T> =>
  JSON.parse(await readFile(join(root, dir, 'results.json'), 'utf8'))
const fixed = (x: number | undefined, digits = 2) => (x === undefined ? '—' : x.toFixed(digits))
const escape = (v: string | number) =>
  String(v).replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;')
function table(title: string, header: string, rows: (string | number)[][]) {
  return `<div class="scroll" role="region" tabindex="0" aria-label="${title}"><table><caption>${title}</caption>
    <thead><tr>${header
      .split('|')
      .map((col) => '<th scope="col">' + col + '</th>')
      .join('')}</tr></thead>
    <tbody>${rows.map(([id, ...cells]) => '<tr><th scope="row">' + escape(id!) + '</th>' + cells.map((v) => '<td>' + escape(v) + '</td>').join('') + '</tr>').join('')}</tbody></table></div>`
}
const pictures = new Set<string>()
async function verify(dir: string, file: string, hash: string) {
  const path = dir + '/' + file
  assert(
    /^(frames\/)?[\w-]+\.png$/.test(file) && !pictures.has(path),
    'Duplicate or invalid ' + path,
  )
  assert.equal(sha256(await readFile(join(root, path))), hash, 'Changed image ' + path)
  pictures.add(path)
}

type Manifest<T> = { edition: string; mode: string; variant: string; results: T }
async function captures<T>(dir: string, mode = 'stills', variant = 'integrated') {
  const data = await load<Manifest<T>>(dir)
  await access(join(root, dir, 'index.html'))
  assert.equal(data.edition, 'C.5.4.5')
  assert.equal(data.variant, variant)
  assert.equal(data.mode, mode)
  return data.results
}
const profiles = Object.keys(profileLabels) as Profile[]
const stills = await captures<ProfileStills>('stills')
const motion = await captures<ProfileMotion[]>('motion', 'motion')
function match(a: ProfileStills[number], b: ProfileStills[number] | ProfileMotion) {
  for (const k of [
    'utcMs',
    'view',
    'generator',
    'air',
    'field',
    'structure',
    'tuning',
    'sunlight',
    'moonlight',
    'landscape',
  ] as const)
    assert.deepEqual(a[k], b[k], a.id + ' ' + k)
}
const expected = profileScenes.flatMap((id) => {
  const s = stills.find((a) => a.id === id)
  assert(s && s.generator === (id === 'CL03' ? 'sculpted' : 'specialized'), id)
  return stillMoments(s.id, s.utcMs, s.view).map((m) => m.id)
})
assert.deepEqual(
  stills.map((s) => s.id),
  expected,
)
const details: (string | number)[][] = []
for (const s of stills) {
  assert.deepEqual(
    s.images.map((i) => i.key),
    [...profiles, 'dense'],
  )
  for (const a of s.images) {
    await verify('stills', a.file, a.hash)
    if (a.key === 'dense') continue
    const k = a.key as Profile
    assert.deepEqual(a.choice, profileSettings[k])
    assert.deepEqual(a.resources.widths, [profileSettings[k].width])
    assert(!a.resources.historyBytes && !a.resources.prefilterBytes)
    for (const m of [a.detail, a.tower]) {
      if (!m) continue
      assert(Object.values(m).every(Number.isFinite))
      details.push([
        s.id + (m === a.tower ? ' towers' : ''),
        a.label,
        ...[m.lumaMAE, m.edgeMAE, m.rowDelta, m.edgeMagnitude, m.referenceEdgeMagnitude].map((v) =>
          fixed(v, 3),
        ),
      ])
    }
  }
}
const count = pictures.size
const pans: string[][] = []
const ids = motion.map((m) => m.id)
assert.equal(new Set(ids).size, ids.length)
for (const id of [
  'CL24',
  'CL24Z',
  'CL24D',
  'CL31',
  'CL04',
  'CL06',
  'CL07',
  'CL08',
  'CL22',
  'CL23',
  'CL27',
  'CL34',
])
  assert(ids.includes(id), 'Missing track ' + id)
for (const s of motion) {
  const base = stills.find((k) => k.id === s.sceneId)
  assert(base && /^CL\d\d[DWZ]?$/.test(s.id))
  match(base, s)
  assert.deepEqual(
    s.images.map((i) => i.key),
    profiles,
  )
  const { frames, key, markers } = s.clip
  const middle = frames[key]!
  assert.deepEqual(
    middle.files,
    s.images.map((i) => i.file),
  )
  for (const k of ['azimuth', 'altitude', 'fov'] as const) assert.equal(middle[k], s.view[k])
  assert.equal(middle.utcMs, s.utcMs)
  if (s.track === 'crossing') {
    const peaks = markers.map((m) => frames[m.index]!.utcMs)
    assert.equal(peaks.length, 3)
    assert.equal(peaks[2]! - peaks[1]!, s.id === 'CL06' ? -3.25 : -78.15625)
  }
  for (const [i, f] of frames.entries()) {
    assert.equal(f.files.length, profiles.length)
    assert.equal(f.hashes.length, profiles.length)
    if (s.track === 'diagonal') assert.deepEqual(f.hashes, frames.at(-i - 1)!.hashes)
    for (const [j, file] of f.files.entries()) await verify('motion', file, f.hashes[j]!)
  }
  if (s.images[0]!.residual) {
    for (const k of ['residual', 'towerResidual'] as const) {
      if (!s.images[0]![k]) continue
      pans.push([
        s.id + (k === 'towerResidual' ? ' towers' : ''),
        ...s.images.map((a) => {
          const r = a[k]!
          assert.equal(r.errors.length, frames.length - 1)
          assert.equal(r.mean, r.errors.reduce((n, x) => n + x, 0) / r.errors.length)
          return fixed(r.mean, 3)
        }),
      ])
    }
  }
}
const links = [
  ['stills', 'All 17 skies'],
  ['motion', 'Synchronized motion'],
]
const rows: (string | number)[][] = []
let windows = 0
for (const dpr of [1, 2]) {
  const dir = 'gpu' + dpr
  const sweep = await load<ProfileSweep>(dir)
  assert.equal(sweep.device.dpr, dpr)
  assert.deepEqual(sweep.profiles, mainProfiles)
  assert.deepEqual(sweep.ids, primaryScenes)
  assert.deepEqual(sweep.pans, ['CL24', 'CL31'])
  assert.equal(sweep.repeats, 4)
  windows += verifyProfileSweep(sweep)
  await access(join(root, dir, 'index.html'))
  links.push([dir, dpr + '× GPU and pacing'])
  const scenes = sweep.results.filter((s) => !s.motion)
  for (const id of profiles) {
    const metrics = scenes.map((s) => s.comparisons.find((c) => c.name === id)!)
    const times = metrics.map((c) => c.added?.median)
    const trials = scenes.flatMap((s) => s.rounds.flat().filter((t) => t.trial === id))
    const maxGap = Math.max(...trials.flatMap((t) => t.pacing?.cadence?.p95 ?? []))
    const peak = Math.max(
      ...trials.flatMap((t) =>
        [t.timed, t.pacing].flatMap((x) => x?.peaks.map((v) => Math.abs(v.offsetMs)) ?? []),
      ),
    )
    const avg = times.every((v) => v !== undefined)
      ? times.reduce((a, b) => a + b, 0) / times.length
      : undefined
    // Equal weight to the day and twilight scenes and the two night crossings
    // together. Keep the grazing horizon stress case in its own column.
    const byId = (id: string) => metrics[scenes.findIndex((s) => s.id === id)]!.added?.median
    const lightMean =
      avg === undefined
        ? undefined
        : (byId('CL24')! + byId('CL04')! + (byId('CL06')! + byId('CL22')!) / 2) / 3
    rows.push([
      dpr + '×',
      profileLabels[id],
      fixed(lightMean),
      fixed(avg),
      ...times.map((v) => fixed(v)),
      fixed(maxGap),
      fixed(peak),
      fixed(Math.max(...trials.map((t) => t.solo.bytes)) / 2 ** 20, 3),
    ])
  }
}
const extras: string[] = []
for (const dir of ['variants1', 'variants2']) {
  if (!existsSync(join(root, dir, 'results.json'))) continue
  const data = await load<ProfileSweep>(dir)
  const n = verifyProfileSweep(data)
  extras.push(
    `<a href="${dir}/index.html">${data.device.dpr}× preliminary comparison · ${n} windows</a>`,
  )
}
for (const dir of ['legacy', 'baseline']) {
  if (!existsSync(join(root, dir, 'results.json'))) continue
  const data = await captures<ProfileStills>(dir, 'stills', dir)
  assert.deepEqual(
    data.map((s) => s.id),
    expected,
  )
  for (const [index, shot] of data.entries()) {
    match(stills[index]!, shot)
    assert.deepEqual(
      shot.images.map((t) => t.key),
      [...profiles.filter((k) => dir !== 'legacy' || k !== 'balanced'), 'dense'],
    )
    for (const v of shot.images) await verify(dir, v.file, v.hash)
  }
  extras.push(
    `<a href="${dir}/index.html">${dir === 'legacy' ? 'C.5.4.4b reference frames' : 'Unspecialized baseline'}</a>`,
  )
}
if (existsSync(join(root, 'filter-images/results.json'))) {
  const data = await captures<ProfileStills>('filter-images', 'stills', 'prefilter')
  for (const shot of data) {
    const ref = stills.find((s) => s.id === shot.id)
    assert(ref)
    match(ref, shot)
    for (const im of shot.images) {
      await verify('filter-images', im.file, im.hash)
      const adaptive = im.key === 'smooth' || im.key === 'balanced'
      assert.equal(im.resources.prefilterBytes, adaptive ? im.resources.diffuseBytes : 0)
    }
  }
  extras.push(
    '<a href="filter-images/index.html">Experimental prefilter on Smooth and Balanced</a>',
  )
}
for (const dir of ['chromium', 'webkit']) {
  if (!existsSync(join(root, dir, 'checks.json'))) continue
  const checks = JSON.parse(await readFile(join(root, dir, 'checks.json'), 'utf8'))
  assert.equal(checks.engine, dir)
  assert.deepEqual(
    checks.peaks.map((s: { times: number[] }) => s.times[2]! - s.times[1]!),
    [-3.25, -78.15625],
  )
  assert.equal(checks.archive.length, 11)
  extras.push(`<a href="${dir}/checks.json">${dir === 'webkit' ? 'WebKit' : 'Chromium'} checks</a>`)
}
let stages = ''
if (existsSync(join(root, 'stages/results.json'))) {
  type Probe = { stage: string; passes: Record<'composite' | 'volume', ReturnType<typeof summary>> }
  const data = await load<{
    device: { dpr: number }
    results: { id: string; draws: Probe[]; edits: ({ count: number } & Probe)[] }[]
  }>('stages')
  const samples = data.results.map((s) => {
    assert.deepEqual(
      s.draws.map((t) => t.stage),
      ['copy', 'blend', 'detect', 'beam', 'complete'],
    )
    for (const r of [...s.draws, ...s.edits])
      for (const pass of Object.values(r.passes)) assert.deepEqual(summary(pass.raw), pass)
    return [
      s.id,
      ...s.draws.map((d) => fixed(d.passes.composite.median)),
      fixed(s.draws.at(-1)!.passes.volume.median),
      ...s.edits.map((e) => fixed(e.passes.volume.median)),
    ]
  })
  stages =
    table(
      'Paused stages at ' + data.device.dpr + '× · Detail 512',
      'Scene|Copy|Blend|Detect|Beam|Complete|Volume|1 edit|8 edits|Restored',
      samples.map((s) => s.concat(Array(10 - s.length).fill('—'))),
    ) +
    '<p>The first five times each include terrain and preceding work. Volume was timed separately. Local edits also change cloud shape. These medians cannot be added. <a href="stages/results.json">Raw timings</a></p>'
}
const stillCount = stills.reduce((n, s) => n + s.images.length, 0)
const frameCount = motion.reduce((n, s) => n + s.clip.frames.length * s.images.length, 0)
const nav = (items: string[][]) =>
  items.map(([dir, title]) => `<a href="${dir}/index.html">${title} ↗</a>`).join('')
await writeFile(
  join(root, 'index.html'),
  `<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>Emberwane · Cloud rendering profiles</title>
<style>
:root{color-scheme:dark;background:#111315;color:#eceff2;font:15px/1.5 system-ui}body{max-width:1120px;margin:auto;padding:24px 16px 64px}
h1{font-weight:530;letter-spacing:-.04em;line-height:1.1;margin:.5rem 0}p{max-width:78ch;color:#bbc3ce}
a{color:#b6dcff}nav{display:flex;gap:.6rem;flex-wrap:wrap;margin:18px 0}nav a{background:#2b3238;border-radius:5px;padding:.6rem .8rem;text-decoration:none}
nav a:hover{background:#44505a}section{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(240px,100%),1fr));gap:12px}
section a{display:block;color:inherit;text-decoration:none}img{display:block;width:100%;height:auto;border-radius:6px;margin-bottom:6px}
table{border-collapse:collapse;width:100%;font-variant-numeric:tabular-nums;white-space:nowrap}td,th{text-align:right;padding:5px 8px;border-bottom:1px solid #3e454b}th:first-child,td:nth-child(2),caption{text-align:left}
caption,summary{font-weight:550;font-size:18px;padding:.6rem 0}.scroll{overflow:auto;margin-top:1.4rem}summary{cursor:pointer}
</style><main><small>EMBERWANE &nbsp; / &nbsp; C.5.4.5</small><h1>Cloud rendering profiles</h1>
<p>${count} stills · ${motion.length} synchronized tracks · ${windows} playback windows. Open a scene to switch profiles, move the divider or inspect a single frame.</p>
<nav>${nav(links)}</nav>
<section>${['CL24', 'CL04', 'CL06', 'CL34'].map((id) => `<a href="motion/index.html#${id}"><img width="1280" height="800" src="stills/${id}-detail.png" alt="">${id} · ${escape(stills.find((s) => s.id === id)!.name)} ↗</a>`).join('')}</section>
${table('Live cost above clear · GPU milliseconds', 'Density|Profile|By light|Mean|' + primaryScenes.join('|') + '|Gap p95|Peak offset|Solo MiB', rows)}
<p>By light weights day, twilight and night equally, averaging CL06 and CL22 for night. Mean includes all five scenes with equal weight, including the CL31 stress case. Compare within each pixel density. Gap shows the largest untimed p95 submission interval. Peak offset is the largest time from a measured meteor peak to a nearby draw. Both are in milliseconds. Check the ranges before ranking profiles.</p>
${table('Change after camera alignment · display codes', 'Track|' + profiles.map((k) => profileLabels[k]).join('|'), pans)}
<p>Lower change can reflect less shimmer or less detail. Look at edges in the matching stills. The diagonal path retraces the same views on the way back.</p>
<details><summary>Detail and brightness at the key moments</summary>
${table('Errors against dense Luminous · display codes', 'Scene|Profile|Brightness|Edges|Row change|Edge strength|Dense strength', details)}</details>
${stages}
<nav>${extras.join('')}</nav>
<small>Verified ${pictures.size} image hashes including ${stillCount} profile stills and ${frameCount} motion images. Timing covers short desktop trials.</small></main></html>`,
)
console.log(pictures.size, 'verified images,', windows, 'primary windows,', motion.length, 'clips')
