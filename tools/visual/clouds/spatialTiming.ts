import assert from 'node:assert/strict'
import type { SpatialChoice } from '../../../src/renderer/clouds/spatial.ts'
import { candidate, control } from './spatial.ts'
import { compareRounds, verifyWindow } from './reconstructionTiming.ts'
import type { Shot, measureTrial } from './playbackTrial.ts'

// Captures and timing must use the same combinations. Keep a resolution-only
// series, then change footprint, placement and filtering in that order.
export const profiles = {
  control,
  candidate,
  midpoint: { ...control, pattern: 'midpoint', jitter: 0 },
  jitter25: { ...control, jitter: 25 },
  jitter50: { ...control, jitter: 50 },
  jitter75: { ...control, jitter: 75 },
  blue: { ...control, pattern: 'blue' },
  direction: { ...control, pattern: 'direction' },
  blue75: { ...control, pattern: 'blue', jitter: 75 },
  adaptive: { ...control, filter: 'adaptive' },
  edge: { ...control, filter: 'edge' },
  refine: { ...control, filter: 'refine' },
  width448: { ...control, width: 448 },
  width384: { ...control, width: 384 },
  width320: { ...control, width: 320 },
  angular384: { ...control, width: 384, footprint: 'angular' },
  linear384: { ...candidate, filter: 'linear' },
  luminous: { ...control, glow: 'luminous' },
  radiant: { ...control, glow: 'radiant' },
} satisfies Record<string, SpatialChoice>

export type Profile = keyof typeof profiles
export type Trial = Profile | 'clear'
export const aggregate = compareRounds<Profile>
export type Run = Awaited<ReturnType<typeof measureTrial>> & { trial: Trial }
export type SpatialTimingResult = Shot & {
  rounds: Run[][]
  comparisons: ReturnType<typeof aggregate>
}

export const scenes = ['CL03', 'CL04', 'CL06', 'CL22', 'CL23', 'CL24', 'CL31', 'CL33']
export const repeated = new Set(['CL24', 'CL31', 'CL33'])

// A/B, B/A, B/A, A/B counters linear drift. Keep the main comparison
// adjacent, alternate the placement of Clear, and run exploratory variants
// after the main trials. Explicit profile requests alternate as a group.
export function trialOrder(id: string, round: number, selected?: Profile[]) {
  const extras: Profile[] = []
  if (selected) extras.push(...selected.filter((x) => x !== 'control'))
  else {
    extras.push('candidate')
    if (round === 0) {
      if (['CL03', 'CL24', 'CL31', 'CL33'].includes(id))
        extras.push('width448', 'width384', 'width320', 'angular384', 'linear384')
      if (['CL24', 'CL31'].includes(id))
        extras.push('jitter50', 'blue', 'direction', 'adaptive', 'edge', 'refine')
      if (id === 'CL23') extras.push('luminous', 'radiant')
    }
  }
  const order: Trial[] = ['control', ...extras.splice(0, selected ? extras.length : 1)]
  if (round % 4 === 1 || round % 4 === 2) order.reverse()
  if (round % 2 === 0) order.unshift('clear')
  else order.push('clear')
  return order.concat(extras)
}

export function verifySpatial(scene: SpatialTimingResult) {
  const { interval, rounds } = scene
  assert(rounds.length > 0, 'Missing timing rounds')
  if (scene.id === 'CL06' || scene.id === 'CL22') {
    assert(interval.peaks && interval.target, 'Missing meteor peaks')
    assert.equal(
      interval.peaks.cloudy - interval.peaks.clear,
      scene.id === 'CL06' ? -3.25 : -78.15625,
    )
  }
  let windows = 0
  for (const [n, round] of rounds.entries()) {
    const ids = new Set(round.map((r) => r.trial))
    assert(
      ids.has('clear') && ids.has('control') && ids.size === round.length,
      'Missing or duplicate paired trial',
    )
    for (const row of round) {
      const { trial, actual, solo, split } = row
      const choice = profiles[trial === 'clear' ? 'control' : trial]
      assert(choice && (row.pacing || row.timed), 'Missing treatment or playback')
      for (const k of ['view', 'id', 'landscape', 'sunlight', 'moonlight'] as const)
        assert.deepEqual(row[k], scene[k], k)
      for (const k of ['air', 'tuning', 'field', 'structure'] as const)
        assert.deepEqual(actual[k], scene[k], k)
      assert.equal(actual.left, scene.generator)
      assert.equal(actual.quality, 'standard')
      assert.equal(actual.split, false)
      assert.equal(actual.method, trial === 'clear' ? 'off' : 'B')
      assert.equal(actual.spatialMode, 'combined')
      assert.equal(actual.spatialView, 'final')
      assert.deepEqual(actual.spatialLeft, choice)
      assert.deepEqual(actual.spatialRight, choice)
      assert.equal(actual.maxSamples, 64)
      assert.equal(actual.spacingM, 350)
      assert.equal(solo.atlasBytes, 0)
      if (trial === 'clear') {
        assert.equal(solo.bytes, 0)
        assert.equal(solo.targets, 0)
      } else {
        assert.deepEqual(solo.widths, [choice.width])
        assert.equal(solo.noiseBytes, choice.pattern === 'blue' ? 4096 : 0)
        const bytes = ((choice.width * choice.width * 5) / 8) * (solo.floating ? 8 : 4)
        assert.equal(solo.diffuseBytes, bytes)
        assert.equal(
          solo.bytes,
          bytes + solo.skyBytes + solo.densityBytes + solo.noiseBytes + solo.boundsBytes,
        )
        if (n === 0) {
          assert(split)
          assert.deepEqual(split.widths, [choice.width, choice.width])
          assert.equal(split.bytes, solo.bytes + bytes)
        }
      }
      for (const key of ['timed', 'pacing'] as const) {
        const part = row[key]
        if (!part) continue
        const expected = verifyWindow(interval, part.draws, key === 'timed')
        assert.deepEqual({ ...part, ...expected }, part, scene.id + ' ' + trial + ' ' + key)
        windows++
      }
    }
  }
  assert.deepEqual(aggregate(rounds), scene.comparisons)
  return windows
}
