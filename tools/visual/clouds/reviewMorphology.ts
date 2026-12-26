// Standalone observations of the same cloud field. The offline wipe always
// compares complete solo renders, independent of the live split compositor.
import assert from 'node:assert/strict'
import { mkdir, writeFile } from 'node:fs/promises'
import { dirname, join, resolve } from 'node:path'
import { parseArgs } from 'node:util'
import { chromium, expect, type Page } from '@playwright/test'
import type { Generator } from '../../../src/simulation/clouds/morphology.ts'
import { installProbe } from '../../release/performance/probe.ts'
import { sha256 } from '../../release/artifact.ts'
import { gallery, type Capture } from './gallery.ts'
import { notes, withRegions } from './lab.ts'
import { generators } from './morphology.ts'
import { repetitions } from './passTimer.ts'

const { values } = parseArgs({
  options: {
    url: { type: 'string', default: 'http://127.0.0.1:5196/' },
    out: { type: 'string' },
    mode: { type: 'string', default: 'capture' },
    dpr: { type: 'string', default: '1' },
    samples: { type: 'string', default: '12' },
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
url.search = '?phase=c52'
const { mode } = values,
  dpr = Number(values.dpr),
  samples = Number(values.samples)
assert(
  values.out &&
    ['capture', 'motion', 'timing'].includes(mode) &&
    [1, 2].includes(dpr) &&
    Number.isInteger(samples) &&
    samples >= 3 &&
    samples <= 48,
  'Use --out <new folder> [--mode capture|motion|timing] [--dpr 1|2] [--scenes CL02,CL04] [--samples 3…48]',
)
const out = resolve(values.out)
const models = Object.keys(generators) as Generator[]
const clips = [
  { id: 'CL02', rate: 0, pan: 12, key: 16, cue: 'Frozen weather · 12°/s pan' },
  { id: 'CL16', rate: 60, pan: 0, key: 0, cue: 'Growth without wind · 60×' },
  { id: 'CL20', rate: 10, pan: 0, key: 0, cue: 'Wind and deformation · 10×' },
  { id: 'CL22', rate: 10, pan: 0, key: 0, cue: 'Moving opening · 10×' },
  { id: 'CL06', rate: 1, pan: 0, key: 16, cue: 'Moonlit crossing · 1×' },
]
const timedScenes = ['CL02', 'CL04', 'CL06', 'CL07', 'CL08']
const ids = Array.from({ length: 22 }, (_, i) => 'CL' + String(i + 1).padStart(2, '0'))
const requested =
  values.scenes?.split(',') ??
  (mode === 'motion' ? clips.map((c) => c.id) : mode === 'timing' ? timedScenes : ids)
assert(
  requested.every(
    (id) =>
      ids.includes(id) &&
      (mode !== 'motion' || clips.some((c) => c.id === id)) &&
      (mode !== 'timing' || id !== 'CL12'),
  ) && new Set(requested).size === requested.length,
  'Choose unique supported scenes. Motion supports CL02, CL16, CL20, CL22 and CL06. CL12 has no timed cloud pass.',
)
const viewport = { width: 1280, height: 800 }
const fps = 16
const profiles = { standard: 'B', reference: 'C', transmission: 'A' } as const
type Profile = keyof typeof profiles

async function select(page: Page, id: string) {
  const state = await page.evaluate(async (id) => {
    const s = window.cloudStudy
    if (s.playing) s.toggle()
    await s.select(id)
    s.resetView()
    Object.assign(s.settings, {
      axis: 'shape',
      method: 'B',
      other: 'C',
      split: false,
      trial: 'reference',
      quality: 'standard',
      isolation: 'both',
      frozen: null,
      left: 'original',
    })
    s.seek(s.scene.peakMs)
    await s.settle()
    return {
      id: s.scene.id,
      name: s.scene.name,
      detail: s.scene.detail,
      view: { ...s.view },
      utcMs: s.utcMs,
      at: s.scene.peakMs,
      field: s.settings.field!,
      structure: s.settings.structure,
      landscape: s.landscape,
    }
  }, id)
  assert.equal(state.id, id)
  assert(state.field && state.structure, 'Expected the C.5.2 study')
  if (id === 'CL06') {
    assert.equal(state.utcMs, Date.parse('2024-12-14T08:06:07.991Z'))
    assert.equal(state.field.seed, 126)
  }
  const cue =
    id === 'CL08'
      ? 'Compare visibility of the flash, then check light on the cloud base and meadow.'
      : (notes[id] ?? state.detail)
  return { ...state, seed: state.field.seed, notes: cue }
}
type State = Awaited<ReturnType<typeof select>>

async function show(
  page: Page,
  s: State,
  model: Generator,
  profile: Profile = 'standard',
  seconds = 0,
  pan = 0,
) {
  const view = { ...s.view, azimuth: s.view.azimuth + pan }
  const actual = await page.evaluate(
    async ({ model, method, field, at, view }) => {
      const study = window.cloudStudy
      Object.assign(study.settings, { left: model, method, field })
      Object.assign(study.view, view)
      study.seek(at)
      await study.settle()
      const cfg = study.settings
      if (
        !study.ready ||
        study.playing ||
        cfg.left !== model ||
        cfg.method !== method ||
        cfg.split ||
        cfg.axis !== 'shape' ||
        cfg.isolation !== 'both' ||
        cfg.quality !== 'standard' ||
        cfg.frozen
      )
        throw Error(study.error || 'Unexpected morphology view')
      return {
        utcMs: study.utcMs,
        view: { ...study.view },
        field: cfg.field,
        structure: cfg.structure,
      }
    },
    { model, method: profiles[profile], field: s.field, at: s.at + seconds * 1000, view },
  )
  assert.deepEqual(actual, {
    utcMs: s.utcMs + seconds * 1000,
    view,
    field: s.field,
    structure: s.structure,
  })
  return actual
}

async function capture(page: Page, s: State) {
  const images = []
  const variants: Profile[] = ['standard']
  if (['CL02', 'CL04', 'CL06', 'CL13', 'CL15', 'CL19'].includes(s.id))
    variants.push('reference', 'transmission')
  for (const profile of variants) {
    for (const model of models) {
      await show(page, s, model, profile)
      const file = [s.id, model, profile].join('-') + '.png'
      const hash = sha256(await page.screenshot({ path: join(out, file) }))
      const label =
        generators[model] +
        (profile === 'standard'
          ? ''
          : ' · ' + (profile === 'reference' ? 'Reference' : 'Transmission'))
      images.push({ label, file, model, profile, hash, difference: null })
    }
  }
  const unique = new Set(images.slice(0, models.length).map((i) => i.hash))
  if (s.id === 'CL12') assert.equal(unique.size, 1, 'Generators changed clear sky')
  if (['CL02', 'CL15'].includes(s.id))
    assert(unique.size >= 2, 'Missing generator differences at ' + s.id)
  console.log(s.id, s.name, images.length, 'captures')
  return { ...s, images }
}

async function motion(page: Page, s: State) {
  const { key, rate, pan, cue } = clips.find((c) => c.id === s.id)!
  const frames: { utcMs: number; azimuth: number; files: string[]; hashes: string[] }[] = []
  const n = 32
  for (let i = 0; i < n; i++) {
    const offset = (i - key) / fps
    const files = [],
      hashes = []
    for (const model of models) {
      await show(page, s, model, 'standard', offset * rate, offset * pan)
      const file = 'frames/' + s.id + '-' + model + '-' + String(i).padStart(2, '0') + '.jpg'
      const bytes = await page.screenshot({ type: 'jpeg', quality: 94, path: join(out, file) })
      files.push(file)
      hashes.push(sha256(bytes))
    }
    frames.push({
      utcMs: s.utcMs + offset * rate * 1000,
      azimuth: s.view.azimuth + pan * offset,
      files,
      hashes,
    })
  }
  for (const [i, model] of models.entries())
    assert(new Set(frames.map((f) => f.hashes[i])).size > 1, s.id + ' has no motion in ' + model)
  console.log(s.id, cue, n, 'matched frames')
  return {
    ...s,
    notes: cue + ' · ' + s.notes,
    clip: { fps, key, rate, pan, frames },
    images: models.map((model, i) => ({
      label: generators[model],
      file: frames[key]!.files[i]!,
      difference: null,
    })),
  }
}

async function times(page: Page, s: State) {
  const rows = []
  const edits = s.id === 'CL02' ? ([0, 1, 8] as const) : ([0] as const)
  for (const count of edits) {
    const field = count ? withRegions(s.field, s.view, s.utcMs, count) : s.field
    const candidates = models.slice(1)
    if (s.id === 'CL04' || count === 1) candidates.reverse()
    // Bracket candidates with the control. Keep every raw distribution
    // rather than treating the difference between isolated medians as a gain.
    for (const model of [models[0]!, ...candidates, models[0]!]) {
      await show(page, { ...s, field }, model)
      const row = await page.evaluate(async (count) => {
        const resources = window.cloudResources!()
        const data = await window.measureCloudPasses!(window.cloudStudy, count)
        await window.cloudStudy.settle()
        return { resources, data }
      }, samples)
      console.log(
        s.id,
        model,
        field.regions.length,
        'edits',
        row.data.volume.median.toFixed(2),
        'cloud ms',
        row.data.combined.median.toFixed(2),
        'combined ms',
      )
      rows.push({ model, regions: field.regions.length, field, ...row })
    }
  }
  return { ...s, rows }
}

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
  const p = await browser.newPage({ viewport, deviceScaleFactor: dpr, reducedMotion: 'reduce' })
  const errors: string[] = [],
    warnings = new Set<string>()
  p.on('pageerror', (e) => errors.push(e.message))
  p.on('console', (m) => {
    if (m.type() === 'error') errors.push(m.text())
    if (m.type() === 'warning') warnings.add(m.text())
  })
  p.on('response', (r) => {
    if (r.status() >= 400) errors.push(r.status() + ' ' + r.url())
  })
  await p.addInitScript(installProbe)
  await p.goto(url.href)
  await expect(p).toHaveURL(url.href)
  await expect(p).toHaveTitle(/Cloud study/i)
  await p.waitForFunction(() => window.cloudStudy?.ready || window.cloudStudy?.error)
  await p.evaluate(() => window.cloudStudy.settle())
  await expect(p.locator('canvas[aria-label="Night sky"]')).toBeVisible()
  await p.keyboard.press('h')
  await expect(p.locator('.study-controls')).toBeHidden()
  const device = await p.evaluate(() => window.emberProbe.device())
  console.log(device)
  assert.equal(device.width, viewport.width * dpr)
  assert.equal(device.height, viewport.height * dpr)
  const cases: Capture[] = [],
    timings = []
  const unavailable = mode === 'timing' && !device.gpuTimer
  if (unavailable)
    console.warn('GPU timing unavailable on this device. No speed comparison was made.')
  else
    for (const id of requested) {
      const scene = await select(p, id)
      if (mode === 'timing') timings.push(await times(p, scene))
      else cases.push(mode === 'motion' ? await motion(p, scene) : await capture(p, scene))
      assert.deepEqual(errors, [])
    }
  await expect(p.locator('vite-error-overlay')).toHaveCount(0)
  assert.deepEqual(errors, [])
  const report = {
    mode,
    device,
    chromium: browser.version(),
    models,
    warnings: [...warnings],
    ...(mode === 'timing' ? { samples, repetitions, unavailable } : {}),
    results: mode === 'timing' ? timings : cases,
  }
  await writeFile(join(out, 'results.json'), JSON.stringify(report, null, 2))
  if (cases.length) await writeFile(join(out, 'index.html'), gallery(cases, device))
} finally {
  await browser.close()
}
