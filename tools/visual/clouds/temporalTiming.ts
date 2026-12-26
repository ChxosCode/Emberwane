import assert from 'node:assert/strict'
import type { TemporalProfile } from '../../../src/renderer/clouds/temporal.ts'
import type { Shot, measureTrial } from './playbackTrial.ts'
import { labels, spatialFor } from './temporal.ts'
import { compareRounds, verifyWindow, type Interval } from './reconstructionTiming.ts'

export const profiles = Object.keys(labels) as TemporalProfile[]
export type Trial = TemporalProfile | 'clear'
export const scenes = ['CL24', 'CL31', 'CL03', 'CL32', 'CL08', 'CL06', 'CL22']
export const repeated = new Set(['CL24', 'CL31'])
export const temporal = (name: Trial) => name === 'camera' || name === 'sequence' || name === 'wind'

// Alternate the direction of the paired comparisons in ABBA order.
// Keep the longer meteor windows focused on the active history path.
export function trialOrder(id: string, round: number, selected?: TemporalProfile[]) {
  const order: Trial[] = ['linear']
  if (selected) order.push(...selected.filter((name) => name !== 'linear'))
  else if (id === 'CL06' || id === 'CL22') order.push('wind')
  else {
    order.push('camera', 'wind')
    if (!round) order.push('sequence')
    if (!round && (repeated.has(id) || id === 'CL32')) order.push('detail', 'smooth')
  }
  if (round % 4 === 1 || round % 4 === 2) order.reverse()
  if (round % 2 === 0) order.unshift('clear')
  else order.push('clear')
  return order
}

type Part = NonNullable<Awaited<ReturnType<typeof measureTrial>>['timed']>
// Compare the active window only, excluding pre-roll and the final guard
// draw. This is draw-level eligibility, never a claim about accepted pixels.
export function historySummary(
  trial: Trial,
  interval: Interval,
  draws: Part['draws'],
  bytes: number,
  historyBytes: number,
) {
  let total = 0,
    eligible = 0
  const counts = new Map<string, number>()
  for (const { utc, history } of draws) {
    if (utc < interval.start || utc > interval.end) continue
    assert(
      history && typeof history.used === 'boolean' && history.reason,
      'Missing live history status',
    )
    assert.equal(history.bytes, bytes, 'Cloud memory changed during playback')
    assert.equal(history.historyBytes, historyBytes, 'History allocation changed during playback')
    if (history.used) {
      assert(temporal(trial) && historyBytes > 0, 'Independent view reused history')
      eligible++
    }
    counts.set(history.reason, (counts.get(history.reason) ?? 0) + 1)
    total++
  }
  assert(total, 'Missing live draws')
  return { total, eligible, reasons: Object.fromEntries(counts) }
}

type Result = Awaited<ReturnType<typeof measureTrial>>
export type Run = Result & {
  trial: Trial
  eligibility: {
    pacing: ReturnType<typeof historySummary>
    timed: ReturnType<typeof historySummary> | null
  }
}
export const aggregate = (rounds: Run[][]) => compareRounds<TemporalProfile>(rounds, 'linear')
export type TemporalTimingResult = Shot & {
  rounds: Run[][]
  comparisons: ReturnType<typeof aggregate>
}

export function withEligibility(trial: Trial, measured: Result, interval: Interval): Run {
  const { solo, pacing, timed } = measured
  assert(pacing)
  const summarize = (sample: Part) =>
    historySummary(trial, interval, sample.draws, solo.bytes, solo.historyBytes)
  return {
    ...measured,
    trial,
    eligibility: { pacing: summarize(pacing), timed: timed ? summarize(timed) : null },
  }
}

export function verifyTemporal(scene: TemporalTimingResult) {
  const { interval, rounds } = scene
  assert(rounds.length, 'Missing playback')
  if (scene.id === 'CL06' || scene.id === 'CL22') {
    assert(interval.peaks && interval.target, 'Missing meteor peaks')
    assert.equal(
      interval.peaks.cloudy - interval.peaks.clear,
      scene.id === 'CL06' ? -3.25 : -78.15625,
    )
  }
  let windows = 0
  for (const round of rounds) {
    const unique = new Set(round.map((r) => r.trial))
    assert(
      unique.has('clear') && unique.has('linear') && unique.size === round.length,
      'Missing or duplicate baseline',
    )
    for (const row of round) {
      const { trial, actual, solo } = row
      for (const k of ['view', 'id', 'landscape', 'sunlight', 'moonlight'] as const)
        assert.deepEqual(row[k], scene[k], k)
      for (const k of ['air', 'tuning', 'field', 'structure'] as const)
        assert.deepEqual(actual[k], scene[k], k)
      assert.equal(actual.left, scene.generator)
      assert.equal(actual.quality, 'standard')
      assert.equal(actual.split, false)
      assert.equal(actual.temporalView, 'final')
      assert.equal(actual.historyStrength, 65)
      assert.equal(actual.maxSamples, 64)
      assert.equal(actual.spacingM, 350)
      assert.equal(actual.method, trial === 'clear' ? 'off' : 'B')
      assert.equal(solo.atlasBytes, 0)
      assert(!solo.historyUsed.some(Boolean), 'Paused trial retained history eligibility')
      if (trial === 'clear') {
        assert.equal(solo.bytes, 0)
        assert.equal(solo.targets, 0)
        assert.equal(solo.historyBytes, 0)
      } else {
        assert(profiles.includes(trial))
        assert.equal(actual.temporalLeft, trial)
        assert.equal(actual.temporalRight, trial)
        const { width } = spatialFor(trial)
        assert.deepEqual(solo.widths, [width])
        assert.equal(solo.targets, 1)
        const one = ((width * width * 5) / 8) * (solo.floating ? 8 : 4)
        assert.equal(solo.diffuseBytes, one)
        assert.equal(solo.historyBytes, temporal(trial) ? one : 0)
        assert.equal(
          solo.bytes,
          one +
            solo.historyBytes +
            solo.noiseBytes +
            solo.skyBytes +
            solo.densityBytes +
            solo.boundsBytes,
        )
      }
      for (const key of ['timed', 'pacing'] as const) {
        const part = row[key]
        if (!part) continue
        const expected = verifyWindow(interval, part.draws, key === 'timed')
        assert.deepEqual({ ...part, ...expected }, part, scene.id + ' ' + trial + ' ' + key)
        windows++
      }
      assert.deepEqual(row.eligibility, withEligibility(trial, row, interval).eligibility)
    }
  }
  assert.deepEqual(aggregate(rounds), scene.comparisons)
  return windows
}
