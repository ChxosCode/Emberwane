// Exercise the same coverage, compact trace cache and shutter used by the
// browser. No camera, graphics, UI or async worker scheduling is timed.
import { structureLabels, type Structure } from '../fragmentation/settings'
import { materialOptions } from '../materials/benchOptions'
import { createNumericalSky, type NumericalModel } from './numericalSky'
import { flightObserver } from './observer'
import { integrateFlight, LIGHT_HISTORY_MS } from './exposure'
import { motionSolution, type MotionSolution } from '../solutions'
import { geminidShower } from '../showers'
import { perseidMorning, perseidWindows } from '../showers/perseidBench'
import { perseidNumericalDefinition } from '../showers/perseidNumerical'
import { assessSolution, environmentAtPeak } from '../visibility/sightings'
import { defaultConditions } from '../visibility/environment'

const sites = [
  { name: 'Chicago', latitudeDeg: 41.8781, longitudeDeg: -87.6298, elevationM: 180 },
  { name: 'Low radiant', latitudeDeg: 0, longitudeDeg: -2, elevationM: 10 },
  { name: 'Hidden crossings', latitudeDeg: 0, longitudeDeg: 7, elevationM: 10 },
]
const args = process.argv.slice(2)
const { profile, realization, key } = materialOptions(args)
console.log('Material', key, 'draw', realization)
const structure = (args.find((a) => a.startsWith('--structure='))?.slice('--structure='.length) ??
  'intact') as Structure
if (!Object.hasOwn(structureLabels, structure)) throw new Error('Unknown --structure')
console.log('Breakup', structureLabels[structure])
const seconds = Number(args.find((a) => a.startsWith('--seconds='))?.split('=')[1] ?? 10)
if (!Number.isInteger(seconds) || seconds < 1 || seconds > 3600)
  throw new RangeError('Use 1–3600 seconds')
const model: NumericalModel = args.includes('--classical') ? 'classical' : 'thermal'
if (model === 'classical' && structure !== 'intact')
  throw new Error('Fragmentation requires Thermal')
const per = args.includes('--perseids')
const shower = per ? perseidNumericalDefinition : geminidShower
const minimumMg = Number(
  args.find((a) => a.startsWith('--minimum='))?.slice(10) ?? shower.defaults.minimumMg,
)
if (!shower.massThresholds.includes(minimumMg))
  throw new Error('Choose a supported minimum mass in mg')
const rate = Number(args.find((a) => a.startsWith('--rate='))?.slice(7) ?? 1)
if (![1, 2, 5, 10, 30, 60].includes(rate)) throw new Error('Use 1, 2, 5, 10, 30 or 60× playback')
const windows = per
  ? args.includes('--chicago')
    ? [perseidMorning]
    : perseidWindows
  : sites.slice(0, args.includes('--chicago') ? 1 : sites.length).map((site) => ({
      site,
      label: site.name,
      start: Date.UTC(2026, 11, 14, 8),
    }))
const percentile = (values: number[], p: number) =>
  values.slice().sort((a, b) => a - b)[Math.ceil(values.length * p) - 1]!
function prepare<T>(job: Generator<number, T>) {
  let result = job.next()
  while (!result.done) result = job.next()
  return result.value
}
type Window = (typeof windows)[number]
function engine({ site }: Window) {
  return createNumericalSky(site, 837294, model, undefined, profile, realization, structure, shower)
}
function measure(window: Window) {
  const { site, start, label } = window
  const sky = engine(window)
  const observer = flightObserver(site)
  const pages: number[] = [],
    frames: number[] = []
  let flux = 0,
    sent = 0,
    peakWorkingBytes = 0
  const visible = new Map<string, { motion: MotionSolution; size: number }>()
  const begin = performance.now()
  let cold = 0,
    first = 0
  for (let i = 0; i < seconds; i++) {
    const startMs = start + i * 1000
    const before = performance.now()
    const page = prepare(
      sky.exposure({ startMs, endMs: startMs + 1000, minimumMg }, new Set(visible.keys())),
    )
    const dt = performance.now() - before
    if (i === 0) cold = dt
    else pages.push(dt)
    const ids = new Set(page.ids)
    for (const id of visible.keys()) if (!ids.has(id)) visible.delete(id)
    for (const trace of page.traces) {
      const size = trace.knots.byteLength
      sent += size
      visible.set(trace.entry.id, { motion: motionSolution(trace), size })
    }
    peakWorkingBytes = Math.max(
      peakWorkingBytes,
      [...visible.values()].reduce((a, b) => a + b.size, 0),
    )
    const motions = page.ids.map((id) => visible.get(id)!.motion)
    for (let frame = 0; frame < 60; frame += rate) {
      const utc = startMs + (frame * 1000) / 60
      const t0 = performance.now()
      let light = 0
      for (const motion of motions) {
        if (motion.endMs >= utc - LIGHT_HISTORY_MS && motion.onsetMs <= utc)
          integrateFlight(
            motion,
            observer,
            utc,
            (_, h, w) => {
              light += h + w
            },
            0.2,
          )
      }
      frames.push(performance.now() - t0)
      flux += light
      if (!i && !frame) first = light
    }
  }
  const total = performance.now() - begin
  const stats = sky.stats()
  const jump = performance.now()
  if (per) {
    const later = start + 6 * 3600_000
    prepare(sky.exposure({ startMs: later, endMs: later + 1000, minimumMg }))
  }
  const before = performance.now()
  const repeat = prepare(sky.exposure({ startMs: start, endMs: start, minimumMg }))
  let replay = 0
  for (const trace of repeat.traces)
    integrateFlight(
      motionSolution(trace),
      observer,
      start,
      (_, h, w) => {
        replay += h + w
      },
      0.2,
    )
  const seek = performance.now() - before
  if (first !== replay || !Number.isFinite(flux)) throw new Error('Exposure diverged on replay')
  return {
    site: label,
    'Cold page ms': cold.toFixed(1),
    'Next page p95 ms': pages.length ? percentile(pages, 0.95).toFixed(1) : '—',
    'Frame p95 ms': percentile(frames, 0.95).toFixed(2),
    'CPU total s': (total / 1000).toFixed(2),
    ...(per && { '+6h ms': (before - jump).toFixed(1) }),
    'Rewind ms': seek.toFixed(1),
    Solves: stats.solves,
    Evictions: stats.evictions,
    'Cache MiB': (stats.bytes / 1048576).toFixed(2),
    'Page max MiB': (peakWorkingBytes / 1048576).toFixed(2),
    'Payload MiB': (sent / 1048576).toFixed(2),
  }
}

// Use a fresh cache for each one-minute query. Evaluate the entire flight
// at each model's own peak, independent of the display and exposure cache.
function report(window: Window) {
  const sky = engine(window)
  const { site, start, label } = window
  const observer = flightObserver(site)
  const environments = new Map<number, ReturnType<typeof environmentAtPeak>>()
  let peaks = 0,
    candidates = 0,
    seen = 0,
    expected = 0
  const before = performance.now()
  const job = sky.peaks({ startMs: start, endMs: start + 60000, minimumMg }, (motion) => {
    const second = Math.floor(motion.peakMs / 1000)
    let env = environments.get(second)
    if (!env) {
      env = environmentAtPeak(motion, site, defaultConditions, shower)
      environments.set(second, env)
    }
    const result = assessSolution(motion, observer, env)
    peaks++
    if (result.probability > 0) candidates++
    if (result.seen) seen++
    expected += result.referenceProbability
  })
  // Mirror the visibility worker's cooperative 14 ms turns. Measure CPU work
  // between yields, excluding the event loop and message delivery.
  let firstSlice = 0,
    longestSlice = 0,
    longestStep = 0,
    sliceStart = before,
    last = before
  for (;;) {
    const { done } = job.next()
    const now = performance.now()
    longestStep = Math.max(longestStep, now - last)
    last = now
    if (done || now - sliceStart >= 14) {
      firstSlice ||= now - sliceStart
      longestSlice = Math.max(longestSlice, now - sliceStart)
      sliceStart = now
    }
    if (done) break
  }
  return {
    site: label,
    ms: (last - before).toFixed(1),
    'First slice ms': firstSlice.toFixed(1),
    'Max slice ms': longestSlice.toFixed(1),
    'Max step ms': longestStep.toFixed(1),
    peaks,
    candidates,
    expected: expected.toFixed(4),
    seen,
    ...sky.stats(),
  }
}
console.log(
  shower.name,
  model,
  seconds,
  'simulated seconds at 60 Hz · CPU only · seed 837294',
  rate + '×',
  minimumMg + ' mg',
)
console.table(windows.map(measure))
if (args.includes('--reports')) console.table(windows.map(report))
