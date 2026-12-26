// Shared cloud evidence harness. Expose only saved local PNGs for comparison.
import assert from 'node:assert/strict'
import { mkdir, writeFile } from 'node:fs/promises'
import { dirname, join, resolve } from 'node:path'
import { parseArgs } from 'node:util'
import { chromium, expect, type Page } from '@playwright/test'
import { sha256 } from '../../release/artifact.ts'
import { installProbe } from '../../release/performance/probe.ts'
import { gallery, type Capture } from './gallery.ts'
import { defaultTuning } from './lighting.ts'
import { control, candidate } from './optimization.ts'
import type { SpatialChoice } from '../../../src/renderer/clouds/spatial.ts'
import type { Look } from './optimizationGallery.ts'
import { viewport } from './reconstructionEvidence.ts'

export async function selectShot(p: Page, id: string, spatial = false) {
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
        throw Error(s.error || 'Missing cloud study or astronomical sources')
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
    { id, generator, control: spatial ? candidate : control, tuning: defaultTuning() },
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
export type Shot = Awaited<ReturnType<typeof selectShot>>

export async function peaks(p: Page) {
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

type SpatialLook = {
  key: string
  label: string
  choice: SpatialChoice
  dense?: boolean
  clear?: never
  background?: never
}
export function captureSession(
  edition: 'C.5.4.3' | 'C.5.4.4a' | 'C.5.4.4b' | 'C.5.4.5' | 'C.5.5' | 'D.1',
) {
  const direct = edition === 'D.1'
  const qualification = direct || edition === 'C.5.5'
  const integrated = edition === 'C.5.4.5' || qualification
  const temporal = edition === 'C.5.4.4b'
  const spatial = edition !== 'C.5.4.3'
  const { values } = parseArgs({
    args: process.argv.slice(edition === 'C.5.4.5' ? 3 : 2),
    options: {
      url: { type: 'string', default: 'http://127.0.0.1:5196/' },
      out: { type: 'string' },
      mode: { type: 'string', default: temporal || qualification ? 'motion' : 'stills' },
      quick: { type: 'boolean' },
      scenes: { type: 'string' },
      frames: { type: 'string' },
      profiles: { type: 'string' },
      tracks: { type: 'string' },
      variant: { type: 'string' },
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
  const variant = values.variant ?? 'integrated'
  if (qualification)
    assert(
      values.mode === 'motion' && !values.frames && !values.variant,
      'Use --out <new directory> [--quick] [--scenes CL24,CL06]',
    )
  else assert(!values.quick, 'Quick capture is available in C.5.5')
  assert(
    integrated
      ? ['integrated', 'baseline', 'legacy', 'prefilter'].includes(variant)
      : !values.variant,
  )
  url.search = direct
    ? '?phase=d1'
    : qualification
      ? '?phase=c55'
      : integrated && variant !== 'legacy'
        ? '?phase=c545'
        : temporal || integrated
          ? '?phase=c544b'
          : spatial
            ? '?phase=c544a'
            : '?phase=c543'
  const mode = values.mode === 'capture' ? 'stills' : values.mode
  assert(
    values.out && (mode === 'stills' || mode === 'motion'),
    temporal
      ? 'Use --out <new folder> [--profiles linear,camera] [--tracks pan] [--scenes CL24,CL31] [--frames 6…48 even]'
      : 'Use --out <new folder> [--mode stills|motion] [--scenes CL23,CL27] [--frames 8…48 even]',
  )
  const out = resolve(values.out)
  if (temporal) assert.equal(mode, 'motion', 'Temporal studies record ordered clips')
  else assert(!values.profiles && !values.tracks, 'Use profiles and tracks with review:temporal')

  const count = Number(values.frames ?? (temporal ? '10' : '12'))
  function scenes(stillIds: string[], clips: { id: string }[]) {
    const ids = mode === 'stills' ? stillIds : [...new Set(clips.map((c) => c.id))]
    const selection = values.scenes?.split(',') ?? ids
    assert(
      selection.every((id) => ids.includes(id)) && new Set(selection).size === selection.length,
      'Choose unique scenes from ' + ids.join(', '),
    )
    return selection
  }
  const route = direct
    ? '/__d1/'
    : qualification
      ? '/__c55/'
      : integrated
        ? '/__c545/'
        : temporal
          ? '/__c544b/'
          : spatial
            ? '/__c544a/'
            : '/__c543/'
  const source = (file: string) => new URL(route + file, url).href
  const saved = new Map<string, string>(),
    errors: string[] = [],
    warnings = new Set<string>()

  async function save(p: Page, file: string) {
    assert(/^(frames\/)?[\w-]+\.png$/.test(file), 'Unexpected PNG name')
    const path = join(out, file)
    assert(!saved.has(source(file)), 'Duplicate capture name')
    const png = await p.screenshot({ path })
    saved.set(source(file), path)
    assert.deepEqual(errors, [])
    return { file, hash: sha256(png) }
  }

  async function take<V extends Look | SpatialLook>(
    p: Page,
    s: Shot,
    v: V,
    prefix: string,
    utcMs = s.utcMs,
    view = s.view,
  ) {
    assert.equal('width' in v.choice, spatial)
    const method = v.clear ? 'off' : v.dense ? 'C' : 'B'
    const optView = v.background ? 'background' : 'final'
    const { resources, actual, sources } = await p.evaluate(
      async ({ choice, method, optView, utcMs, view, variant, integrated, key }) => {
        const study = window.cloudStudy,
          cfg = study.settings
        const isSpatial = 'width' in choice
        if (integrated) {
          const profile = key === 'dense' ? 'detail' : key
          Object.assign(
            cfg,
            variant === 'legacy'
              ? { temporalLeft: profile, temporalRight: profile, temporalView: 'final' }
              : {
                  profileLeft: profile,
                  profileRight: profile,
                  profileView: 'final',
                  profileVariant: variant,
                },
          )
        }
        if (isSpatial) {
          Object.assign(cfg, {
            method,
            spatialLeft: choice,
            spatialRight: choice,
            spatialMode: 'combined',
            spatialView: 'final',
          })
        } else Object.assign(cfg, { method, optLeft: choice, optRight: choice, optView })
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
          (isSpatial && (cfg.spatialMode !== 'combined' || cfg.spatialView !== 'final')) ||
          cfg.diagnostic !== 'final' ||
          cfg.samplingDiagnostic !== 'final' ||
          cfg.filterLeft !== 'linear' ||
          cfg.precision !== 'auto' ||
          cfg.maxSamples !== 64 ||
          cfg.spacingM !== 350
        )
          throw Error(study.error || 'Unmatched cloud capture')
        if (
          integrated &&
          method === 'B' &&
          (variant === 'legacy'
            ? cfg.temporalLeft !== key
            : cfg.profileLeft !== key || cfg.profileVariant !== variant)
        )
          throw Error('Wrong quality profile')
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
            choice: isSpatial ? cfg.spatialLeft : cfg.optLeft,
            optView: cfg.optView,
            method: cfg.method,
          },
        }
      },
      { choice: v.choice, method, optView, utcMs, view, variant, integrated, key: v.key },
    )
    const { id, landscape, field, structure, tuning, air, sunlight, moonlight, generator } = s
    if ('width' in v.choice) {
      assert.deepEqual(resources.widths, [v.dense ? viewport.width : v.choice.width])
      assert.equal(resources.noiseBytes, v.choice.pattern === 'blue' ? 4096 : 0)
    }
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
    const image = await save(p, prefix + '-' + v.key + '.png')
    return { ...v, resources, sources, ...image, difference: null }
  }

  async function run(capture: (page: Page, id: string) => Promise<Capture[]>, selection: string[]) {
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
      await p.route(url.origin + route + '**', (route) => {
        const path = saved.get(route.request().url())
        return path ? route.fulfill({ path, contentType: 'image/png' }) : route.abort()
      })
      await p.goto(url.href)
      await expect(p).toHaveURL(url.href)
      await expect(p).toHaveTitle(/Cloud study/i)
      if (qualification)
        await expect(p.getByRole('main', { name: direct ? /D\.1/ : /C\.5\.5/ })).toBeVisible()
      await p.waitForFunction(() => window.cloudStudy?.ready || window.cloudStudy?.error)
      await p.evaluate(() => window.cloudStudy.settle())
      await p.keyboard.press('h')
      await expect(p.locator('.study-controls')).toBeHidden()
      const device = await p.evaluate(() => window.emberProbe.device())
      assert.equal(device.width, viewport.width)
      assert.equal(device.height, viewport.height)
      const results: Capture[] = []
      for (const id of selection) {
        const items = await capture(p, id)
        if (items.some((item) => 'floatSupported' in item && !item.floatSupported))
          warnings.add('Floating point targets unavailable. Only RGBA8 was captured.')
        results.push(...items)
      }
      await expect(p.locator('vite-error-overlay')).toHaveCount(0)
      assert.deepEqual(errors, [])

      const report = {
        mode,
        edition,
        ...(integrated && { variant }),
        ...(qualification && { quick: !!values.quick }),
        quality: 'standard',
        filter: spatial ? 'varied' : 'linear',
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
  }
  return {
    out,
    quick: !!values.quick,
    mode,
    count,
    variant,
    scenes,
    source,
    take,
    save,
    run,
    profiles: values.profiles,
    tracks: values.tracks,
  }
}
