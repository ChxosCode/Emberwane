// Independent complete renders, including each candidate's own celestial path.
// Recordings are for visual comparison only. Time live, solo draws separately.
import assert from 'node:assert/strict'
import { mkdir, readFile, writeFile } from 'node:fs/promises'
import { dirname, join, resolve } from 'node:path'
import { pathToFileURL } from 'node:url'
import { parseArgs } from 'node:util'
import { chromium, expect, type Page } from '@playwright/test'
import { sha256 } from '../../release/artifact.ts'
import type { View } from '../../../src/observer/view.ts'
import { artCandidates, artClips, artStills, artTimeline } from './artGallery.ts'
import { artPresets, setArtWeather } from './artWeather.ts'
import { skyRay } from './weather.ts'
import { placeRegion, regionLimit } from '../../../src/simulation/clouds/weather.ts'
import { peaks } from './captureReview.ts'
import { gallery, type Capture } from './gallery.ts'
import { chromiumOptions, openStudy } from './playbackTrial.ts'
import { profileSettings } from './profiles.ts'
import { framePrefix } from './qualificationGallery.ts'
import { recordWindow, verifyWindow } from './reconstructionTiming.ts'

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
url.search = '?phase=d15'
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
const available = motion ? artClips.map((c) => c.id) : artStills
const ids = values.scenes?.split(',') ?? (timing ? ['CL02', 'CL06', 'CL40'] : available)
assert(
  ids.length === new Set(ids).size && ids.every((id) => available.includes(id)),
  'Choose distinct scenes from ' + available.join(', '),
)
const edition = 'D.1.5'
type Art = (typeof artCandidates)[number][0]
type Quality = 'balanced' | 'linear' | 'detail' | 'high' | 'clear'

async function selectScene(p: Page, id: string) {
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
      profileLeft: 'balanced',
      profileView: 'final',
      split: false,
    })
    s.seek(s.scene.peakMs)
    await s.settle()
    return {
      id,
      name: s.scene.name,
      view: { ...s.view },
      utcMs: s.utcMs,
      landscape: s.landscape,
      field: s.settings.field!,
      structure: s.settings.structure,
      nativeSeed: s.settings.seed,
    }
  }, id)
}
type Shot = Awaited<ReturnType<typeof selectScene>>

async function pose(
  p: Page,
  shot: Shot,
  art: Art,
  utcMs: number,
  view: View,
  quality: Quality = 'balanced',
) {
  const result = await p.evaluate(
    async ({ art, quality, utcMs, view }) => {
      const s = window.cloudStudy
      const cfg = s.settings
      Object.assign(cfg, {
        art,
        method: quality === 'clear' ? 'off' : 'B',
        profileLeft: quality === 'clear' ? 'balanced' : quality,
        split: false,
      })
      Object.assign(s.view, view)
      s.seek(utcMs - s.scene.startUtcMs)
      await s.settle()
      if (
        !s.ready ||
        s.playing ||
        s.replaying ||
        document.hidden ||
        cfg.split ||
        cfg.art !== art ||
        cfg.profileView !== 'final' ||
        cfg.method !== (quality === 'clear' ? 'off' : 'B')
      )
        throw Error(s.error || 'Unexpected candidate or playback state')
      const resources = art === 'original-b' ? null : window.cloudResources!()
      return {
        actual: {
          id: s.scene.id,
          utcMs: s.utcMs,
          view: { ...s.view },
          landscape: s.landscape,
          field: cfg.field,
          structure: cfg.structure,
        },
        resources,
      }
    },
    {
      art,
      quality,
      view: { azimuth: view.azimuth, altitude: view.altitude, fov: view.fov },
      utcMs,
    },
  )
  const { id, landscape, field, structure } = shot
  const { azimuth, altitude, fov } = view
  assert.deepEqual(result.actual, {
    id,
    landscape,
    field,
    structure,
    utcMs,
    view: { azimuth, altitude, fov },
  })
  const r = result.resources
  if (r) {
    if (quality === 'clear') assert.equal(r.bytes, 0)
    else assert.deepEqual(r.widths, [profileSettings[quality].width])
    assert.equal(r.historyBytes, 0)
  }
  return r
}

async function capture(p: Page, s: Shot) {
  const clip = motion ? artClips.find((c) => c.id === s.id) : undefined
  const bookmarks = s.id === 'CL22' ? await peaks(p) : []
  const timeline = clip ? artTimeline(clip, s.utcMs, s.view, bookmarks) : undefined
  const uncurated = s.id === 'CL02' && s.nativeSeed !== s.field.seed
  const id = uncurated ? s.id + '-' + s.field.seed : s.id
  const poses = timeline?.poses ?? [{ ...s.view, utcMs: bookmarks[2]?.utcMs ?? s.utcMs, atMs: 0 }]
  const frames = poses.map((v) => ({ ...v, files: [] as string[], hashes: [] as string[] }))
  for (const [art] of artCandidates) {
    for (const [i, frame] of frames.entries()) {
      await pose(p, s, art, frame.utcMs, frame)
      const file = (motion ? framePrefix(id, i) : id) + '-' + art + '.png'
      const path = join(out, file)
      const hash = sha256(await p.screenshot({ path }))
      assert.equal(sha256(await readFile(path)), hash, file)
      frame.files.push(file)
      frame.hashes.push(hash)
    }
  }
  if (motion)
    assert(new Set(frames.map((f) => f.hashes[0])).size > 1, 'Static Evolved clip ' + s.id)
  const key = timeline?.key ?? 0
  const main = frames[key]!
  const notes = [
    clip?.cue,
    uncurated ? 'Uncurated seed · Only the modern skies change' : undefined,
    'Original B seed ' + s.nativeSeed,
    'Modern views at Balanced 448',
    s.id === 'CL22'
      ? 'Key moment at the Evolved cloudy peak. Only the modern skies contain the moving clearing.'
      : undefined,
    s.id === 'CL21' ? 'Placed clouds belong to the modern skies.' : undefined,
  ]
    .filter(Boolean)
    .join(' · ')
  const images = artCandidates.map(([art, label], i) => ({
    art,
    label,
    file: main.files[i]!,
    hash: main.hashes[i]!,
    difference: null,
  }))
  console.log(id, frames.length, 'matched poses')
  return {
    ...s,
    id,
    name: uncurated ? 'Daylight · Seed ' + s.field.seed : s.name,
    utcMs: main.utcMs,
    seed: s.field.seed,
    notes,
    images,
    ...(timeline && {
      clip: {
        fps: timeline.fps,
        key,
        markers: timeline.markers,
        durationMs: timeline.durationMs,
        frames,
      },
    }),
  }
}

// Include the heaviest controls with all region slots in view. This uses
// the same mappings and anchors as interactive placement, never a custom
// high density override. Every solo profile sees precisely these edits.
async function stress(p: Page, s: Shot) {
  const input = { field: s.field, structure: s.structure }
  setArtWeather(input, { ...artPresets.heavy, scale: 4.5, development: 100, speed: 30 }, s.utcMs)
  for (let i = 0; i < regionLimit; i++) {
    const ray = skyRay(s.view, ((i % 4) - 1.5) * 0.38, i < 4 ? 0.25 : -0.25, 1.6)
    input.field = placeRegion(input.field, 'low', i % 3 === 1 ? 'clearing' : 'cloud', ray, s.utcMs)
  }
  await p.evaluate((data) => {
    Object.assign(window.cloudStudy.settings, data)
  }, input)
  return { ...s, ...input, name: 'Heavy · 8 edits' }
}

// A short check of the three modern fields and Evolved's profile choices.
// No performance inference from native B, which uses a different atmosphere.
async function measure(p: Page, s: Shot, gpu: boolean) {
  const interval = { start: s.utcMs - 250, end: s.utcMs + 250 }
  const runs = []
  for (const [art, quality] of [
    ['current', 'clear'],
    ['current', 'balanced'],
    ['revived', 'balanced'],
    ['evolved', 'balanced'],
    ['evolved', 'linear'],
    ['evolved', 'detail'],
    ['evolved', 'high'],
  ] as const) {
    const resources = await pose(p, s, art, s.utcMs, s.view, quality)
    async function live(timer: boolean) {
      const raw = await p.evaluate(recordWindow, { ...interval, timer })
      return { ...raw, ...verifyWindow(interval, raw.draws, timer) }
    }
    const pacing = await live(false)
    const timed = gpu ? await live(true) : null
    console.log(
      s.id,
      art,
      quality,
      'p95 gap',
      pacing.cadence!.p95?.toFixed(2),
      'ms · GPU median',
      timed?.gpu?.median.toFixed(2) ?? 'unavailable',
    )
    runs.push({ art, quality, resources, pacing, timed })
  }
  return { ...s, interval, runs }
}

async function inspectGallery(p: Page, results: Capture[]) {
  const file = join(out, 'index.html')
  await writeFile(file, gallery(results, { width: 1280, height: 800, edition }))
  await p.goto(pathToFileURL(file).href)
  await expect(p.locator('#left option')).toHaveCount(artCandidates.length)
  if (motion) await p.locator('#next').click()
  await p.locator('#right').selectOption({ label: 'Revived' })
  await expect(p.locator('#b')).toHaveAttribute('src', /revived\.png$/)
  await p.evaluate(async () => {
    const images = [...document.querySelectorAll<HTMLImageElement>('.frame img')]
    await Promise.all(images.map((im) => im.decode()))
    if (
      images.length !== 2 ||
      images.some((im) => im.naturalWidth !== 1280 || im.naturalHeight !== 800)
    )
      throw Error('Unexpected offline image dimensions')
  })
  for (const viewport of [
    { width: 1280, height: 800 },
    { width: 360, height: 780 },
  ]) {
    await p.setViewportSize(viewport)
    const overflow = await p.evaluate(
      () => document.documentElement.scrollWidth - window.innerWidth,
    )
    assert(overflow <= 1, 'Offline gallery wider than ' + viewport.width + ' px')
  }
}

await mkdir(dirname(out), { recursive: true })
await mkdir(out)
if (motion) await mkdir(join(out, 'frames'))
const browser = await chromium.launch(chromiumOptions)
try {
  const reports = []
  for (const dpr of densities) {
    const { p, device, warnings, errors } = await openStudy(browser, url, /D\.1\.5/, dpr)
    const visual: Capture[] = []
    const measured = []
    for (const id of ids) {
      const s = await selectScene(p, id)
      if (timing) {
        measured.push(await measure(p, s, device.gpuTimer))
        if (id === 'CL40') {
          const edited = await measure(p, await stress(p, s), device.gpuTimer)
          measured.push({ ...edited, id: 'CL40-edited' })
        }
      } else {
        visual.push(await capture(p, s))
        // Consecutive weather seeds make it easy to reproduce the draw
        // without cherry-picking. Keep the native reference at CL02.
        if (!motion && id === 'CL02') {
          for (const offset of [1, 2, 3]) {
            const field = { ...s.field, seed: s.field.seed + offset }
            await p.evaluate((field) => {
              window.cloudStudy.settings.field = field
            }, field)
            visual.push(await capture(p, { ...s, field }))
          }
        }
      }
      assert.deepEqual(errors, [])
    }
    if (!timing) await inspectGallery(p, visual)
    assert.deepEqual(errors, [])
    reports.push({ dpr, device, warnings: [...warnings], results: timing ? measured : visual })
    await writeFile(
      join(out, 'results.json'),
      JSON.stringify({ edition, mode, chromium: browser.version(), reports }, null, 2),
    )
    await p.context().close()
  }
} finally {
  await browser.close()
}
