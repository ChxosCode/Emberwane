// This study captures full, independent solo frames for the offline split.
// Keep compression and frame timing out of comparisons of subtle cloud edges.
import assert from 'node:assert/strict'
import { mkdir, writeFile } from 'node:fs/promises'
import { dirname, join, resolve } from 'node:path'
import { parseArgs } from 'node:util'
import { chromium, expect, type Page } from '@playwright/test'
import { sha256 } from '../../release/artifact.ts'
import { installProbe } from '../../release/performance/probe.ts'
import { gallery, type Capture } from './gallery.ts'
import { defaultTuning, renderingLabel, type LightingView } from './lighting.ts'
import { sequence, type Clip } from './lightingSequence.ts'
import {
  samplingChoice,
  samplingScenes,
  samplingMotion,
  samplingState,
  samplingViews,
  type CaptureVariant,
} from './reviewSampling.ts'
import { panResidual } from './panResidual.ts'
import {
  detailAtKey,
  horizons,
  motionCases,
  stillScenes,
  variants,
  viewport,
} from './reconstructionEvidence.ts'

const { values } = parseArgs({
  options: {
    url: { type: 'string', default: 'http://127.0.0.1:5196/' },
    out: { type: 'string' },
    mode: { type: 'string', default: 'capture' },
    scenes: { type: 'string' },
    lighting: { type: 'string', default: 'analytical' },
    frames: { type: 'string', default: '12' },
    sampling: { type: 'boolean' },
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
const sampling = !!values.sampling
const edition = sampling ? 'C.5.4.2' : 'C.5.4.1'
url.search = sampling ? '?phase=c542' : '?phase=c541'
const { mode, lighting } = values
assert(
  values.out &&
    (mode === 'capture' || mode === 'motion') &&
    (lighting === 'analytical' || lighting === 'distance' || lighting === 'hybrid'),
  'Use --out <new folder> [--mode capture|motion] [--scenes CL02,CL18] [--frames 8…48 even] [--lighting analytical|distance|hybrid]',
)
const out = resolve(values.out)
const count = Number(values.frames)
const clips = sampling ? samplingMotion(count) : motionCases(count)
const ids =
  mode === 'motion' ? [...new Set(clips.map((c) => c.id))] : sampling ? samplingScenes : stillScenes
const selection = values.scenes?.split(',') ?? ids
assert(
  selection.every((id) => ids.includes(id)) && new Set(selection).size === selection.length,
  'Choose unique scenes from ' + ids.join(', '),
)
const profile: LightingView = {
  light: lighting === 'hybrid' ? 'hybrid' : 'analytical',
  air: lighting === 'distance' ? 'distance' : 'transport',
}
const source = (file: string) => new URL('/__c541/' + file, url).href
const saved = new Map<string, string>()
const errors: string[] = [],
  warnings = new Set<string>()

async function select(p: Page, id: string) {
  const generator = id === 'CL03' ? 'sculpted' : 'specialized'
  const shared = sampling ? samplingState(samplingChoice('fixed')) : {}
  const result = await p.evaluate(
    async ({ id, generator, profile, tuning, shared }) => {
      const s = window.cloudStudy
      if (s.playing) s.toggle()
      await s.select(id)
      s.resetView()
      Object.assign(s.settings, {
        quality: 'standard',
        method: 'B',
        precision: 'auto',
        filterLeft: 'encoded',
        ...shared,
        left: generator,
        lightingLeft: profile,
        diagnostic: 'final',
        axis: 'sampling',
        isolation: 'both',
        split: false,
        frozen: null,
        tuning,
      })
      s.seek(s.scene.peakMs)
      await s.settle()
      if (!s.ready || s.scene.id !== id) throw Error(s.error || 'Unexpected study scene')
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
    { id, generator, profile, tuning: defaultTuning(), shared },
  )
  assert.equal(typeof result.floatSupported, 'boolean', 'Expected ' + edition + ' study')
  if (id === 'CL06' || id === 'CL22') {
    assert.equal(result.utcMs, Date.parse('2024-12-14T08:06:07.991Z'))
    assert.equal(result.field.seed, 126)
  }
  return {
    ...result,
    ...(sampling && { samplingDefaults: shared }),
    id,
    profile,
    generator,
    seed: result.field.seed,
    notes:
      renderingLabel(profile) +
      ' · ' +
      (generator === 'sculpted' ? 'Sculpted' : 'Specialized') +
      '. ' +
      result.notes,
  }
}
type Shot = Awaited<ReturnType<typeof select>>

async function take(
  p: Page,
  s: Shot,
  v: CaptureVariant,
  prefix: string,
  dense = false,
  utcMs = s.utcMs,
  azimuth = s.view.azimuth,
) {
  const view = { ...s.view, azimuth }
  const method = dense ? 'C' : 'B'
  const adaptive = v.sampling ? samplingState(v.sampling) : null
  const state = await p.evaluate(
    async ({ v, view, method, utcMs, adaptive }) => {
      const study = window.cloudStudy
      const cfg = study.settings
      Object.assign(cfg, { precision: v.precision, filterLeft: v.filter, method }, adaptive)
      Object.assign(study.view, view)
      study.seek(utcMs - study.scene.startUtcMs)
      await study.settle()
      if (
        !study.ready ||
        study.playing ||
        cfg.split ||
        cfg.quality !== 'standard' ||
        cfg.diagnostic !== 'final' ||
        cfg.frozen ||
        cfg.isolation !== 'both' ||
        document.hidden
      )
        throw Error(study.error || 'Mismatched reconstruction state')
      if (
        adaptive &&
        Object.entries(adaptive).some(([k, val]) => cfg[k as keyof typeof cfg] !== val)
      )
        throw Error('Sampling settings changed')
      const resources = window.cloudResources!()
      if (
        resources.diffuseFormat !== v.format ||
        resources.atlas === 'Unavailable' ||
        resources.targets !== 1 ||
        resources.floating !== (v.format === 'RGBA16F')
      )
        throw Error('Requested rendering path unavailable: ' + v.label)
      return {
        resources,
        actual: {
          id: study.scene.id,
          view: { ...study.view },
          utcMs: study.utcMs,
          field: cfg.field,
          structure: cfg.structure,
          tuning: cfg.tuning,
          air: cfg.air,
          profile: cfg.lightingLeft,
          generator: cfg.left,
          filter: cfg.filterLeft,
          precision: cfg.precision,
          method: cfg.method,
          landscape: study.landscape,
          sunlight: study.sunlight,
          moonlight: study.moonlight,
        },
      }
    },
    { v, view, method, utcMs, adaptive },
  )
  assert.deepEqual(state.actual, {
    id: s.id,
    view,
    utcMs,
    field: s.field,
    structure: s.structure,
    tuning: s.tuning,
    air: s.air,
    profile,
    generator: s.generator,
    filter: v.filter,
    precision: v.precision,
    method,
    landscape: s.landscape,
    sunlight: s.sunlight,
    moonlight: s.moonlight,
  })
  const suffix = v.sampling ? [v.sampling.march, v.sampling.pattern] : []
  const file =
    [prefix, ...suffix, v.format, v.filter, dense ? 'reference' : 'standard'].join('-') + '.png'
  const path = join(out, file)
  const png = await p.screenshot({ path })
  saved.set(source(file), path)
  assert.deepEqual(errors, [])
  return {
    ...v,
    resources: state.resources,
    file,
    hash: sha256(png),
    label: v.label + (dense ? ' · Reference' : ''),
    difference: null,
  }
}

async function stills(p: Page, s: Shot) {
  const images = [],
    references = []
  const crop = horizons[s.id] ?? { x: 0, y: 0, width: 1280, height: 640 }
  const views = sampling ? samplingViews(s.id, s.floatSupported, false) : variants(s.floatSupported)
  // C.5.4.2 holds reconstruction fixed. Use the same dense control for
  // every sampler, independent of the proposed placement pattern.
  const shared = sampling ? await take(p, s, views[0]!, s.id, true) : null
  if (shared) references.push(shared)
  for (const v of views) {
    const a = await take(p, s, v, s.id),
      b = shared ?? (await take(p, s, v, s.id, true))
    const detail = await p.evaluate(detailAtKey, {
      source: source(a.file),
      reference: source(b.file),
      crop,
    })
    assert(Object.values(detail).every(Number.isFinite))
    const summary =
      'Luma error ' +
      detail.lumaMAE.toFixed(3) +
      ' · edge error ' +
      detail.edgeMAE.toFixed(3) +
      ' · mean edge strength ' +
      detail.edgeMagnitude.toFixed(3) +
      ' (reference ' +
      detail.referenceEdgeMagnitude.toFixed(3) +
      ')'
    images.push({ ...a, detail, summary })
    if (!shared) references.push(b)
  }
  console.log(s.id, 'mean edge error', images.map((i) => i.detail.edgeMAE.toFixed(3)).join(' / '))
  return { ...s, crop, images: [...images, ...references] }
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

async function motion(p: Page, s: Shot, c: Clip) {
  const n = s.id === 'CL02' ? 48 : count
  const targets = c.crossing ? await peaks(p) : []
  if (sampling && c.crossing) {
    assert.equal(
      targets[2]!.utcMs - targets[1]!.utcMs,
      s.id === 'CL06' ? -3.25 : -78.15625,
      'Received peak shift changed',
    )
  }
  const { key, markers, positions } = sequence(c, s.utcMs, s.view.azimuth, n, targets)
  const id = s.id === 'CL22' && c.crossing ? 'CL22M' : s.id
  const views = sampling ? samplingViews(s.id, s.floatSupported, true) : variants(s.floatSupported)
  const frames: { utcMs: number; azimuth: number; files: string[]; hashes: string[] }[] = []
  for (const [i, { utcMs, azimuth }] of positions.entries()) {
    const files = [],
      hashes = []
    for (const v of views) {
      const frame = await take(
        p,
        s,
        v,
        'frames/' + id + '-' + String(i).padStart(2, '0'),
        false,
        utcMs,
        azimuth,
      )
      files.push(frame.file)
      hashes.push(frame.hash)
    }
    frames.push({ utcMs, azimuth, files, hashes })
  }
  const crop = horizons[s.id]
  const residuals: Awaited<ReturnType<typeof panResidual>>['standard'][] = []
  if (crop) {
    assert(
      positions.every(
        (pos, i) =>
          pos.utcMs === s.utcMs && (i === 0 || pos.azimuth - positions[i - 1]!.azimuth === 0.5),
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
    residuals.push(pair.standard, pair.reference, ...(pair.additional ?? []))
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
  console.log(id, frames.length, 'matched frames', ...residuals.map((r) => r.mean.toFixed(3)))
  const fps = c.pan ? 24 : n / 2
  return {
    ...s,
    id,
    name: c.crossing ? c.cue : s.name,
    notes:
      (c.crossing
        ? 'Slow motion includes extra frames at measured peaks. Time intervals vary.'
        : c.cue) +
      ' · ' +
      s.notes,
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
  // Only return captures made by this run. No server or filesystem access
  // is required when someone later opens the offline gallery.
  await p.route(url.origin + '/__c541/**', (route) => {
    const path = saved.get(route.request().url())
    return path ? route.fulfill({ path, contentType: 'image/png' }) : route.abort()
  })
  await p.goto(url.href)
  await expect(p).toHaveURL(url.href)
  await expect(p).toHaveTitle(/Cloud study/i)
  await expect(
    p.getByLabel(sampling ? 'Left sampler' : 'Cloud precision', { exact: true }),
  ).toBeVisible()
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
    if (mode === 'capture') results.push(await stills(p, shot))
    else
      for (const clip of clips.filter((c) => c.id === id)) results.push(await motion(p, shot, clip))
  }
  await expect(p.locator('vite-error-overlay')).toHaveCount(0)
  assert.deepEqual(errors, [])
  const report = {
    mode,
    ...(sampling && { edition }),
    profile,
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
