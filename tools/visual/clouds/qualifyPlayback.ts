import assert from 'node:assert/strict'
import { mkdir, writeFile } from 'node:fs/promises'
import { parseArgs } from 'node:util'
import { join } from 'node:path'
import { chromium } from '@playwright/test'
import { chromiumOptions, openStudy } from './playbackTrial.ts'
import { recordWindow } from './reconstructionTiming.ts'
import {
  analyzeRun,
  gpuOffsets,
  observationPlan,
  verifyPlayback,
  type RunSpec,
  type Run,
  type Draw,
  type Snapshot,
  type PlaybackEvidence,
} from './playbackEvidence.ts'

const {
  values: { url: base, out, quick },
} = parseArgs({
  options: {
    url: { type: 'string', default: 'http://127.0.0.1:5196/' },
    out: { type: 'string' },
    quick: { type: 'boolean', default: false },
  },
})
assert(out, 'Choose a new directory with --out')
const url = new URL(base)
assert(
  url.protocol === 'http:' &&
    ['localhost', '127.0.0.1'].includes(url.hostname) &&
    !url.username &&
    !url.password,
)
url.search = '?phase=c55'

// This function is serialized into a clean Playwright context. Drain the
// existing counters regularly and only measure completed observer draws.
async function observe(spec: RunSpec) {
  const s = window.cloudStudy
  if (s.playing) s.toggle()
  await s.select(spec.id)
  s.resetView()
  s.setRate(spec.rate)
  Object.assign(s.settings, {
    split: false,
    profileLeft: spec.profile,
    method: 'B',
    profileView: 'final',
  })
  s.seek(spec.offset)
  await s.settle()
  const startUtc = s.scene.startUtcMs
  const [width, height] = window.cloudResources!().dimensions[0]!
  const signature = () => JSON.stringify([s.scene.id, s.view, s.rate, s.settings, s.landscape])
  const sky = signature()
  if (
    s.scene.id !== spec.id ||
    s.rate !== spec.rate ||
    s.playing ||
    !s.ready ||
    document.hidden ||
    window.reconstructionTrace
  )
    throw Error('Invalid playback start')
  const draws: Draw[] = [],
    samples: Snapshot[] = [],
    longTasks: number[] = []
  const wait = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms))
  let flights = 0
  function collect() {
    const raw = window.emberProbe.sample()
    const resources = window.cloudResources!()
    if (
      raw.hidden ||
      raw.contextLost ||
      !s.ready ||
      signature() !== sky ||
      resources.historyBytes ||
      resources.targets !== 1
    )
      throw Error('Interrupted playback or changed sky')
    samples.push({
      wall: raw.end,
      utc: s.utcMs,
      bytes: resources.bytes,
      textures: raw.textures,
      textureBytes: raw.textureBytes,
      bitmaps: raw.bitmapBytes,
    })
    longTasks.push(...raw.longTasks)
  }
  window.emberProbe.sample()
  collect()
  window.reconstructionTrace = {
    begin() {},
    end(utc, solutions) {
      draws.push([performance.now(), utc])
      if (solutions?.length) flights++
    },
  }
  try {
    const chunks = Math.max(3, Math.ceil(spec.seconds / 60))
    s.toggle()
    for (let i = 1; i <= chunks; i++) {
      const due = samples[0]!.wall + (spec.seconds * 1000 * i) / chunks
      while (performance.now() < due) await wait(Math.max(1, due - performance.now()))
      if (!s.playing) throw Error('Playback stopped')
      collect()
    }
  } finally {
    delete window.reconstructionTrace
    if (s.playing) s.toggle()
  }
  await s.settle()
  let idle = null
  if (spec.pause) {
    const before = s.utcMs
    const start = window.emberProbe.sample().end
    while (performance.now() < start + spec.pause * 1000)
      await wait(Math.max(1, start + spec.pause * 1000 - performance.now()))
    const raw = window.emberProbe.sample()
    if (raw.hidden || raw.contextLost || s.playing || !s.ready) throw Error('Pause interrupted')
    idle = {
      elapsed: raw.end - start,
      before,
      after: s.utcMs,
      draws: raw.catalog.length,
      calls: raw.calls,
    }
  }
  return {
    ...spec,
    settings: { ...s.settings },
    view: { ...s.view },
    startUtc,
    width,
    height,
    samples,
    draws,
    flights,
    longTasks,
    idle,
  }
}
await mkdir(out)
const browser = await chromium.launch(chromiumOptions)
try {
  const { p, device, errors, warnings } = await openStudy(browser, url, /C\.5\.5/, 2)
  const report: PlaybackEvidence = {
    edition: 'C.5.5',
    quick,
    device,
    chromium: browser.version(),
    warnings: [],
    runs: [],
  }
  const plan = observationPlan(quick)
  for (const spec of plan) {
    console.log(spec.id, spec.profile, spec.seconds, 's', spec.rate + '×')
    const run: Run = { ...(await p.evaluate(observe, spec)), times: [] }
    for (const off of gpuOffsets(spec, device.gpuTimer)) {
      const start = run.startUtc + run.offset + off
      const interval = { start, end: start + 500 }
      const trace = await p.evaluate(recordWindow, { ...interval, timer: true })
      run.times.push({ interval, trace })
    }
    assert.deepEqual(errors, [])
    const result = analyzeRun(run, device.gpuTimer)
    console.log(
      result.total.perSecond.toFixed(2),
      'draws/s',
      result.total.p95,
      'p95',
      result.review,
    )
    report.runs.push(run)
    report.warnings = [...warnings]
    if (report.runs.length === plan.length) verifyPlayback(report)
    await writeFile(join(out, 'results.json'), JSON.stringify(report))
  }
} finally {
  await browser.close()
}
