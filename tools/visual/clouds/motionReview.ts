// Offline, time-stepped image pairs. Capture speed is unrelated to live rendering cost.
import assert from 'node:assert/strict'
import { mkdir, writeFile } from 'node:fs/promises'
import { dirname, join, resolve } from 'node:path'
import { parseArgs } from 'node:util'
import { chromium, expect, type Page } from '@playwright/test'
import { sha256 } from '../../release/artifact.ts'
import { panResidual } from './panResidual.ts'

const fps = 24
const count = 48
const viewport = { width: 1280, height: 800 }
const shots = [
  {
    id: 'CL02',
    name: 'Daylight',
    cue: 'Frozen sky · 12°/s pan',
    detail: 'Follow the texture on the tops of the banks, then the detached columns above them.',
    rate: 0,
    pan: 12,
    key: 24,
  },
  {
    id: 'CL03',
    name: 'Wind shear',
    cue: 'Fixed camera · 60×',
    detail: 'Watch the steps above the mountain ridge as the low and high layers pass each other.',
    rate: 60,
    pan: 0,
    key: 0,
  },
  {
    id: 'CL06',
    name: 'Moonlit Geminids',
    cue: 'Fixed camera · ¼×',
    detail: 'Follow the faint streak below and left of the Moon as it reaches the cloud edge.',
    rate: 0.25,
    pan: 0,
    key: 24,
  },
]

async function capture(page: Page, shot: (typeof shots)[number]) {
  const { id, key, pan, rate } = shot
  const initial = await page.evaluate(async (id) => {
    const s = window.cloudStudy
    if (s.playing) s.toggle()
    await s.select(id)
    s.resetView()
    await s.settle()
    return {
      scene: s.scene.id,
      start: s.scene.startUtcMs,
      at: s.scene.peakMs,
      view: { ...s.view },
      field: s.settings.field,
    }
  }, id)
  assert.equal(initial.scene, id)
  assert(initial.field)
  if (id === 'CL06') {
    assert.equal(initial.at, 7991)
    assert.equal(initial.field.seed, 126)
  }
  const frames = []
  const images: string[][] = []
  for (let i = 0; i < count; i++) {
    const seconds = (i - key) / fps
    const elapsed = initial.at + rate * seconds * 1000
    const view = { ...initial.view, azimuth: initial.view.azimuth + pan * seconds }
    const utcMs = initial.start + elapsed
    const pair = []
    const hashes = []
    for (const method of ['B', 'C'] as const) {
      const state = await page.evaluate(
        async ({ method, elapsed, view }) => {
          const s = window.cloudStudy
          Object.assign(s.settings, { quality: 'standard', method, other: 'off', split: false })
          Object.assign(s.view, view)
          s.seek(elapsed)
          await s.settle()
          if (!s.ready || s.playing || s.settings.method !== method || s.settings.split)
            throw Error(s.error || 'Unexpected cloud study state')
          return { utcMs: s.utcMs, view: { ...s.view }, field: s.settings.field }
        },
        { method, elapsed, view },
      )
      assert.deepEqual(state, { utcMs, view, field: initial.field })
      const bytes = await page.screenshot({ type: 'jpeg', quality: 96 })
      hashes.push(sha256(bytes))
      pair.push(bytes.toString('base64'))
    }
    assert.notEqual(hashes[0], hashes[1], id + ' lost the comparison')
    frames.push({ utcMs, view, hashes })
    images.push(pair)
  }
  for (const side of [0, 1])
    assert(new Set(frames.map((f) => f.hashes[side])).size > 1, id + ' is frozen')
  console.log(id, frames.length, 'matched pairs', shot.cue)
  return { metadata: { ...shot, initial, frames }, images }
}

// Draw the two decoded frames together. A slow decoder may drop a pair during
// playback but can never put two different moments on opposite sides.
function gallery(data: Awaited<ReturnType<typeof capture>>[]) {
  const payload = JSON.stringify({ fps, data }).replaceAll('<', '\\u003c')
  return `<!doctype html>
<html lang="en">
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>Cloud motion · Emberwane</title>
<style>
*{box-sizing:border-box}body{color-scheme:dark;background:#101113;color:#f5f4f2;font:16px/1.5 system-ui;margin:0 auto;padding:clamp(12px,2.5vw,36px);max-width:2640px}
h1{font-size:clamp(19px,2vw,26px);margin:0;font-weight:600}b{font-weight:600}
header,section,footer{display:flex;flex-wrap:wrap;align-items:center;gap:10px 16px;justify-content:space-between}
small,output,footer{color:#b9bec6;font-size:14px;font-variant-numeric:tabular-nums}
main{display:flex;gap:10px;margin:14px auto}figure{flex:1;min-width:0;margin:0 auto;max-width:1280px}
canvas{display:block;width:100%;height:auto}figcaption{font-weight:500;margin-bottom:5px}
nav{display:flex;gap:6px;flex-wrap:wrap}
button,select{background:#2a2c31;color:inherit;border:0;border-radius:5px;font:inherit;padding:9px 13px;cursor:pointer}
button:first-child{background:#f1f0ed;color:#141517;min-width:80px}button:hover,select:hover{filter:brightness(1.15)}
input{flex:1;min-width:160px;width:100%;accent-color:#eeeee9;cursor:pointer}
footer{margin-top:10px}p{margin:12px 0 0}output{display:block}
@media(max-width:760px){main{flex-direction:column}figure{width:100%}}
</style>
<header><div><small>Emberwane · C.5.1</small><h1>Cloud motion</h1></div>
<nav><select id="scene" aria-label="Scene"></select>
<select id="mode" aria-label="Compare views"><option>Side by side</option><option>Standard</option><option>Reference</option></select></nav></header>
<p id="detail"></p>
<main>
<figure><figcaption>Standard</figcaption><canvas width="1280" height="800" aria-label="Standard cloud rendering"></canvas></figure>
<figure><figcaption>Reference</figcaption><canvas width="1280" height="800" aria-label="Higher sample count, same cloud field"></canvas></figure>
</main>
<section><nav><button id="play">Play</button><button id="prev">Previous</button><button id="next">Next</button><button id="key">Key moment</button></nav>
<input id="position" aria-label="Frame" type="range" min="0" max="${count - 1}">
<output id="readout"></output></section>
<footer><span id="cue"></span><span>Stepped JPEG pairs · ${fps} fps replay · Unrelated to live GPU speed</span></footer>
<script id="pairs" type="application/json">${payload}</script>
<script>
const { fps, data } = JSON.parse(document.getElementById('pairs').textContent)
const el = id => document.getElementById(id)
const scene = el('scene'), position = el('position'), play = el('play')
const contexts = Array.from(document.querySelectorAll('canvas'), c => c.getContext('2d'))
data.forEach(({metadata:m}) => scene.add(new Option(m.id + ' · ' + m.name)))
const clip = () => data[scene.selectedIndex]
let playing = false, start = 0, index = 0, revision = 0, busy = false
function pause(){
  playing = false
  play.textContent = 'Play'
}
async function draw(n) {
  const request = ++revision, {metadata:m,images} = clip()
  busy = true
  index = (n + images.length) % images.length
  position.value = index
  const frames = images[index].map(bytes => {
    const img = new Image()
    img.src = 'data:image/jpeg;base64,' + bytes
    return img
  })
  try {
    await Promise.all(frames.map(img => img.decode()))
    if (request !== revision) return
    frames.forEach((img,j) => contexts[j].drawImage(img,0,0))
    const f = m.frames[index]
    el('readout').textContent = (index+1) + ' / ' + images.length + ' · ' +
      new Date(f.utcMs).toISOString().slice(11,23) + ' UTC · Az ' + f.view.azimuth.toFixed(1) + '°'
  } catch {
    if (request === revision) { pause(); el('readout').textContent = 'Image unavailable' }
  } finally {
    if (request === revision) busy = false
  }
}
function seek(n){pause(); draw(n)}
function tick(now){
  if (!playing) return
  const frame = Math.max(0,Math.floor((now-start)*fps/1000)) % clip().images.length
  if (!busy && frame !== index) draw(frame)
  requestAnimationFrame(tick)
}
play.onclick = () => {
  if (playing) return pause()
  start = performance.now() - index*1000/fps
  playing = true
  play.textContent = 'Pause'
  requestAnimationFrame(tick)
}
el('prev').onclick = () => seek(index-1)
el('next').onclick = () => seek(index+1)
el('key').onclick = () => seek(clip().metadata.key)
position.oninput = () => seek(position.valueAsNumber)
el('mode').onchange = e => {
  const selected = e.target.selectedIndex
  document.querySelectorAll('figure').forEach((f,i) => f.hidden = selected > 0 && i+1 !== selected)
}
scene.onchange = () => {
  const m = clip().metadata
  el('detail').textContent = m.detail
  el('cue').textContent = m.cue + ' · Weather seed ' + m.initial.field.seed
  seek(0)
}
scene.onchange()
</script></html>`
}

const { values } = parseArgs({
  options: { url: { type: 'string', default: 'http://127.0.0.1:5196/' }, out: { type: 'string' } },
})
const url = new URL(values.url)
assert(
  url.protocol === 'http:' &&
    ['localhost', '127.0.0.1'].includes(url.hostname) &&
    !url.password &&
    !url.username,
  'Use a local study URL',
)
url.search = '?phase=c5'
assert(values.out, 'Pass --out <new folder>')
const out = resolve(values.out)
await mkdir(dirname(out), { recursive: true })
await mkdir(out)
const browser = await chromium.launch({
  args: [
    '--enable-gpu',
    ...(process.platform === 'darwin' ? ['--use-gl=angle', '--use-angle=metal'] : []),
  ],
})
try {
  const page = await browser.newPage({ viewport, deviceScaleFactor: 1, reducedMotion: 'reduce' })
  const errors: string[] = []
  const warnings = new Set<string>()
  page.on('pageerror', (e) => errors.push(e.message))
  page.on('console', (m) => {
    if (m.type() === 'error') errors.push(m.text())
    if (m.type() === 'warning') warnings.add(m.text())
  })
  page.on('response', (r) => {
    if (r.status() >= 400) errors.push(r.status() + ' ' + r.url())
  })
  await page.goto(url.href)
  await expect(page).toHaveURL(url.href)
  await expect(page).toHaveTitle(/Cloud study/i)
  await expect(page.locator('canvas')).toBeVisible()
  await page.waitForFunction(() => window.cloudStudy?.ready || window.cloudStudy?.error)
  await page.evaluate(() => window.cloudStudy.settle())
  await page.keyboard.press('h')
  await expect(page.locator('.study-controls')).toBeHidden()
  const clips = []
  for (const shot of shots) clips.push(await capture(page, shot))
  const pan = clips.find((c) => c.metadata.id === 'CL02')!
  const residual = await page.evaluate(panResidual, {
    pairs: pan.images,
    altitude: pan.metadata.initial.view.altitude,
    fov: pan.metadata.initial.view.fov,
    step: pan.metadata.pan / fps,
  })
  await writeFile(join(out, 'pan.json'), JSON.stringify(residual, null, 2))
  await expect(page.locator('vite-error-overlay')).toHaveCount(0)
  assert.deepEqual(errors, [])
  const metadata = {
    chromium: browser.version(),
    viewport,
    fps,
    methods: ['Standard', 'Reference'],
    warnings: [...warnings],
    clips: clips.map((c) => c.metadata),
  }
  await writeFile(join(out, 'motion.json'), JSON.stringify(metadata, null, 2))
  await writeFile(join(out, 'motion.html'), gallery(clips))
  console.log(join(out, 'motion.html'))
} finally {
  await browser.close()
}
