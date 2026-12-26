import { expect, it } from 'vitest'
import {
  analyzeRun,
  observationPlan,
  verifyPlayback,
  type Run,
  type PlaybackEvidence,
} from './playbackEvidence'
import { matrix } from './qualificationPlan'

const spec = observationPlan(true)[0]!
function fixture(): Run {
  const start = 1700000000000
  return {
    ...spec,
    startUtc: start - spec.offset,
    width: 448,
    height: 280,
    settings: {
      profileLeft: 'balanced',
      profileVariant: 'integrated',
      method: 'B',
      split: false,
      field: {},
      quality: 'standard',
      profileView: 'final',
    } as Run['settings'],
    view: { azimuth: 100, altitude: 13, fov: 60 },
    samples: [0, 20000, 40000, 60000].map((wall) => ({
      wall,
      utc: start + wall,
      bytes: 20100437,
      textures: 20,
      textureBytes: 50000000,
      bitmaps: 1234,
    })),
    draws: Array.from({ length: 3600 }, (_, i) => [
      ((i + 1) * 1000) / 60,
      start + ((i + 1) * 1000) / 60,
    ]),
    longTasks: [],
    flights: 2,
    times: [],
    idle: { elapsed: 10000, before: start + 60000, after: start + 60000, draws: 0, calls: 0 },
  }
}
it('defines distinct quick and long workloads with matched skies and real-time clock', () => {
  const fast = observationPlan(true),
    full = observationPlan(false)
  expect(fast).toHaveLength(8)
  expect(fast.map((s) => s.seconds)).toEqual([60, 60, 15, 15, 15, 15, 15, 15])
  expect(full.map((s) => s.seconds)).toEqual([1800, 600, 300, 300, 300, 300, 60, 60])
  for (const spec of full) expect(spec.rate).toBe(spec.id === 'CL28' ? 60 : 1)
  expect(matrix(true).cycles).toBe(2)
  expect(matrix(false).cycles).toBe(20)
})
it('catches dropped draws at a checkpoint, resource changes and missing pause evidence', () => {
  const a = fixture()
  expect(analyzeRun(a, false).review).toEqual([])
  a.draws.splice(1200, 5)
  a.draws.splice(2395, 5)
  a.samples[3]!.bytes++
  const m = analyzeRun(a, false)
  expect(m.total.over33).toBe(2)
  expect(m.review).toContain('frame pacing')
  expect(m.review).toContain('retained resources')
  a.idle!.calls++
  expect(() => analyzeRun(a, false)).toThrow(/pause/)
})
it('refuses to certify a partial matrix or an interrupted sample', () => {
  const run = fixture()
  expect(() =>
    verifyPlayback({
      edition: 'C.5.5',
      device: { width: 2560, height: 1600 },
      runs: [run],
      quick: true,
    } as PlaybackEvidence),
  ).toThrow()
  expect(() => analyzeRun(run, true)).toThrow()
  run.draws[210] = run.draws[209]!
  expect(() => analyzeRun(run, false)).toThrow(/sequence/)
})

it('only explains stable, non-cloud growth when a clear-sky replay reproduces it', async () => {
  const { matchesMeteorAllocation } = await import('./qualificationPlan')
  const r = fixture()
  const control = [2000, 7991, 2000, 7991].map((ms, i) => ({
    ms,
    bytes: i ? 1500 : 1000,
    textures: i ? 7 : 6,
    cloudBytes: 0,
  }))
  for (const c of r.samples.slice(1)) {
    c.textureBytes += 500
    c.textures++
  }
  expect(matchesMeteorAllocation(r.samples, control)).toBe(true)
  control[2]!.bytes += 5
  expect(matchesMeteorAllocation(r.samples, control)).toBe(false)
  control[2]!.bytes -= 5
  r.samples[3]!.bytes++
  expect(matchesMeteorAllocation(r.samples, control)).toBe(false)
})
