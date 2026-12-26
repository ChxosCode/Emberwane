// Validate the saved measurements and assemble the local review without a
// server, browser or extra rendering. Subset runs may omit entire scenes.
import assert from 'node:assert/strict'
import { existsSync } from 'node:fs'
import { access, readFile, writeFile } from 'node:fs/promises'
import { join, resolve } from 'node:path'
import { parseArgs } from 'node:util'
import { sha256 } from '../../release/artifact.ts'
import type { Shot } from './captureReview.ts'
import type { detailAtKey } from './reconstructionEvidence.ts'
import type { imageStats } from './optimizationGallery.ts'
import { profiles, verifySpatial, type SpatialTimingResult } from './spatialTiming.ts'
import { dense, stillLooks, cropFor, towerCrop, spatialClips, type Pose } from './spatialGallery.ts'
import { scoreTransmission, crops } from './spatialTransmission.ts'
import type { TransmissionStudy } from './measureSpatial.ts'

const { values } = parseArgs({ options: { out: { type: 'string' } } })
assert(values.out, 'Use --out <evidence directory>')
const root = resolve(values.out)
const read = async (path: string) => JSON.parse(await readFile(join(root, path), 'utf8'))
async function load<T>(dir: string) {
  await access(join(root, dir, 'index.html'))
  const data = await read(dir + '/results.json')
  const dpr = dir === 'gpu2' ? 2 : 1
  assert.equal(data.edition, 'C.5.4.4a')
  assert.equal(data.quality, 'standard')
  assert.equal(data.device.dpr, dpr)
  assert.equal(data.device.width, dpr * 1280)
  assert.equal(data.device.height, dpr * 800)
  const ids = data.results.map((s: { id: string }) => s.id)
  assert(ids.length && ids.length === new Set(ids).size, 'Missing or duplicate scenes')
  if (dir.startsWith('gpu')) {
    assert.deepEqual(data.ids, ids)
    assert.deepEqual(data.profiles, profiles)
  } else {
    assert.equal(data.mode, dir)
    assert.equal(data.maxSamples, 64)
    assert.equal(data.spacingM, 350)
    assert.equal(data.filter, 'varied')
  }
  return data.results as T[]
}

type Detail = Required<Awaited<ReturnType<typeof detailAtKey>>>
type Aligned = { mean: number; errors: number[] }
type Frame = (ReturnType<typeof stillLooks>[number] | typeof dense) & { file: string }
type Still = Shot & {
  images: (Frame & {
    hash: string
    detail: Detail | null
    tower: Detail | null
    stats: Awaited<ReturnType<typeof imageStats>>
  })[]
  crop: unknown
  towerCrop?: unknown
}
type Motion = Shot &
  Pick<Still, 'crop' | 'towerCrop'> & {
    track: string
    sceneId: string
    texelSteps: number[]
    images: (Frame & { residual?: Aligned; towerResidual?: Aligned })[]
    clip: { key: number; frames: (Pose & { files: string[]; hashes: string[] })[] }
  }
type Rows = (string | number)[][]
function value(x: number) {
  assert(Number.isFinite(x), 'Missing or invalid metric')
  return x.toFixed(3)
}
const mean = (a: number[]) => a.reduce((x, y) => x + y, 0) / a.length
const average = (a: number[]) => (a.length ? value(mean(a)) : '—')
const escape = (x: string | number) =>
  String(x).replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;')
function table(title: string, head: string, rows: Rows) {
  return !rows.length
    ? ''
    : `<div tabindex="0" role="region" aria-label="${title}"><table><caption>${title}</caption>
  <thead><tr>${head
    .split('|')
    .map((x) => '<th scope="col">' + x + '</th>')
    .join('')}</tr></thead>
  <tbody>${rows.map(([id, ...r]) => '<tr><th scope="row">' + escape(id!) + '</th>' + r.map((x) => '<td>' + escape(x) + '</td>').join('') + '</tr>').join('')}</tbody></table></div>`
}
const checked = new Set<string>()
async function verify(dir: string, file: string, hash: string) {
  const path = dir + '/' + file
  assert(
    /^(frames\/)?[A-Za-z0-9_-]+\.png$/.test(file) && !checked.has(path),
    'Invalid or duplicate ' + path,
  )
  assert.equal(sha256(await readFile(join(root, path))), hash, 'Changed ' + path)
  checked.add(path)
}
const sameScene = [
  'utcMs',
  'view',
  'field',
  'structure',
  'generator',
  'air',
  'tuning',
  'landscape',
  'sunlight',
  'moonlight',
] as const
function match(s: Still, t: Pick<Shot, (typeof sameScene)[number]>) {
  for (const key of sameScene) {
    assert(Object.hasOwn(s, key), s.id + ' missing ' + key)
    assert.deepEqual(s[key], t[key], s.id + ' mismatch in ' + key)
  }
}
const stills = await load<Still>('stills'),
  motion = await load<Motion>('motion')
const detail: Rows = [],
  placements: Rows = [],
  glow: Rows = [],
  pans: Rows = [],
  timings: Rows = [],
  peaks: Rows = []
for (const s of stills) {
  const id = s.id.slice(0, 4)
  assert.deepEqual(s.crop, cropFor(id))
  if (id === 'CL24') assert.deepEqual(s.towerCrop, towerCrop)
  const looks = [...stillLooks(id), dense]
  assert.deepEqual(
    s.images.map((v) => v.key),
    looks.map((v) => v.key),
  )
  for (const [i, v] of s.images.entries()) {
    assert.deepEqual(v.choice, looks[i]!.choice)
    await verify('stills', v.file, v.hash)
    if (v.key === 'dense') continue
    if (id === 'CL23') {
      const { outside, halo, disk, total } = v.stats
      assert(outside && halo && disk && outside.white + disk.white === total.white)
      glow.push([
        s.id,
        v.label,
        outside.white,
        outside.nearWhite,
        value(disk.meanLuma),
        value(halo.meanLuma),
      ])
    }
    for (const tower of id === 'CL24' ? [false, true] : [false]) {
      const m: Detail | null = tower ? v.tower : v.detail
      assert(m)
      const rows = v.key === 'control' || v.key === 'candidate' ? detail : placements
      rows.push([
        s.id + (tower ? ' towers' : ''),
        v.label,
        value(m.lumaMAE),
        value(m.edgeMAE),
        value(m.rowDelta),
        value(m.edgeMagnitude),
        value(m.referenceEdgeMagnitude),
      ])
    }
  }
}
const stillCount = checked.size
for (const s of motion) {
  const still = stills.find((f) => f.id === s.sceneId)
  const track = spatialClips.find((c) => c.id + c.suffix === s.id)
  assert(track && track.id === s.sceneId && track.track === s.track)
  if (still) {
    match(still, s)
    assert.deepEqual(still.crop, s.crop)
    assert.deepEqual(still.towerCrop, s.towerCrop)
  }
  const { frames, key } = s.clip
  assert(frames.length > 1 && frames[key])
  const { files, hashes, ...pose } = frames[key]!
  assert.deepEqual(pose, { ...s.view, utcMs: s.utcMs })
  assert.deepEqual(
    files,
    s.images.map((v) => v.file),
  )
  assert.equal(hashes.length, files.length)
  for (const [index, f] of frames.entries()) {
    assert.equal(f.files.length, s.images.length)
    assert.equal(f.hashes.length, s.images.length)
    if (s.track === 'diagonal') assert.deepEqual(f.hashes, frames.at(-index - 1)!.hashes)
    for (const [i, file] of f.files.entries()) await verify('motion', file, f.hashes[i]!)
  }
  if (s.track === 'subpixel') assert.equal(s.texelSteps.length, frames.length - 1)
  for (const v of s.images) {
    assert.deepEqual(v.choice, v.key === 'dense' ? profiles.control : profiles[v.key])
    if (!['subpixel', 'classic', 'diagonal', 'zoom'].includes(s.track)) continue
    assert(still, 'Missing matching still for ' + s.id)
    for (const tower of s.sceneId === 'CL24' ? [false, true] : [false]) {
      const r = tower ? v.towerResidual : v.residual
      assert(r && r.errors.length === frames.length - 1)
      assert.equal(mean(r.errors), r.mean)
      const byStep = [0.25, 0.5, 1].map((step) =>
        average(r.errors.filter((_, i) => s.texelSteps[i] === step)),
      )
      pans.push([
        s.id + (tower ? ' towers' : ''),
        v.label,
        r.errors.length,
        value(r.mean),
        ...byStep,
      ])
    }
  }
}
let windows = 0
for (const ratio of [1, 2]) {
  const scenes = await load<SpatialTimingResult>('gpu' + ratio)
  for (const scene of scenes) {
    windows += verifySpatial(scene)
    const still = stills.find((s) => s.id === scene.id)
    if (still) match(still, { ...scene, utcMs: scene.at })
    if (scene.interval.peaks) {
      const samples = scene.rounds
        .flat()
        .flatMap((r) => [...(r.timed?.peaks ?? []), ...(r.pacing?.peaks ?? [])])
      const { clear, cloudy } = scene.interval.peaks
      peaks.push([
        ratio + '×',
        scene.id,
        cloudy - clear,
        value(Math.max(...samples.map((p) => Math.abs(p.offsetMs)))),
        value(Math.max(...samples.map((p) => p.gapMs))),
      ])
    }
  }
  for (const name of new Set(scenes.flatMap((s) => s.comparisons.map((c) => c.name)))) {
    const cases = scenes.flatMap((s) => s.comparisons.filter((c) => c.name === name))
    const paired = cases.flatMap((c) => c.controlDifference ?? [])
    const runs = scenes.flatMap((s) => s.rounds[0]!.filter((r) => r.trial === name))
    timings.push([
      ratio + '×',
      name,
      cases.length,
      average(runs.flatMap((r) => r.warm?.volume.median ?? [])),
      average(runs.flatMap((r) => r.warm?.composite.median ?? [])),
      average(cases.flatMap((c) => c.added?.median ?? [])),
      average(paired.map((r) => r.median)),
      paired.length ? paired.filter((r) => r.inconclusive).length + ' / ' + paired.length : '—',
      value(Math.max(...runs.map((r) => r.solo.bytes)) / 2 ** 20),
    ])
  }
}
for (const engine of ['chromium', 'webkit']) {
  const data = await read((engine === 'chromium' ? 'check' : 'webkit') + '/checks.json')
  assert(data.engine === engine && data.version)
}
const links = motion
  .map((s) => `<a href="motion/index.html#${s.id}">${s.id} · ${escape(s.track)}</a>`)
  .join(' ')
const shots = ['CL24', 'CL31', 'CL22', 'CL33', 'CL34', 'CL23', 'CL23Z']
  .filter((id) => stills.some((s) => s.id === id))
  .map((id) => `<a href="stills/index.html#${id}">${id} ↗</a>`)
  .join(' ')
const cols = 'Scene|Method|Brightness error|Edge error|Row change|Strength|Dense strength'
let science = ''
if (existsSync(join(root, 'science/index.html'))) {
  const study = await read('science/results.json')
  assert(study.edition === 'C.5.4.4a' && study.steps === 1280 && study.checkSteps === 640)
  let rays = 0
  for (const s of study.results as TransmissionStudy[]) {
    assert.deepEqual(s.crop, crops[s.id])
    assert.equal(s.pixels.length, s.rays)
    assert.equal(new Set(s.pixels).size, s.rays)
    assert.equal(s.reference.length, s.rays)
    assert.deepEqual(
      s.rows.map((r) => r.profile),
      study.choices,
    )
    const still = stills.find((f) => f.id === s.id)
    if (still) {
      assert.deepEqual(s.view, still.view)
      assert.equal(s.utcMs, still.utcMs)
      assert.deepEqual(s.weather, {
        ...still.field,
        morphology: { version: 1, generator: still.generator, ...still.structure },
      })
    }
    for (const { profile, choice, codes, format, ...result } of s.rows) {
      assert(['RGBA16F', 'RGBA8'].includes(format))
      assert.deepEqual(choice, profiles[profile])
      assert.deepEqual(result, scoreTransmission(codes, s.reference, s.comparison))
    }
    rays += s.rays
  }
  assert.equal(rays, study.rays)
  science = `<a href="science/index.html">Transmission · ${rays.toLocaleString('en-US')} rays</a>`
}
if (existsSync(join(root, 'width-repeat/index.html'))) {
  const repeat = await read('width-repeat/results.json')
  assert(repeat.edition === 'C.5.4.4a' && repeat.device.dpr === 2)
  for (const s of repeat.results as SpatialTimingResult[]) windows += verifySpatial(s)
  science += ' <a href="width-repeat/index.html">384 px · Linear repeat at 2×</a>'
}
const html = `<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>Spatial reconstruction · C.5.4.4a</title>
<style>:root{color-scheme:dark;background:#101113;color:#eef0f1;font:15px/1.55 system-ui}main{max-width:1150px;margin:auto;padding:12px}p{max-width:84ch}
nav{display:flex;flex-wrap:wrap;gap:6px 16px}a{color:#b3e3ff;padding:5px 0}div{overflow:auto;margin:18px 0}table{border-collapse:collapse;white-space:nowrap;font-variant-numeric:tabular-nums}td,th{text-align:right;padding:6px 10px;border-bottom:1px solid #414346}caption,th:first-child,td:nth-child(2){text-align:left}caption{font-weight:600;font-size:18px}</style>
<main><h1>Spatial reconstruction · C.5.4.4a</h1>
<nav aria-label="Comparisons"><a href="stills/index.html">Compare ${stillCount} stills</a><a href="motion/index.html">Replay ${motion.length} clips</a><a href="gpu1/index.html">1× timings</a><a href="gpu2/index.html">2× timings</a>${science}</nav>
<p>Configuration B uses Screen at 512 px with Linear reconstruction. Candidate uses 75% blue noise, Angular footprint and Adaptive reconstruction at 384 px. Both use Combined at up to 64 samples and a 350 m spacing target.</p>
<nav aria-label="Study checks"><a href="check/desktop.png">Desktop</a><a href="webkit/panel-390.png">Phone controls</a><a href="check/CL24-final.png">Towers</a><a href="check/CL24-edges.png">Edges</a><a href="check/CL24-pattern.png">Pattern</a><a href="check/checks.json">Chromium checks</a><a href="webkit/checks.json">WebKit checks</a></nav>
<h2>Detail and horizontal bands</h2>
<nav aria-label="Selected stills">${shots}</nav>
<p>Brightness and edge errors compare each crop to the same dense Configuration B in display codes. Row change measures differences between adjacent rows’ mean signed errors. Inspect the towers separately from the CL24 horizon.</p>
${table('Main pair against Dense B', cols, detail)}
<details><summary>Placement, resolution and filter trials</summary>${table('Individual comparisons', cols, placements)}</details>
<h2>Movement</h2><nav aria-label="Individual replays">${links}</nav>
<p>These values measure mean absolute brightness change after alignment. Subpixel steps refer to Configuration B texels. A low residual can hide blur or persistent stripes. Only frozen skies have alignment scores.</p>
${table('Camera movement in display codes', 'Track|Method|Steps|Mean|¼ texel|½ texel|1 texel', pans)}
${table('CL23 highlights outside the solar disk', 'Pose|Method|White pixels|Near white (≥250)|Disk mean|3° mean', glow)}
<h2>Rendering cost</h2>
<p>Each row averages scene medians in milliseconds across its own selection. Volume and composite are separate paused draws. Added measures live GPU cost over Clear. Δ compares paired live medians to Configuration B. Uncertain counts scenes with fewer than three pairs or a range as large as the effect. A dash marks unavailable values.</p>
${table('Timing and texture memory', 'Ratio|Trial|Scenes|Volume|Composite|Added|Δ|Uncertain|Max solo MiB', timings)}
${table('Meteor peaks in milliseconds', 'Ratio|Scene|Cloudy − clear|Max offset|Max gap', peaks)}
<p>Verified ${checked.size} image hashes and ${windows} playback windows.</p></main></html>`
await writeFile(join(root, 'index.html'), html)
console.log(checked.size, 'captures and', windows, 'windows verified')
