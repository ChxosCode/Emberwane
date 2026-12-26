import assert from 'node:assert/strict'
import type { measureTrial, Shot } from './playbackTrial.ts'
import {
  benchmarkSettings as profileSettings,
  type BenchmarkProfile as Profile,
  type ProfileVariant,
} from './profiles.ts'
import type { Precision } from './reconstruction.ts'
import { compareRounds, verifyWindow } from './reconstructionTiming.ts'
import { summary } from './passTimer.ts'

export const primaryScenes = ['CL24', 'CL04', 'CL06', 'CL22', 'CL31']
export const mainProfiles = [
  'detail',
  'linear',
  'smooth',
  'balanced',
] as const satisfies readonly Profile[]
export type Candidate = Profile | 'legacy' | 'priorSmooth' | 'priorLinear' | 'prefilter'
type Trial = Candidate | 'clear'
export const candidates: Candidate[] = [
  ...mainProfiles,
  'legacy',
  'priorSmooth',
  'priorLinear',
  'prefilter',
]

// Across four rounds each candidate occupies each order position once and
// follows every other candidate once. Clear alternates between first and last.
export function trialOrder(profiles: readonly Candidate[], n: number): Trial[] {
  const order: Trial[] = profiles.slice()
  if (profiles.length === 4) {
    for (const [i, start] of [0, 1, 3, 2].entries()) order[i] = profiles[(start + n) % 4]!
  } else if (n % 4 === 1 || n % 4 === 2) order.reverse()
  if (n % 2) order.push('clear')
  else order.unshift('clear')
  return order
}

function treatment(trial: Trial): [Profile, ProfileVariant] {
  switch (trial) {
    case 'clear':
      return ['detail', 'integrated']
    case 'legacy':
      return ['detail', 'baseline']
    case 'priorSmooth':
      return ['smooth', 'baseline']
    case 'priorLinear':
      return ['linear', 'baseline']
    case 'prefilter':
      return ['smooth', 'prefilter']
    default:
      return [trial, 'integrated']
  }
}
export function requestTrial(trial: Trial, precision: Precision) {
  const [profile, profileVariant] = treatment(trial)
  return {
    method: trial === 'clear' ? 'off' : 'B',
    precision,
    filterLeft: 'linear',
    filterRight: 'linear',
    maxSamples: 64,
    spacingM: 350,
    samplingDiagnostic: 'final',
    optView: 'final',
    profileView: 'final',
    profileVariant,
    profileLeft: profile,
    profileRight: profile,
  } as const
}

export function panShot(shot: Shot): Shot {
  return {
    ...shot,
    interval: { ...shot.interval, pan: { center: shot.view.azimuth, span: 0.08 * shot.view.fov } },
  }
}

export type Run = Awaited<ReturnType<typeof measureTrial>> & { trial: Trial }
export function aggregate(rounds: Run[][], reference: Candidate) {
  return compareRounds<Candidate>(rounds, reference)
}
export type ProfileTimingResult = Shot & {
  motionRepeats?: number
  motion: boolean
  profiles: Candidate[]
  precision: Precision
  dpr: number
  timer: boolean
  paceAll: boolean
  rounds: Run[][]
  comparisons: ReturnType<typeof aggregate>
}

export function verifyProfiles(scene: ProfileTimingResult) {
  const { interval, profiles, rounds, precision, dpr, motion, timer } = scene
  assert(
    profiles.length &&
      profiles.length === new Set(profiles).size &&
      profiles.every((p) => candidates.includes(p)),
    'Invalid benchmark profiles',
  )
  assert(rounds.length && [1, 2].includes(dpr))
  if (motion) assert.deepEqual(interval.pan, panShot(scene).interval.pan)
  else assert.equal(interval.pan, undefined)
  if (scene.id === 'CL06' || scene.id === 'CL22') {
    assert(interval.peaks && interval.target, 'Missing meteor peaks')
    const { clear, cloudy } = interval.peaks
    assert.equal(cloudy - clear, scene.id === 'CL06' ? -3.25 : -78.15625)
    assert.equal(interval.start, clear - 1000)
    assert.equal(interval.end, clear + 1000)
  } else {
    assert.equal(interval.start, scene.at - 250)
    assert.equal(interval.end, scene.at + 250)
  }
  let windows = 0
  for (const [n, round] of rounds.entries()) {
    assert.deepEqual(
      round.map((r) => r.trial),
      trialOrder(profiles, n),
      'Trial order mismatch',
    )
    for (const row of round) {
      const { trial, actual, solo } = row
      const name = scene.id + ' ' + trial
      for (const k of ['view', 'id', 'landscape', 'sunlight', 'moonlight'] as const)
        assert.deepEqual(row[k], scene[k], name + ' ' + k)
      for (const k of ['air', 'tuning', 'field', 'structure'] as const)
        assert.deepEqual(actual[k], scene[k], name + ' ' + k)
      const request = requestTrial(trial, precision)
      assert.deepEqual(row.requested, request)
      for (const k of Object.keys(request) as (keyof typeof request)[])
        assert.deepEqual(actual[k], request[k], name + ' ' + k)
      assert.equal(actual.left, scene.generator)
      assert.equal(scene.generator, scene.id === 'CL03' ? 'sculpted' : 'specialized')
      assert.equal(actual.quality, 'standard')
      assert.equal(actual.split, false)
      assert.equal(actual.isolation, 'both')
      assert.equal(actual.diagnostic, 'final')
      const paused = n === 0 && !motion && trial !== 'clear'
      assert.equal(!!row.split, paused)
      assert.equal(!!row.warm, paused && timer)
      if (row.warm) {
        for (const pass of ['sky', 'volume', 'composite', 'combined'] as const) {
          const measurement: ReturnType<typeof summary> = row.warm[pass]
          assert.equal(measurement.raw.length, 3)
          assert.deepEqual(measurement, summary(measurement.raw))
        }
      }
      assert.equal(solo.atlasBytes + solo.historyBytes + solo.mapBytes, 0)
      assert(!solo.historyUsed.some(Boolean))
      if (trial === 'clear') {
        assert.equal(solo.bytes, 0)
        assert.equal(solo.targets, 0)
      } else {
        const width = profileSettings[request.profileLeft].width
        assert.equal(solo.targets, 1)
        assert.deepEqual(solo.widths, [width])
        assert.deepEqual(solo.dimensions, [[width, (width * 5) / 8]])
        if (row.split) {
          assert.equal(row.split.targets, 2)
          assert.equal(row.split.diffuseFormat, solo.diffuseFormat)
          assert.deepEqual(row.split.widths, [width, width])
        }
        assert.equal(solo.floating, precision === 'auto' && solo.floatSupported)
        assert.equal(solo.diffuseFormat, solo.floating ? 'RGBA16F' : 'RGBA8')
        assert.equal(solo.diffuseBytes, ((width * width * 5) / 8) * (solo.floating ? 8 : 4))
        assert.equal(solo.skyBytes, 1280 * 800 * 4 * dpr * dpr)
        assert.equal(solo.noiseBytes, 4096)
        assert.equal(solo.prefilterBytes, trial === 'prefilter' ? solo.diffuseBytes : 0)
        assert.equal(
          solo.bytes,
          solo.diffuseBytes +
            solo.noiseBytes +
            solo.skyBytes +
            solo.densityBytes +
            solo.boundsBytes +
            solo.prefilterBytes,
        )
      }
      assert.equal(!!row.timed, timer)
      assert.equal(!!row.pacing, !timer || !n || scene.paceAll)
      for (const key of ['timed', 'pacing'] as const) {
        const part = row[key]
        if (!part) continue
        const expected = verifyWindow(interval, part.draws, key === 'timed')
        assert.deepEqual({ ...part, ...expected }, part, name + ' ' + key)
        windows++
      }
    }
  }
  assert.deepEqual(aggregate(rounds, profiles[0]!), scene.comparisons)
  return windows
}

// A partial results.json is useful for live inspection. Reject incomplete
// and duplicated scenes when verifying the final offline evidence.
export interface ProfileSweep {
  edition: string
  quality: string
  device: { dpr: number; width: number; height: number; gpuTimer: boolean }
  profiles: Candidate[]
  profileSettings: typeof profileSettings
  precision: Precision
  ids: string[]
  pans: string[]
  repeats: number
  paceAll: boolean
  windows: number
  results: ProfileTimingResult[]
}

export function verifyProfileSweep(data: ProfileSweep) {
  const { device, ids, pans, results, repeats } = data
  assert(['C.5.4.5', 'C.5.5'].includes(data.edition))
  assert.equal(data.quality, 'standard')
  assert.equal(device.width, 1280 * device.dpr)
  assert.equal(device.height, 800 * device.dpr)
  assert(Number.isInteger(repeats) && repeats >= 1 && repeats <= 8)
  assert(ids.length && ids.length === new Set(ids).size)
  assert(pans.length === new Set(pans).size && pans.every((id) => ids.includes(id)))
  assert.deepEqual(data.profileSettings, profileSettings)
  assert.deepEqual(
    results.map((s) => s.id),
    [...ids, ...pans],
  )
  let total = 0
  for (const [i, scene] of results.entries()) {
    assert.equal(scene.motion, i >= ids.length)
    assert.equal(scene.motionRepeats, data.edition === 'C.5.5' ? repeats : undefined)
    assert.equal(scene.rounds.length, scene.motion ? (scene.motionRepeats ?? 1) : repeats)
    assert.equal(scene.timer, device.gpuTimer)
    assert.equal(scene.dpr, device.dpr)
    assert.deepEqual(scene.profiles, data.profiles)
    assert.equal(scene.paceAll, data.paceAll)
    assert.equal(scene.precision, data.precision)
    total += verifyProfiles(scene)
  }
  assert.equal(total, data.windows)
  return total
}
