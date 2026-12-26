// Use the observer's UTC and real submission times together. The study has
// no wall-clock acceleration in the sustained 1× runs, even in quick mode.
import assert from 'node:assert/strict'
import { cadence } from '../../release/performance/metrics.ts'
import type { Device } from '../../release/performance/probe.ts'
import { verifyWindow, type Interval, type recordWindow } from './reconstructionTiming.ts'
import type { Settings } from './weather.ts'
import type { View } from '../../../src/observer/view.ts'

export type Finalist = 'balanced' | 'linear'
export const finalists: Finalist[] = ['balanced', 'linear']
export function observationPlan(quick: boolean) {
  const night = quick ? 60 : 1800
  const steady = quick ? 15 : 300
  const runs = [
    { id: 'CL06', seconds: night, pause: quick ? 10 : 60, rate: 1, offset: 2000 },
    { id: 'CL02', seconds: steady, pause: 0, rate: 1, offset: 2000 },
    { id: 'CL07', seconds: steady, pause: 0, rate: 1, offset: 2000 },
    { id: 'CL28', seconds: quick ? 15 : 60, pause: 0, rate: 60, offset: quick ? 450000 : 2000 },
  ]
  return runs.flatMap((run, i) =>
    (i % 2 ? [...finalists].reverse() : finalists).map((profile) => ({
      ...run,
      profile,
      seconds: profile === 'linear' ? Math.min(run.seconds, 600) : run.seconds,
    })),
  )
}
export type RunSpec = ReturnType<typeof observationPlan>[number]
export type Snapshot = {
  wall: number
  utc: number
  bytes: number
  textures: number
  textureBytes: number
  bitmaps: number
}
export type Draw = [wall: number, utc: number]
export interface Run extends RunSpec {
  startUtc: number
  settings: Settings
  view: View
  width: number
  height: number
  samples: Snapshot[]
  draws: Draw[]
  longTasks: number[]
  flights: number
  idle: null | { elapsed: number; before: number; after: number; draws: number; calls: number }
  times: { interval: Interval; trace: Awaited<ReturnType<typeof recordWindow>> }[]
}
export interface PlaybackEvidence {
  edition: 'C.5.5'
  quick: boolean
  device: Device
  chromium: string
  runs: Run[]
  warnings: string[]
}

export function analyzeRun(run: Run, timer: boolean) {
  const { id, profile, draws, samples, seconds, rate, settings, idle } = run
  const title = id + ' ' + profile
  const initial = samples[0]!,
    last = samples.at(-1)!
  assert(
    initial && samples.length === 1 + Math.max(3, Math.ceil(seconds / 60)) && draws.length >= 3,
    title + ' missing samples',
  )
  assert.equal(initial.utc, run.startUtc + run.offset)
  assert.equal(settings.profileLeft, profile)
  assert.equal(settings.profileVariant, 'integrated')
  assert.equal(settings.method, 'B')
  assert.equal(settings.split, false)
  assert.equal(settings.profileView, 'final')
  assert(settings.field && settings.quality === 'standard')
  assert.equal(run.width, profile === 'balanced' ? 448 : 384)
  assert.equal(run.height, (run.width * 5) / 8)
  assert(
    last.wall - initial.wall >= seconds * 1000 - 1 &&
      last.wall - initial.wall <= seconds * 1000 + 2000,
    title + ' duration',
  )
  assert.equal(last.utc, draws.at(-1)![1])
  const wall = draws.map(([t, utc], i) => {
    const [before, at] = draws[i - 1] ?? [initial.wall, initial.utc]
    assert(
      t >= initial.wall && t <= last.wall && t > before && utc >= at && (!i || utc > at),
      title + ' interrupted draw sequence',
    )
    return t
  })
  // Every checkpoint belongs to the last rendered instant, including
  // across intervals straddling a minute boundary.
  let cursor = 0
  const turns = samples.slice(1).map((sample, i) => {
    const prev = samples[i]!
    assert(
      sample.wall > prev.wall && sample.utc > prev.utc && sample.bytes > 0,
      title + ' empty checkpoint',
    )
    while (cursor + 1 < draws.length && draws[cursor + 1]![0] <= sample.wall) cursor++
    assert.equal(sample.utc, draws[cursor]![1], title + ' incorrect checkpoint UTC')
    return cadence(wall, prev.wall, sample.wall)
  })
  // Join before taking percentiles so boundary stalls cannot disappear.
  const total = cadence(wall, initial.wall, last.wall)
  const driftMs = (last.utc - initial.utc) / rate - (last.wall - initial.wall)
  const review: string[] = []
  const split = [0, 1, 2].map((i) =>
    cadence(
      wall,
      initial.wall + (i * (last.wall - initial.wall)) / 3,
      initial.wall + ((i + 1) * (last.wall - initial.wall)) / 3,
    ),
  )
  if (total.perSecond < 58 || total.p95 === null || total.p95 > 20 || total.over33 > 1)
    review.push('frame pacing')
  if (Math.abs(driftMs) > 1500) review.push('clock drift')
  if (split.some((t) => t.perSecond < 58 || (t.p95 ?? Infinity) > 20)) review.push('uneven thirds')
  if (
    samples.some(
      (t) =>
        t.bytes !== initial.bytes ||
        t.textures !== initial.textures ||
        t.textureBytes !== initial.textureBytes ||
        t.bitmaps !== initial.bitmaps,
    )
  )
    review.push('retained resources')
  assert.equal(!!idle, run.pause !== 0)
  if (idle) {
    assert(
      idle.elapsed >= run.pause * 1000 - 1 &&
        idle.before === idle.after &&
        idle.before === last.utc &&
        idle.draws === 0 &&
        idle.calls === 0,
      title + ' pause did not settle',
    )
  }
  if (id === 'CL06') assert(run.flights > 0, 'No meteor in the nighttime workload')
  const offsets = gpuOffsets(run, timer)
  assert.equal(run.times.length, offsets.length)
  const gpu = run.times.map(({ trace, interval }, i) => {
    const start = initial.utc + offsets[i]!
    assert.deepEqual(interval, { start, end: start + 500 })
    assert(!trace.rebuilds)
    return verifyWindow(interval, trace.draws, true).gpu!
  })
  return {
    id,
    profile,
    seconds,
    rate,
    pause: run.pause,
    ...(id === 'CL06' && {
      matchedNight: cadence(wall, initial.wall, initial.wall + Math.min(seconds, 600) * 1000),
    }),
    total,
    split,
    driftMs,
    turns,
    longTasks: run.longTasks.length,
    peakBytes: Math.max(...samples.map((s) => s.bytes)),
    gpu,
    review,
  }
}

export function gpuOffsets(spec: RunSpec, timer: boolean) {
  // Revisit representative instants after the uninterrupted run. GPU timer
  // queries and seeking are deliberately absent during the pacing record.
  return timer && spec.rate === 1 ? [500, spec.seconds * 500, spec.seconds * 1000 - 600] : []
}

export function verifyPlayback(evidence: PlaybackEvidence) {
  assert.equal(evidence.edition, 'C.5.5')
  assert.equal(typeof evidence.quick, 'boolean')
  assert.deepEqual([evidence.device.width, evidence.device.height], [2560, 1600])
  const plan = observationPlan(evidence.quick)
  assert.equal(evidence.runs.length, plan.length)
  return evidence.runs.map((run, i) => {
    for (const k of Object.keys(plan[i]!) as (keyof RunSpec)[]) assert.equal(run[k], plan[i]![k])
    const other = evidence.runs[i ^ 1]!
    assert.equal(run.startUtc, other.startUtc)
    assert.deepEqual(run.view, other.view)
    for (const k of [
      'field',
      'air',
      'tuning',
      'structure',
      'left',
      'isolation',
      'precision',
    ] as const)
      assert.deepEqual(run.settings[k], other.settings[k])
    return analyzeRun(run, evidence.device.gpuTimer)
  })
}
