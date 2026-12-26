// C.5.4.3. Capture independently rendered solo views at matching positions.
// No pixel readback, image decoder or gallery belongs to the public renderer.
import assert from 'node:assert/strict'
import { mkdir, writeFile } from 'node:fs/promises'
import { dirname, join, resolve } from 'node:path'
import { parseArgs } from 'node:util'
import { chromium, expect, type Page } from '@playwright/test'
import { sha256 } from '../../release/artifact.ts'
import { installProbe } from '../../release/performance/probe.ts'
import { gallery, type Capture } from './gallery.ts'
import { defaultTuning } from './lighting.ts'
import { control } from './optimization.ts'
import {
  clipPlan,
  denseReference,
  imageStats,
  marks,
  panCrops,
  stillIds,
  stillLooks,
  studyClips,
  type Look,
  type StudyClip,
} from './optimizationGallery.ts'
import { panResidual } from './panResidual.ts'
import { detailAtKey, viewport } from './reconstructionEvidence.ts'

const { values } = parseArgs({
  options: {
    url: { type: 'string', default: 'http://127.0.0.1:5196/' },
    out: { type: 'string' },
    mode: { type: 'string', default: 'stills' },
    scenes: { type: 'string' },
    frames: { type: 'string', default: '12' },
  },
})
const url = new URL(values.url)
assert(
  url.protocol === 'http:' &&
    ['127.0.0.1', 'localhost'].includes(url.hostname) &&
    !url.username &&
    !url.password,
  'Use a loopback study URL',
)
url.search = '?phase=c543'
const mode = values.mode === 'capture' ? 'stills' : values.mode
assert(
  values.out && (mode === 'stills' || mode === 'motion'),
  'Use --out <new folder> [--mode stills|motion] [--scenes CL23,CL27] [--frames 8…48 even]',
)
const out = resolve(values.out)
const count = Number(values.frames),
  clips = studyClips(count)
const ids = mode === 'stills' ? stillIds : [...new Set(clips.map((c) => c.id))]
const selection = values.scenes?.split(',') ?? ids
assert(
  selection.every((id) => ids.includes(id)) && new Set(selection).size === selection.length,
  'Choose unique scenes from ' + ids.join(', '),
)
const source = (file: string) => new URL('/__c543/' + file, url).href
const saved = new Map<string, string>(),
  errors: string[] = [],
  warnings = new Set<string>()

async function select(p: Page, id: string) {
  const generator = id === 'CL03' ? 'sculpted' : 'specialized'
  const shot = await p.evaluate(
    async ({ id, generator, control, tuning }) => {
      const s = window.cloudStudy
      if (s.playing) s.toggle()
      await s.select(id)
      s.resetView()
      Object.assign(s.settings, {
        quality: 'standard',
        method: 'B',
        precision: 'auto',
        filterLeft: 'linear',
        filterRight: 'linear',
        left: generator,
        diagnostic: 'final',
        samplingDiagnostic: 'final',
        optMode: 'combined',
        optLeft: control,
        optRight: control,
        optView: 'final',
        axis: 'sampling',
        isolation: 'both',
        split: false,
        frozen: null,
        tuning,
        maxSamples: 64,
        spacingM: 350,
      })
      s.seek(s.scene.peakMs)
      await s.settle()
      if (!s.ready || s.scene.id !== id || !window.studySources)
        throw Error(s.error || 'Expected C.5.4.3 study')
      return {
        name: s.scene.name,
        notes: s.scene.detail,
        utcMs: s.utcMs,
        view: { ...s.view },
        landscape: s.landscape,
        field: s.settings.field!,
        structure: s.settings.structure,
        tuning: s.settings.tuning,
        air: s.settings.air,
        sunlight: s.sunlight,
        moonlight: s.moonlight,
        floatSupported: window.cloudResources!().floatSupported,
      }
    },
    { id, generator, control, tuning: defaultTuning() },
  )
  if (id === 'CL06' || id === 'CL22') {
    assert.equal(shot.utcMs, Date.parse('2024-12-14T08:06:07.991Z'))
    assert.equal(shot.field.seed, 126)
  }
  return {
    ...shot,
    id,
    generator,
    seed: shot.field.seed,
    notes: (generator === 'sculpted' ? 'Sculpted' : 'Specialized') + ' · ' + shot.notes,
  }
}
type Shot = Awaited<ReturnType<typeof select>>

async function take(p: Page, s: Shot, v: Look, prefix: string, utcMs = s.utcMs, view = s.view) {
  const method = v.clear ? 'off' : v.dense ? 'C' : 'B'
  const optView = v.background ? 'background' : 'final'
  const { resources, actual, sources } = await p.evaluate(
    async ({ choice, method, optView, utcMs, view }) => {
      const study = window.cloudStudy,
        cfg = study.settings
      Object.assign(cfg, { method, optLeft: choice, optRight: choice, optView })
      Object.assign(study.view, view)
      study.seek(utcMs - study.scene.startUtcMs)
      await study.settle()
      if (
        !study.ready ||
        study.playing ||
        document.hidden ||
        cfg.split ||
        cfg.frozen ||
        cfg.isolation !== 'both' ||
        cfg.quality !== 'standard' ||
        cfg.optMode !== 'combined' ||
        cfg.diagnostic !== 'final' ||
        cfg.samplingDiagnostic !== 'final' ||
        cfg.filterLeft !== 'linear' ||
        cfg.precision !== 'auto' ||
        cfg.maxSamples !== 64 ||
        cfg.spacingM !== 350
      )
        throw Error(study.error || 'Unmatched illumination capture')
      const resources = window.cloudResources!()
      if (
        resources.targets !== (method === 'off' ? 0 : 1) ||
        resources.atlas === 'Unavailable' ||
        (method !== 'off' && resources.floatSupported !== resources.floating)
      )
        throw Error('Rendering path unavailable')
      return {
        sources: window.studySources!(),
        resources,
        actual: {
          id: study.scene.id,
          utcMs: study.utcMs,
          view: { ...study.view },
          landscape: study.landscape,
          field: cfg.field,
          structure: cfg.structure,
          tuning: cfg.tuning,
          air: cfg.air,
          sunlight: study.sunlight,
          moonlight: study.moonlight,
          generator: cfg.left,
          choice: cfg.optLeft,
          optView: cfg.optView,
          method: cfg.method,
        },
      }
    },
    { choice: v.choice, method, optView, utcMs, view },
  )
  const { id, landscape, field, structure, tuning, air, sunlight, moonlight, generator } = s
  assert.deepEqual(actual, {
    id,
    utcMs,
    view,
    landscape,
    field,
    structure,
    tuning,
    air,
    sunlight,
    moonlight,
    generator,
    choice: v.choice,
    optView,
    method,
  })
  const file = prefix + '-' + v.key + '.png'
  const path = join(out, file)
  assert(!saved.has(source(file)), 'Duplicate capture name')
  const png = await p.screenshot({ path })
  saved.set(source(file), path)
  assert.deepEqual(errors, [])
  return { ...v, resources, sources, file, hash: sha256(png), difference: null }
}

async function stills(p: Page, s: Shot) {
  const moments = marks(s.id, s.utcMs)
  if (!moments.length) moments.push({ label: '', utcMs: s.utcMs })
  const results = []
  for (const { label, utcMs } of moments) {
    const seconds = 8 + (utcMs - s.utcMs) / 1000
    const id = s.id + (utcMs === s.utcMs ? '' : '-' + seconds + 's')
    const images = []
    let reference = ''
    const crop = panCrops[s.id] ?? { x: 0, y: 0, width: 1280, height: 640 }
    const dense = panCrops[s.id] ? await take(p, s, denseReference, id, utcMs) : null
    for (const look of stillLooks(s.id)) {
      const a = await take(p, s, look, id, utcMs)
      const disk = s.id === 'CL23' ? a.sources.sun : s.id === 'CL27' ? a.sources.moon : null
      const stats = await p.evaluate(imageStats, {
        url: source(a.file),
        view: s.view,
        source: disk,
      })
      const detail = reference
        ? await p.evaluate(detailAtKey, {
            source: source(a.file),
            reference,
            crop,
          })
        : null
      reference ||= source(a.file)
      if (detail) assert(Object.values(detail).every(Number.isFinite))
      const placement =
        dense && (a.key === 'control' || a.key === 'midpoint')
          ? await p.evaluate(detailAtKey, {
              source: source(a.file),
              reference: source(dense.file),
              crop,
            })
          : null
      if (placement) assert(Object.values(placement).every(Number.isFinite))
      const summary = [
        'Mean luma ' + stats.total.meanLuma.toFixed(2),
        'White ' + stats.total.white,
        ...(stats.outside && stats.halo
          ? [
              'Outside disk ' + stats.outside.white,
              'Within 3° excluding disk ' + stats.halo.meanLuma.toFixed(2) + ' / 255',
            ]
          : []),
        ...(detail ? ['Mean absolute change from Control ' + detail.lumaMAE.toFixed(3)] : []),
        ...(placement
          ? [
              'Edge error vs dense ' + placement.edgeMAE.toFixed(3),
              'Edge strength ' +
                placement.edgeMagnitude.toFixed(3) +
                ' (dense ' +
                placement.referenceEdgeMagnitude.toFixed(3) +
                ')',
            ]
          : []),
      ].join(' · ')
      images.push({ ...a, stats, detail, placement, summary })
    }
    if (dense) {
      const stats = await p.evaluate(imageStats, {
        url: source(dense.file),
        view: s.view,
        source: null,
      })
      images.push({
        ...dense,
        stats,
        detail: null,
        placement: null,
        summary:
          'Dense control with more frequent illumination. Edge measurements cover the pan crop.',
      })
    }
    console.log(
      id,
      images.length,
      'stills · white counts',
      images.map((o) => o.stats.total.white).join(' / '),
    )
    results.push({ ...s, id, utcMs, name: s.name + (label ? ' · ' + label : ''), crop, images })
  }
  return results
}

async function peaks(p: Page) {
  const button = (name: string) => p.getByRole('button', { name, exact: true })
  await p.keyboard.press('h')
  await button('Adjust clouds').click()
  await button('Readings').click()
  await button('Measure meteor').click()
  const result = []
  for (const label of ['Emission peak', 'Clear peak', 'Cloudy peak']) {
    await expect(button(label)).toBeEnabled()
    const utcMs = Number(await button(label).getAttribute('data-utc'))
    assert(utcMs > 0, 'Missing ' + label)
    result.push({ label, utcMs })
  }
  await p.keyboard.press('h')
  await expect(p.locator('.study-controls')).toBeHidden()
  return result
}

async function motion(p: Page, s: Shot, c: StudyClip) {
  const targets = c.crossing ? await peaks(p) : marks(s.id, s.utcMs)
  if (c.crossing)
    assert.equal(
      targets[2]!.utcMs - targets[1]!.utcMs,
      s.id === 'CL06' ? -3.25 : -78.15625,
      'Received peak shift changed',
    )
  const { id, key, markers, timeline, views, fps } = clipPlan(c, s.utcMs, s.view, count, targets)
  const frames: {
    utcMs: number
    azimuth: number
    fov: number
    files: string[]
    hashes: string[]
  }[] = []
  for (const [i, position] of timeline.entries()) {
    const files = [],
      hashes = []
    const view = { ...s.view, azimuth: position.azimuth, fov: position.fov }
    for (const v of views) {
      const frame = await take(
        p,
        s,
        v,
        'frames/' + id + '-' + String(i).padStart(2, '0'),
        position.utcMs,
        view,
      )
      files.push(frame.file)
      hashes.push(frame.hash)
    }
    frames.push({ ...position, files, hashes })
  }
  const crop = c.pan ? panCrops[s.id] : null
  const residuals: Awaited<ReturnType<typeof panResidual>>['standard'][] = []
  if (crop) {
    assert(
      timeline.every(
        (pos, i) =>
          pos.utcMs === s.utcMs && (i === 0 || pos.azimuth - timeline[i - 1]!.azimuth === 0.5),
      ),
    )
    const pair = await p.evaluate(panResidual, {
      pairs: frames.map((f) => f.files.map(source)),
      altitude: s.view.altitude,
      fov: s.view.fov,
      step: 0.5,
      crop,
      lossless: true,
    })
    residuals.push(pair.standard, pair.reference)
  }
  const images = views.map((v, i) => {
    assert(new Set(frames.map((f) => f.hashes[i])).size > 1, 'Static clip ' + id + ' ' + v.label)
    const residual = residuals[i]
    return {
      ...v,
      file: frames[key]!.files[i]!,
      difference: null,
      ...(residual && {
        residual,
        summary: 'Mean aligned pan residual ' + residual.mean.toFixed(3) + ' / 255',
      }),
    }
  })
  const message =
    c.pan || c.zoom || c.wind
      ? 'Control and Midpoint share Analytical light and Phase B air.'
      : 'Candidate uses optimized light, contrast air and source handling. Bookmarks add exact instants to the regular sequence.'
  console.log(id, frames.length, 'matched frames', ...residuals.map((r) => r.mean.toFixed(3)))
  return {
    ...s,
    id,
    name: c.crossing ? c.cue : s.name + (c.zoom ? ' · Zoom' : c.wind ? ' · Drift' : ''),
    notes: c.cue + ' · ' + message + ' ' + s.notes,
    images,
    ...(crop && { crop, stepDeg: 0.5 }),
    clip: { fps, key, markers, frames },
  }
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
  const p = await browser.newPage({ viewport, deviceScaleFactor: 1, reducedMotion: 'reduce' })
  p.on('console', (m) => {
    if (m.type() === 'error') errors.push(m.text())
    if (m.type() === 'warning') warnings.add(m.text())
  })
  p.on('pageerror', (e) => errors.push(e.message))
  p.on('response', (r) => {
    if (r.status() >= 400) errors.push(r.status() + ' ' + r.url())
  })
  await p.addInitScript(installProbe)
  await p.route(url.origin + '/__c543/**', (route) => {
    const path = saved.get(route.request().url())
    return path ? route.fulfill({ path, contentType: 'image/png' }) : route.abort()
  })
  await p.goto(url.href)
  await expect(p).toHaveURL(url.href)
  await expect(p).toHaveTitle(/Cloud study/i)
  await p.waitForFunction(() => window.cloudStudy?.ready || window.cloudStudy?.error)
  await p.evaluate(() => window.cloudStudy.settle())
  await p.keyboard.press('h')
  await expect(p.locator('.study-controls')).toBeHidden()
  const device = await p.evaluate(() => window.emberProbe.device())
  assert.equal(device.width, viewport.width)
  assert.equal(device.height, viewport.height)
  const results: Capture[] = []
  for (const id of selection) {
    const shot = await select(p, id)
    if (!shot.floatSupported)
      warnings.add('Floating point targets unavailable. Only RGBA8 was captured.')
    if (mode === 'stills') results.push(...(await stills(p, shot)))
    else
      for (const clip of clips.filter((c) => c.id === id)) results.push(await motion(p, shot, clip))
  }
  await expect(p.locator('vite-error-overlay')).toHaveCount(0)
  assert.deepEqual(errors, [])
  const edition = 'C.5.4.3'
  const report = {
    mode,
    edition,
    quality: 'standard',
    filter: 'linear',
    maxSamples: 64,
    spacingM: 350,
    device,
    chromium: browser.version(),
    warnings: [...warnings],
    results,
  }
  await writeFile(join(out, 'results.json'), JSON.stringify(report, null, 2))
  await writeFile(join(out, 'index.html'), gallery(results, { ...viewport, edition }))
} finally {
  await browser.close()
}
