// Offline review entry point. Only read local evidence saved by these tools.
import assert from 'node:assert/strict'
import { readFile, writeFile, access } from 'node:fs/promises'
import { resolve, join } from 'node:path'
import { parseArgs } from 'node:util'
import { sha256 } from '../../release/artifact.ts'
import type { detailAtKey, Variant } from './reconstructionEvidence.ts'
import type { Capture } from './gallery.ts'
import { verifyWindow } from './reconstructionTiming.ts'
import type { TimingResult } from './timeReconstruction.ts'

const { values } = parseArgs({ options: { out: { type: 'string' } } })
assert(values.out, 'Use --out <directory containing stills, motion, gpu1 and gpu2>')
const dir = resolve(values.out)
type Image = Variant & {
  file: string
  hash?: string
  detail?: Awaited<ReturnType<typeof detailAtKey>>
  residual?: { mean: number }
}
type Shot = Omit<Capture, 'images' | 'clip'> & {
  images: Image[]
  profile: { light: string; air: string }
  field: unknown
  view: unknown
  generator: string
  structure: unknown
  sunlight: boolean
  moonlight: boolean
  air: unknown
  tuning: unknown
  landscape: string
  crop?: unknown
  clip?: { frames: { files: string[]; hashes: string[] }[] }
}
async function load<T>(folder: string): Promise<T[]> {
  await access(join(dir, folder, 'index.html'))
  const data = JSON.parse(await readFile(join(dir, folder, 'results.json'), 'utf8'))
  assert(data.results?.length)
  const ratio = folder === 'gpu2' ? 2 : 1
  assert.equal(data.device.dpr, ratio)
  assert.equal(data.device.width, 1280 * ratio)
  assert.equal(data.device.height, 800 * ratio)
  return data.results
}
const stills = await load<Shot>('stills')
const motion = await load<Shot>('motion')
let files = 0
async function verify(folder: string, file: string, hash?: string) {
  assert(/^(frames\/)?[a-zA-Z0-9_-]+\.png$/.test(file))
  assert.equal(sha256(await readFile(join(dir, folder, file))), hash, 'Different capture ' + file)
  files++
}
for (const shot of stills)
  for (const image of shot.images) await verify('stills', image.file, image.hash)
const stillCount = files
for (const shot of motion) {
  assert(shot.clip?.frames.length)
  for (const frame of shot.clip.frames) {
    assert.equal(frame.files.length, shot.images.length)
    for (const [i, file] of frame.files.entries()) await verify('motion', file, frame.hashes[i])
  }
}
const escape = (s: string) =>
  s.replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;')
const line = (cells: string[]) =>
  '<tr>' + cells.map((v) => '<td>' + escape(v) + '</td>').join('') + '</tr>'
const gains: string[] = []
for (const shot of motion) {
  const still = stills.find((s) => s.id === shot.id)
  for (const image of shot.images) {
    if (!image.residual) continue
    assert(still, 'Missing still for ' + shot.id)
    for (const key of [
      'profile',
      'field',
      'utcMs',
      'crop',
      'view',
      'generator',
      'structure',
      'air',
      'tuning',
      'sunlight',
      'moonlight',
      'landscape',
    ] as const)
      assert.deepEqual(shot[key], still[key], shot.id + ' mismatched ' + key)
    const d = still.images.find(
      (s) => s.detail && s.format === image.format && s.filter === image.filter,
    )!.detail!
    gains.push(
      line([
        shot.id,
        image.label,
        image.residual.mean.toFixed(3),
        d.lumaMAE.toFixed(3),
        d.edgeMAE.toFixed(3),
        d.edgeMagnitude.toFixed(3),
        d.referenceEdgeMagnitude.toFixed(3),
      ]),
    )
  }
}

const passes: string[] = []
const crossings: string[] = []
const ms = (x?: number) => (x === undefined ? '—' : x.toFixed(2))
let runs = 0
for (const folder of ['gpu1', 'gpu2']) {
  const scenes = await load<TimingResult>(folder)
  const ratio = folder === 'gpu1' ? '1×' : '2×'
  for (const scene of scenes) {
    const offsets: number[] = [],
      gaps: number[] = []
    for (const trial of scene.rounds.flat()) {
      if (trial.trial && trial.split) {
        const pass = trial.rebuilt ?? trial.warm
        passes.push(
          line([
            ratio + ' · ' + scene.id,
            trial.trial.profile + ' · ' + trial.trial.filter,
            trial.solo.diffuseFormat,
            ms(pass?.sky.median),
            ms(pass?.field?.median),
            ms(pass?.volume.median),
            ms(pass?.composite.median),
            ms(trial.warm?.combined.median),
            ms(trial.rebuilt?.combined.median),
            (trial.solo.bytes / 2 ** 20).toFixed(2),
            (trial.split.bytes / 2 ** 20).toFixed(2),
          ]),
        )
      }
      for (const key of ['timed', 'pacing'] as const) {
        const sample = trial[key]
        if (!sample) continue
        const result = verifyWindow(scene.interval, sample.draws, key === 'timed')
        runs++
        if (key === 'timed')
          for (const peak of result.peaks) {
            offsets.push(Math.abs(peak.offsetMs))
            gaps.push(peak.gapMs)
          }
      }
    }
    if (offsets.length)
      crossings.push(
        line([
          ratio,
          scene.id,
          String(offsets.length / 3),
          Math.max(...offsets).toFixed(2) + ' ms',
          Math.max(...gaps).toFixed(2) + ' ms',
        ]),
      )
  }
}
const photo = stills.find((s) => s.id === 'CL24') ?? stills[0]!
const clip = motion.find((s) => s.id === 'CL27') ?? motion[0]!
const html = `<!doctype html>
<html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>Cloud reconstruction · Emberwane C.5.4.1</title>
<style>
*{box-sizing:border-box} :root{color-scheme:dark;background:#101113;color:#f3f4f5;font:15px/1.52 system-ui}
body{max-width:1100px;margin:auto;padding:clamp(14px,4vw,48px)} h1,h2{font-weight:550;line-height:1.2;letter-spacing:-.02em}
small,p{color:#c3c7cd} p{max-width:85ch} nav{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(340px,100%),1fr));gap:16px;margin:20px 0}
a{color:inherit}nav a{background:#202226;text-decoration:none;padding:0 0 14px;border-radius:4px;overflow:hidden}
nav a:hover{background:#303438}nav strong,nav small{display:block;margin:0 16px}nav strong{font-size:18px;font-weight:550}
img{width:100%;aspect-ratio:8/5;margin-bottom:8px}.wrap{overflow:auto}table{border-collapse:collapse;width:100%;font-variant-numeric:tabular-nums}
td,th{white-space:nowrap;border-bottom:1px solid #32353a;padding:7px 10px;text-align:right}td:nth-child(-n+2),th:nth-child(-n+2){text-align:left}tbody tr:nth-child(4n){background:#1e2024}h2{margin-top:30px}
</style>
<main><small>EMBERWANE / CLOUD STUDY C.5.4.1</small><h1>Cloud reconstruction</h1>
<p>Compare Existing and Linear with the same texture format. Try CL24 for distant bands, CL23 for bright edges and CL22 for the Geminid through a moving gap.</p>
<nav>
<a href="stills/index.html"><img alt="" src="stills/${photo.images[1]!.file}"><strong>Compare stills ↗</strong><small>${stills.length} scenes · ${stillCount} lossless images including references</small></a>
<a href="motion/index.html"><img alt="" src="motion/${clip.images[1]!.file}"><strong>Replay motion ↗</strong><small>${motion.length} clips · ${files - stillCount} synchronized images including peak instants</small></a>
</nav>
<h2>Stability and detail</h2>
<p>Pan measures the brightness change after aligning consecutive views. Compare edge strength with the denser reference to check for blur. Errors compare each filter with its own reference. All values use display codes out of 255. <a href="stills/results.json">Still data</a> · <a href="motion/results.json">Motion data</a></p>
<div class="wrap"><table><thead><tr><th>Scene</th><th>Format · filter</th><th>Pan</th><th>Luma error</th><th>Edge error</th><th>Edges</th><th>Ref. edges</th></tr></thead><tbody>${gains.join('')}</tbody></table></div>
<h2>Playback cost</h2>
<p>See the individual paired GPU results and ranges for <a href="gpu1/index.html">1× resolution</a> and <a href="gpu2/index.html">2× resolution</a>. Each cloudy run shares a time interval with its clear counterpart.</p>
<details><summary>Paused GPU passes and texture memory</summary>
<p>Median milliseconds per draw. Volume includes the grid rebuild when active. Warm and Rebuilt time complete draws separately. Never sum these measurements. Texture estimates in MiB include the sky capture and cloud resources. A dash means unavailable or inapplicable.</p>
<div class="wrap"><table><thead><tr><th>Scene</th><th>Profile · filter</th><th>Format</th><th>Sky</th><th>Grid</th><th>Volume</th><th>Blend</th><th>Warm</th><th>Rebuilt</th><th>Solo MiB</th><th>Split MiB</th></tr></thead><tbody>${passes.join('')}</tbody></table></div>
</details>
<h2>Meteor coverage</h2>
<p>Worst offset from any measured peak to the closest live GPU sample and largest gap around a peak. The replay gallery includes separate exact captures. A submitted meteor may be obscured.</p>
<div class="wrap"><table><thead><tr><th>Ratio</th><th>Scene</th><th>GPU windows</th><th>Peak offset</th><th>Gap</th></tr></thead><tbody>${crossings.join('')}</tbody></table></div>
</main></html>`
await writeFile(join(dir, 'index.html'), html, { flag: 'wx' })
console.log(files, 'lossless images verified,', runs, 'playback windows validated.')
