import assert from 'node:assert/strict'
import { percentile } from '../../release/performance/metrics.ts'
import type { Device, Sample } from '../../release/performance/probe.ts'
import type {
  acceleration,
  cameraTrial,
  firstUse,
  journey,
  lifecycle,
  recovery,
} from './interactionJourney.ts'
import { verifyWindow } from './reconstructionTiming.ts'

type Journey = Awaited<ReturnType<typeof journey>>
export interface InteractionEvidence {
  edition: 'C.5.5'
  engine: 'chromium' | 'webkit' | 'firefox'
  version: string
  device: Device
  cycles: number
  journeys: Journey[]
  linearFirst?: boolean
  firstUse: Awaited<ReturnType<typeof firstUse>>
  camera: Awaited<ReturnType<typeof cameraTrial>>[]
  acceleration: Awaited<ReturnType<typeof acceleration>>[]
  lifecycle: Awaited<ReturnType<typeof lifecycle>>
  recovery: Awaited<ReturnType<typeof recovery>>
  warnings: string[]
}

function checkSample(raw: Sample) {
  assert(
    !raw.hidden && !raw.contextLost && raw.end > raw.start,
    'Hidden, interrupted or incomplete measurement',
  )
  assert(
    raw.catalog.every(
      (at, i) => at >= raw.start && at <= raw.end && (!i || at >= raw.catalog[i - 1]!),
    ),
  )
}

export function verifyLifecycle({
  idle,
  holds,
  pixels,
  restored,
}: InteractionEvidence['lifecycle']) {
  checkSample(idle)
  assert(idle.end - idle.start >= 480 && idle.calls === 0, 'Settled pause drew a frame')
  assert.deepEqual(
    holds.map((h) => h.playing),
    [false, true],
  )
  for (const h of holds) {
    checkSample(h.raw)
    assert(
      h.raw.end - h.raw.start >= 380 && h.raw.calls === 0,
      'Synthetic pagehide did not suspend rendering',
    )
    assert.equal(h.at, h.during, 'Clock advanced during pagehide')
    assert.equal(h.playing, h.resumed)
    if (h.playing)
      assert(
        h.after > h.at && h.after - h.at < h.raw.end - h.raw.start,
        'Resumed clock stalled or caught up',
      )
    else assert.equal(h.after, h.at)
  }
  assert.equal(pixels, restored)
}

export function verifyJourney(j: Journey, linearFirst = false) {
  const { cycle, split, portrait, rotated, clear, valley, prairie, replays } = j
  const edited = split.state
  assert.equal(edited.id, 'CL03')
  assert.equal(edited.landscape, 'mountain-valley')
  assert.equal(edited.weather.seed, 98531)
  assert.equal(edited.weather.regions.length, 8)
  assert(edited.split && edited.profile === 'balanced')
  assert.deepEqual(split.cloud.widths, [448, 384])
  for (const target of [portrait, rotated, clear, valley]) {
    assert.deepEqual(target.state.weather, edited.weather)
    assert.deepEqual(target.state.view, edited.view)
    assert.equal(target.state.utc, edited.utc)
    assert.equal(target.state.profile, 'linear')
  }
  for (const target of [portrait, rotated]) {
    assert.equal(target.cloud.diffuseFormat, 'RGBA8')
    assert.deepEqual(target.cloud.widths, [384, 448])
  }
  assert.deepEqual(
    portrait.cloud.dimensions.map(([x, y]) => [y, x]),
    rotated.cloud.dimensions,
  )
  assert(portrait.cloud.dimensions[0]![1] > portrait.cloud.dimensions[0]![0])
  assert.equal(clear.cloud.bytes, 0)
  assert.equal(clear.cloud.targets, 0)
  assert.deepEqual(valley.cloud.widths, [384])
  assert.deepEqual(prairie.cloud.widths, [448])
  assert.equal(prairie.state.id, 'CL02')
  assert.equal(prairie.state.landscape, 'open-prairie')
  for (const target of [portrait, rotated, split, clear, valley, prairie]) {
    const r = target.cloud
    assert.equal(
      r.bytes,
      r.skyBytes + r.densityBytes + r.noiseBytes + r.boundsBytes + r.diffuseBytes,
    )
    assert.equal(r.targets, r.widths.length)
    assert.equal(r.historyBytes + r.mapBytes + r.prefilterBytes, 0)
    assert(Object.values(target.retained).every((n) => Number.isInteger(n) && n >= 0))
  }
  assert.deepEqual(
    replays.map((r) => [r.id, r.profile]),
    [
      ['CL06', (cycle + Number(linearFirst)) % 2 ? 'balanced' : 'linear'],
      ['CL22', (cycle + Number(linearFirst)) % 2 ? 'linear' : 'balanced'],
    ],
  )
  return replays.map((record) => {
    const { interval, pixels, rewind, draws, id } = record
    assert.equal(pixels, rewind)
    assert.equal(interval.target, 'GEM.1.v1.837294.stream.2v8wx0.1.10.0')
    const { clear, cloudy } = interval.peaks!
    assert.equal(cloudy - clear, id === 'CL06' ? -3.25 : -78.15625)
    assert.equal(interval.start, clear - 500)
    assert.equal(interval.end, clear + 500)
    const live = verifyWindow(interval, draws, false)
    assert.equal(live.peaks.length, 3)
    return live
  })
}

export function verifyInteraction(data: InteractionEvidence) {
  const { cycles, journeys, firstUse, camera, lifecycle, recovery, acceleration } = data
  assert.equal(data.edition, 'C.5.5')
  assert(Number.isInteger(cycles) && cycles >= 1 && cycles <= 20)
  assert.equal(journeys.length, cycles)
  const review: string[] = []
  const live = journeys.flatMap((j, i) => {
    assert.equal(j.cycle, i + 1)
    return verifyJourney(j, data.linearFirst)
  })
  const maxPeakOffsetMs = Math.max(
    ...live.flatMap((item) => item.peaks.map((peak) => Math.abs(peak.offsetMs))),
  )
  const gaps = live.reduce((sum, w) => sum + w.cadence!.over33, 0)
  if (gaps > 1 || live.some((w) => w.cadence!.perSecond < 58 || w.cadence!.p95! > 20))
    review.push('Replay cadence')
  // Compare warmed returns only, after all modes and programs have run.
  // A one-cycle diagnostic cannot demonstrate repeatability.
  const baseline = journeys[0]!.prairie
  const stableResources =
    cycles < 2
      ? null
      : journeys.every((j) => {
          assert.deepEqual(j.prairie.state, baseline.state)
          assert.deepEqual(j.prairie.cloud, baseline.cloud)
          return (Object.keys(baseline.retained) as (keyof typeof baseline.retained)[]).every(
            (k) => baseline.retained[k] === j.prairie.retained[k],
          )
        })
  if (stableResources !== true)
    review.push(
      stableResources === null ? 'Single resource checkpoint' : 'Tracked allocations changed',
    )
  assert.deepEqual(
    firstUse.map((r) => [r.profile, r.trial]),
    (data.linearFirst ? ['linear', 'balanced'] : ['balanced', 'linear']).flatMap((k) => [
      [k, 'first'],
      [k, 'repeat'],
    ]),
  )
  for (const r of firstUse) {
    checkSample(r.raw)
    assert(r.raw.catalog.length > 0 && r.end > r.start)
  }
  const latency = firstUse.map((r) => r.end - r.start)
  if (latency.some((ms) => ms > 100)) review.push('Placement exceeded 100 ms to settle')
  assert.deepEqual(
    camera.map((r) => r.profile),
    ['balanced', 'linear'],
  )
  const response = camera
    .flatMap((r) => [r.drag, r.zoom])
    .map((raw) => {
      checkSample(raw)
      assert(raw.inputMs.length && raw.inputMs.every((ms) => Number.isFinite(ms) && ms >= 0))
      return percentile(raw.inputMs, 0.95)!
    })
  const cameraP95Ms = Math.max(...response)
  if (cameraP95Ms > 50) review.push('Camera p95 exceeded 50 ms')
  assert.deepEqual(
    acceleration.map((s) => [s.profile, s.rate]),
    [
      ['balanced', 10],
      ['balanced', 600],
      ['linear', 10],
      ['linear', 600],
    ],
  )
  for (const trial of acceleration) {
    checkSample(trial.raw)
    assert(
      trial.raw.catalog.length > 0 &&
        trial.end > trial.start &&
        trial.raw.end - trial.raw.start >= 1200,
    )
    assert(
      Math.abs((trial.end - trial.start) / trial.rate - (trial.raw.end - trial.raw.start)) < 300,
      'Accelerated clock drift',
    )
    assert.equal(trial.before, trial.after)
  }
  verifyLifecycle(lifecycle)
  if (lifecycle.fullscreen !== 'passed') review.push('Fullscreen ' + lifecycle.fullscreen)
  let recoveryMs: number | null = null
  if (recovery) {
    assert.deepEqual(recovery.restored, recovery.original)
    assert.equal(recovery.pixels, recovery.after)
    const first = recovery.draws.find((t) => t >= recovery.requested)
    assert(first !== undefined)
    recoveryMs = first - recovery.requested
  } else review.push('WEBGL_lose_context unavailable')
  return {
    replaysPerProfile: cycles,
    maxPeakOffsetMs,
    gaps,
    cameraP95Ms,
    firstPlacementMs: latency[0]!,
    repeatPlacementMs: latency[1]!,
    stableResources,
    recoveryMs,
    review,
  }
}
