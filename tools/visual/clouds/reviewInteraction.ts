// D.2. Compare complete independent skies at identical simulation instants.
// Gallery frame rate and browser screenshots never enter the live timings.
import assert from 'node:assert/strict'
import { mkdir, writeFile } from 'node:fs/promises'
import { dirname, join, resolve } from 'node:path'
import { pathToFileURL } from 'node:url'
import { parseArgs } from 'node:util'
import { chromium, expect, type Page } from '@playwright/test'
import { sha256 } from '../../release/artifact.ts'
import { gallery, type Capture } from './gallery.ts'
import { chromiumOptions, openStudy } from './playbackTrial.ts'
import { framePrefix } from './qualificationGallery.ts'
import { recordWindow, verifyWindow } from './reconstructionTiming.ts'
import { interactionEdition as edition, treatments, type Treatment } from './interaction.ts'

const { values } = parseArgs({
  options: {
    url: { type: 'string', default: 'http://127.0.0.1:5196/' },
    mode: { type: 'string', default: 'capture' },
    scenes: { type: 'string' },
    dpr: { type: 'string' },
    out: { type: 'string' },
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
url.search = '?phase=d2'
const mode = values.mode
const timing = mode === 'timing'
const motion = mode === 'motion'
const densities = !timing ? [1] : values.dpr ? [Number(values.dpr)] : [1, 2]
assert(
  values.out &&
    (timing || motion || mode === 'capture') &&
    (!values.dpr || timing) &&
    densities.every((d) => d === 1 || d === 2),
  'Use --out <new directory> --mode capture|motion|timing [--dpr 1|2 for timing]',
)
const out = resolve(values.out)
const clips = ['CL44', 'CL46', 'CL50', 'CL51']
const stills = [
  'CL44',
  'CL45',
  'CL46',
  'CL47',
  'CL48',
  'CL49',
  'CL50',
  'CL51',
  'CL52',
  'CL53',
  'CL54',
  'CL07',
  'CL08',
  'CL22',
  'CL23',
  'CL27',
  'CL40',
]
const available = motion || timing ? clips : stills
const ids = values.scenes?.split(',') ?? available
assert(
  ids.length === new Set(ids).size && ids.every((id) => available.includes(id)),
  'Choose distinct scenes from ' + available.join(', '),
)
const methods: Treatment[] = ['integrated', 'direct', 'clear']

async function select(p: Page, id: string) {
  return p.evaluate(async (id) => {
    const s = window.cloudStudy
    if (s.playing) s.toggle()
    await s.select(id)
    if (!s.ready || s.scene.id !== id) throw Error(s.error || 'Unknown scene ' + id)
    s.resetView()
    s.setRate(1)
    Object.assign(s.settings, {
      art: 'evolved',
      method: 'B',
      treatment: 'integrated',
      profileLeft: 'balanced',
      profileView: 'final',
      split: false,
      artSplit: false,
    })
    s.seek(s.scene.peakMs)
    await s.settle()
    return {
      id,
      name: s.scene.name,
      view: { ...s.view },
      utcMs: s.scene.startUtcMs + s.scene.peakMs,
      landscape: s.landscape,
      field: s.settings.field!,
      structure: s.settings.structure,
    }
  }, id)
}
type Shot = Awaited<ReturnType<typeof select>>

async function pose(p: Page, s: Shot, treatment: Treatment, utcMs: number) {
  const info = await p.evaluate(
    async ({ treatment, utcMs }) => {
      const study = window.cloudStudy,
        cfg = study.settings
      cfg.treatment = treatment
      study.seek(utcMs - study.scene.startUtcMs)
      await study.settle()
      if (
        !study.ready ||
        study.playing ||
        study.replaying ||
        document.hidden ||
        cfg.artSplit ||
        cfg.split ||
        cfg.treatment !== treatment ||
        cfg.profileView !== 'final' ||
        cfg.method !== 'B' ||
        cfg.art !== 'evolved' ||
        cfg.profileLeft !== 'balanced'
      )
        throw Error(study.error || 'Unexpected treatment or playback state')
      // CL52 loads its compact Thermal trace asynchronously after the sky
      // is ready. The paused key must contain the actual event on all sides.
      const deadline = performance.now() + 15000
      let snapshot = window.cloudLighting?.()
      while (
        study.scene.id === 'CL52' &&
        (snapshot?.scene !== 'CL52' ||
          snapshot.utc !== utcMs ||
          snapshot.treatment !== treatment ||
          !snapshot.flash?.generated)
      ) {
        if (performance.now() >= deadline)
          throw Error('CL52 generated flight unavailable at the key instant')
        await study.settle()
        snapshot = window.cloudLighting?.()
      }
      if (
        !snapshot ||
        snapshot.scene !== study.scene.id ||
        snapshot.utc !== utcMs ||
        snapshot.treatment !== treatment
      )
        throw Error('Stale lighting snapshot')
      return {
        shot: {
          id: study.scene.id,
          name: study.scene.name,
          view: { ...study.view },
          utcMs: study.utcMs,
          landscape: study.landscape,
          field: cfg.field!,
          structure: cfg.structure,
        },
        lighting: snapshot.lighting,
        flash: snapshot.flash,
        resources: window.cloudResources!(),
      }
    },
    { treatment, utcMs },
  )
  assert.deepEqual(info.shot, { ...s, utcMs })
  return { lighting: info.lighting, flash: info.flash, resources: info.resources }
}

async function capture(p: Page, s: Shot) {
  const moon = s.id === 'CL44'
  const gap = s.id === 'CL50' || s.id === 'CL22'
  // D.1.5 Evolved's fixed benchmark. Never label this the best contrast time.
  const clearPeak = 1734163567991.48
  const keyUtcMs = gap ? clearPeak - 76.78125 : s.utcMs
  const start = moon ? s.field.epochMs : s.utcMs - 500
  const step = moon ? 1000 : 50
  const fps = moon ? 10 : 20
  const times = new Set([keyUtcMs])
  if (motion && gap) times.add(clearPeak)
  if (motion) for (let i = 0; i < 20; i++) times.add(start + step * i)
  const frames = [...times]
    .sort((a, b) => a - b)
    .map((utcMs) => ({
      ...s.view,
      utcMs,
      atMs: motion ? (utcMs - start) / (moon ? 10 : 1) : 0,
      files: [] as string[],
      hashes: [] as string[],
    }))
  const key = frames.findIndex((f) => f.utcMs === keyUtcMs)
  const diagnostics = []
  for (const treatment of methods) {
    for (const [index, frame] of frames.entries()) {
      const snapshot = await pose(p, s, treatment, frame.utcMs)
      const file = (motion ? framePrefix(s.id, index) : s.id) + '-' + treatment + '.png'
      const hash = sha256(await p.screenshot({ path: join(out, file) }))
      frame.files.push(file)
      frame.hashes.push(hash)
      if (index === key) diagnostics.push({ treatment, ...snapshot })
    }
  }
  if (motion)
    assert(new Set(frames.map((f) => f.hashes[0])).size > 1, 'Static Integrated clip ' + s.id)
  const images = methods.map((t, i) => ({
    label: treatments[t],
    file: frames[key]!.files[i]!,
    hash: frames[key]!.hashes[i]!,
    difference: null,
  }))
  const label = gap ? 'D.1.5 received peak · −76.78 ms' : moon ? 'Partial moonlight' : 'Flash key'
  const markers = [{ label, index: key }]
  if (motion && gap)
    markers.push({
      label: 'Clear received peak',
      index: frames.findIndex((f) => f.utcMs === clearPeak),
    })
  const notes = [
    'Evolved · Balanced 448',
    motion ? (moon ? 'Moon passage · 10×' : '1×') : null,
    gap ? 'D.1.5 received peak · −76.78 ms from clear peak' : null,
  ]
    .filter(Boolean)
    .join(' · ')
  console.log(s.id, frames.length, 'matched poses')
  return {
    ...s,
    utcMs: keyUtcMs,
    seed: s.field.seed,
    notes,
    images,
    diagnostics,
    ...(motion && { clip: { fps, durationMs: 20000 / fps, key, markers, frames } }),
  }
}

async function measure(p: Page, s: Shot, gpu: boolean) {
  const interval = { start: s.utcMs - 250, end: s.utcMs + 250 }
  const runs = []
  for (const treatment of methods) {
    const snapshot = await pose(p, s, treatment, s.utcMs)
    async function live(timer: boolean) {
      const raw = await p.evaluate(recordWindow, { ...interval, timer })
      return { ...raw, ...verifyWindow(interval, raw.draws, timer) }
    }
    const pacing = await live(false)
    const timed = gpu ? await live(true) : null
    console.log(
      s.id,
      treatment,
      'p95 gap',
      pacing.cadence!.p95?.toFixed(2),
      'ms · GPU median',
      timed?.gpu?.median.toFixed(2) ?? 'unavailable',
    )
    runs.push({ treatment, ...snapshot, pacing, timed })
  }
  return { ...s, interval, runs }
}

async function inspect(p: Page, results: Capture[]) {
  const file = join(out, 'index.html')
  await writeFile(file, gallery(results, { width: 1280, height: 800, edition }))
  await p.goto(pathToFileURL(file).href)
  await expect(p.locator('#left option')).toHaveCount(methods.length)
  if (motion) await p.locator('#next').click()
  await p.locator('#right').selectOption({ label: 'Clear' })
  await expect(p.locator('#b')).toHaveAttribute('src', /clear\.png$/)
  await p.evaluate(async () => {
    const images = [...document.querySelectorAll<HTMLImageElement>('.frame img')]
    await Promise.all(images.map((im) => im.decode()))
    if (
      images.length !== 2 ||
      images.some((im) => im.naturalWidth !== 1280 || im.naturalHeight !== 800)
    )
      throw Error('Offline comparison frame unavailable')
  })
}

await mkdir(dirname(out), { recursive: true })
await mkdir(out)
if (motion) await mkdir(join(out, 'frames'))
const browser = await chromium.launch(chromiumOptions)
try {
  const reports = []
  for (const dpr of densities) {
    const { p, device, errors, warnings } = await openStudy(browser, url, edition, dpr)
    const visuals = [],
      measurements = []
    for (const id of ids) {
      const s = await select(p, id)
      if (timing) measurements.push(await measure(p, s, device.gpuTimer))
      else visuals.push(await capture(p, s))
      assert.deepEqual(errors, [])
    }
    if (!timing) await inspect(p, visuals)
    assert.deepEqual(errors, [])
    reports.push({ device, dpr, warnings: [...warnings], results: timing ? measurements : visuals })
    await writeFile(
      join(out, 'results.json'),
      JSON.stringify({ edition, mode, chromium: browser.version(), reports }, null, 2),
    )
    await p.context().close()
  }
} finally {
  await browser.close()
}
