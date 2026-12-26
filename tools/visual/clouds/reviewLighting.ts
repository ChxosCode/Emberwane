// Render complete, matched solo views. The offline gallery can wipe between
// them without resampling either side of the live comparison.
import assert from 'node:assert/strict'
import { mkdir, writeFile } from 'node:fs/promises'
import { dirname, join, resolve } from 'node:path'
import { parseArgs } from 'node:util'
import { chromium, expect, type Page } from '@playwright/test'
import { installProbe } from '../../release/performance/probe.ts'
import { sha256 } from '../../release/artifact.ts'
import { gallery, type Capture } from './gallery.ts'
import { defaultTuning, renderingLabel, type LightingView } from './lighting.ts'
import { advanced, clips, control, sequence, stillViews, type Clip } from './lightingSequence.ts'
import { measureLighting } from './lightingTiming.ts'
import { lightingIndex } from './lightingIndex.ts'
import { repetitions } from './passTimer.ts'

const { values } = parseArgs({
  options: {
    url: { type: 'string', default: 'http://127.0.0.1:5196/' },
    out: { type: 'string' },
    mode: { type: 'string', default: 'capture' },
    dpr: { type: 'string', default: '1' },
    samples: { type: 'string', default: '6' },
    atmosphere: { type: 'boolean' },
    frames: { type: 'string', default: '24' },
    scenes: { type: 'string' },
  },
})
const url = new URL(values.url)
assert(
  url.protocol === 'http:' &&
    ['localhost', '127.0.0.1'].includes(url.hostname) &&
    !url.username &&
    !url.password,
  'Use a loopback study URL',
)
url.search = '?phase=c53'
const { mode } = values,
  dpr = Number(values.dpr),
  samples = Number(values.samples),
  count = Number(values.frames)
assert(
  values.out &&
    ['capture', 'motion', 'timing', 'index'].includes(mode) &&
    [1, 2].includes(dpr) &&
    Number.isInteger(samples) &&
    samples >= 3 &&
    samples <= 48 &&
    Number.isInteger(count) &&
    count >= 8 &&
    count <= 96 &&
    count % 2 === 0,
  'Use --out <new folder> [--mode capture|motion|timing|index] [--dpr 1|2] [--scenes CL02,CL04] [--samples 3…48] [--frames 8…96 even]',
)
const out = resolve(values.out)
const ids = Array.from({ length: 30 }, (_, i) => 'CL' + String(i + 1).padStart(2, '0'))
const requested =
  values.scenes?.split(',') ??
  (mode === 'motion'
    ? [...new Set(clips.map((c) => c.id))]
    : mode === 'timing'
      ? ['CL02', 'CL04', 'CL06']
      : ids)
assert(
  requested.every(
    (id) =>
      ids.includes(id) &&
      (mode !== 'motion' || clips.some((c) => c.id === id)) &&
      (mode !== 'timing' || id !== 'CL12'),
  ) && new Set(requested).size === requested.length,
  'Choose unique scene IDs. Motion supports CL02, CL16, CL28, CL27, CL22 and CL06. CL12 has no timed cloud pass.',
)

async function select(page: Page, id: string, generator: 'sculpted' | 'specialized') {
  const shot = await page.evaluate(
    async ({ id, generator, tuning }) => {
      const s = window.cloudStudy
      if (s.playing) s.toggle()
      await s.select(id)
      s.resetView()
      if (!s.settings.lightingLeft || !s.ready || s.scene.id !== id)
        throw Error(s.error || 'Expected C.5.3 ' + id)
      Object.assign(s.settings, {
        left: generator,
        method: 'B',
        quality: 'standard',
        split: false,
        compare: 'combined',
        diagnostic: 'final',
        isolation: 'both',
        frozen: null,
        tuning,
      })
      s.seek(s.scene.peakMs)
      await s.settle()
      return {
        name: s.scene.name,
        notes: s.scene.detail,
        landscape: s.landscape,
        utcMs: s.utcMs,
        view: { ...s.view },
        field: s.settings.field!,
        structure: s.settings.structure,
        tuning: s.settings.tuning,
        air: s.settings.air,
        sunlight: s.sunlight,
        moonlight: s.moonlight,
      }
    },
    { id, generator, tuning: defaultTuning() },
  )
  if (id === 'CL06' || id === 'CL22') {
    assert.equal(shot.utcMs, Date.parse('2024-12-14T08:06:07.991Z'))
    assert.equal(shot.field.seed, 126)
  }
  return { ...shot, id, generator, seed: shot.field.seed }
}
type Shot = Awaited<ReturnType<typeof select>>

async function show(p: Page, s: Shot, v: LightingView, utcMs = s.utcMs, azimuth = s.view.azimuth) {
  const view = { ...s.view, azimuth }
  const state = await p.evaluate(
    async ({ v, utcMs, view }) => {
      const study = window.cloudStudy
      study.settings.lightingLeft = v
      Object.assign(study.view, view)
      study.seek(utcMs - study.scene.startUtcMs)
      await study.settle()
      const cfg = study.settings
      if (
        !study.ready ||
        study.playing ||
        cfg.method !== 'B' ||
        cfg.diagnostic !== 'final' ||
        cfg.split ||
        cfg.quality !== 'standard' ||
        cfg.isolation !== 'both' ||
        cfg.frozen
      )
        throw Error(study.error || 'Mismatched lighting study')
      const resources = window.cloudResources!()
      if (resources.atlas === 'Unavailable')
        throw Error('Lighting atlas unavailable for ' + v.light)
      return {
        actual: {
          id: study.scene.id,
          view: { ...study.view },
          utcMs: study.utcMs,
          generator: cfg.left,
          profile: cfg.lightingLeft,
          structure: cfg.structure,
          field: cfg.field,
          tuning: cfg.tuning,
          air: cfg.air,
          sunlight: study.sunlight,
          moonlight: study.moonlight,
        },
        resources,
      }
    },
    { v, utcMs, view },
  )
  assert.deepEqual(state.actual, {
    id: s.id,
    view,
    utcMs,
    generator: s.generator,
    profile: v,
    structure: s.structure,
    field: s.field,
    tuning: s.tuning,
    air: s.air,
    sunlight: s.sunlight,
    moonlight: s.moonlight,
  })
  return state.resources
}

async function stills(p: Page, s: Shot) {
  const images = []
  for (const v of stillViews) {
    const resources = await show(p, s, v)
    const file = [s.id, s.generator, v.light, v.air].join('-') + '.png'
    const hash = sha256(await p.screenshot({ path: join(out, file) }))
    images.push({ ...v, resources, label: renderingLabel(v), file, hash, difference: null })
  }
  if (s.id === 'CL12')
    assert.equal(new Set(images.map((i) => i.hash)).size, 1, 'Lighting changed clear sky')
  const name =
    s.id === 'CL03'
      ? s.name + ' · ' + (s.generator === 'sculpted' ? 'Sculpted' : 'Specialized')
      : s.name
  console.log(s.id, name, images.length, 'matched images')
  return { ...s, id: s.id + (s.generator === 'sculpted' ? 'S' : ''), name, images }
}

async function measuredPeaks(page: Page) {
  const button = (name: string) => page.getByRole('button', { name, exact: true })
  await page.keyboard.press('h')
  await button('Adjust clouds').click()
  await button('Readings').click()
  await button('Measure meteor').click()
  const peaks = []
  for (const label of ['Emission peak', 'Clear peak', 'Cloudy peak']) {
    await expect(button(label)).toBeEnabled()
    const utcMs = Number(await button(label).getAttribute('data-utc'))
    assert(utcMs > 0, 'Missing measured ' + label)
    peaks.push({ label, utcMs })
  }
  await page.keyboard.press('h')
  await expect(page.locator('.study-controls')).toBeHidden()
  return peaks
}

async function motion(p: Page, s: Shot, c: Clip) {
  const peaks = c.crossing ? await measuredPeaks(p) : []
  const { positions, key, markers } = sequence(c, s.utcMs, s.view.azimuth, count, peaks)
  const frames: { utcMs: number; azimuth: number; files: string[]; hashes: string[] }[] = []
  const id = c.crossing && s.id === 'CL22' ? 'CL22M' : s.id
  const views = [control, ...advanced]
  for (const [i, { utcMs, azimuth }] of positions.entries()) {
    const files = [],
      hashes = []
    for (const v of views) {
      await show(p, s, v, utcMs, azimuth)
      const file = ['frames/' + id, v.light, String(i).padStart(2, '0')].join('-') + '.jpg'
      const data = await p.screenshot({ type: 'jpeg', quality: 95, path: join(out, file) })
      files.push(file)
      hashes.push(sha256(data))
    }
    frames.push({ utcMs, azimuth, files, hashes })
  }
  const images = views.map((v, i) => {
    assert(new Set(frames.map((f) => f.hashes[i])).size > 1, 'Static clip ' + id + ' ' + v.light)
    return { ...v, label: renderingLabel(v), file: frames[key]!.files[i]!, difference: null }
  })
  console.log(id, c.cue, frames.length, 'matched frames')
  const notes = c.crossing
    ? 'Slow motion with extra frames at measured peaks. The time between captures varies.'
    : ''
  return {
    ...s,
    id,
    name: c.crossing ? c.cue : s.name,
    notes: [c.cue, notes, s.notes].join(' '),
    clip: { key, markers, fps: count / 2, frames },
    images,
  }
}

async function timing(p: Page, s: Shot, gpuTimer: boolean) {
  const rows = []
  const candidates = values.atmosphere ? stillViews.filter((v) => v.light === 'hybrid') : advanced
  const order = s.id === 'CL04' ? [...candidates].reverse() : candidates
  for (const v of values.atmosphere ? order : [control, ...order]) {
    await show(p, s, v)
    const row = await measureLighting(p, samples, gpuTimer)
    console.log(
      s.id,
      renderingLabel(v),
      'warm / rebuilt / live GPU ms',
      ...[row.warm?.combined, row.rebuilt?.combined, row.live.gpu].map(
        (t) => t?.median.toFixed(2) ?? '—',
      ),
    )
    rows.push({ ...v, ...row })
  }
  return { ...s, rows }
}

async function run() {
  await mkdir(dirname(out), { recursive: true })
  await mkdir(out)
  if (mode === 'motion') await mkdir(join(out, 'frames'))
  const browser = await chromium.launch({
    args: [
      '--enable-gpu',
      ...(process.platform === 'darwin' ? ['--use-gl=angle', '--use-angle=metal'] : []),
    ],
  })
  try {
    const viewport = { width: 1280, height: 800 }
    const page = await browser.newPage({
      viewport,
      deviceScaleFactor: dpr,
      reducedMotion: 'reduce',
    })
    const errors: string[] = [],
      warnings = new Set<string>()
    page.on('pageerror', (e) => errors.push(e.message))
    page.on('console', (m) => {
      if (m.type() === 'error') errors.push(m.text())
      if (m.type() === 'warning') warnings.add(m.text())
    })
    page.on('response', (r) => {
      if (r.status() >= 400) errors.push(r.status() + ' ' + r.url())
    })
    await page.addInitScript(installProbe)
    await page.goto(url.href)
    await expect(page).toHaveTitle(/Cloud study/i)
    await page.waitForFunction(() => window.cloudStudy?.ready || window.cloudStudy?.error)
    await page.evaluate(() => window.cloudStudy.settle())
    await page.keyboard.press('h')
    await expect(page.locator('.study-controls')).toBeHidden()
    const device = await page.evaluate(() => window.emberProbe.device())
    console.log(device)
    assert.equal(device.width, viewport.width * dpr)
    assert.equal(device.height, viewport.height * dpr)
    if (mode === 'timing' && !device.gpuTimer)
      console.warn('GPU timing unavailable. Reporting live cadence and storage only.')
    const cases: Capture[] = [],
      timings = []
    for (const id of requested) {
      const shot = await select(page, id, 'specialized')
      if (mode === 'capture') {
        cases.push(await stills(page, shot))
        if (id === 'CL03') cases.push(await stills(page, await select(page, id, 'sculpted')))
      } else if (mode === 'motion') {
        for (const clip of clips.filter((c) => c.id === id))
          cases.push(await motion(page, shot, clip))
      } else timings.push(await timing(page, shot, device.gpuTimer))
      assert.deepEqual(errors, [])
    }
    const report = {
      mode,
      device,
      chromium: browser.version(),
      quality: 'standard',
      warnings: [...warnings],
      ...(mode === 'timing' ? { samples, repetitions } : {}),
      results: mode === 'timing' ? timings : cases,
    }
    await writeFile(join(out, 'results.json'), JSON.stringify(report, null, 2))
    if (cases.length)
      await writeFile(join(out, 'index.html'), gallery(cases, { ...device, edition: 'C.5.3' }))
  } finally {
    await browser.close()
  }
}
if (mode === 'index') await lightingIndex(out)
else await run()
