import { describe, expect, it } from 'vitest'
import { activeMinutes, retention, overlaps } from './m9.ts'
import { curtainDifference } from '../m9.ts'
import {
  cadence,
  checkSequence,
  elapsedUtc,
  median,
  openingWindows,
  options,
  percentile,
  summarized,
  validateReading,
  type Reading,
} from './metrics.ts'
import { continuous, feedback, missedStartup, pacing, requireExtended } from './qualification.ts'
import type { Sample } from './probe.ts'
import { report } from './report.ts'

const initial = '2026-12-14T08:01:20.000Z'
function reading(name: string, overrides: Partial<Sample> = {}): Reading {
  return {
    name,
    workers: 0,
    taskMs: 10,
    heapBytes: 3,
    backingBytes: null,
    raw: {
      start: 100,
      end: 60100,
      utc: initial,
      endUtc: '2026-12-14T08:02:20.000Z',
      calls: 5,
      firstDraw: 100,
      catalog: [1200, 1300, 7450, 7467, 7484],
      sweeps: [7500],
      inputMs: [],
      cpuMs: [1, 2],
      contextLost: false,
      hidden: false,
      textureBytes: 4,
      peakTextureBytes: 8,
      bitmapBytes: 0,
      peakBitmapBytes: 0,
      textures: 1,
      unknown: 0,
      replies: [],
      waits: [],
      longTasks: [],
      ...overrides,
    },
  }
}
describe('performance measurements', () => {
  it('defaults to paired repeats and allows an explicit long run', () => {
    expect(options([])).toEqual({ only: 'all', repeats: 3, cycles: 3, minutes: 2 })
    expect(options(['--quick', '--only=soak', '--minutes=30'])).toEqual({
      only: 'soak',
      repeats: 1,
      cycles: 1,
      minutes: 30,
    })
    for (const arg of [
      '--minutes=0',
      '--minutes=2.2',
      '--cycles=21',
      '--only=unknown',
      '--repeats=-1',
      '--typo',
    ]) {
      expect(() => options([arg])).toThrow()
    }
  })
  it('requires all selected playback and idle windows in order', () => {
    const config = options([])
    const labels = ['P15 Minute 1', 'P15 Minute 2', 'P16 Settled pause']
    expect(() => checkSequence(labels, 'soak', config)).not.toThrow()
    expect(() => checkSequence(labels.slice(1), 'soak', config)).toThrow()
    expect(() => checkSequence(labels.reverse(), 'soak', config)).toThrow()
    expect(() => checkSequence([], 'workspaces', config)).toThrow()
    expect(() => checkSequence([], 'observation', config)).toThrow()
  })
  it('requires transition input, an advancing sky and a settled pause at the low radiant', () => {
    const config = options(['--only=pacing'])
    const sequence = ['P05', 'P05', 'P05', 'P05', 'P05', 'P16', 'P16']
    expect(() => checkSequence(sequence, 'speed', config)).not.toThrow()
    expect(() => checkSequence(sequence.slice(1), 'speed', config)).toThrow()
    const select = 'P05 Chicago 02 · select 3600×'
    expect(() => validateReading(reading(select))).toThrow(/input feedback/)
    expect(() => validateReading(reading(select, { inputMs: [24] }))).not.toThrow()
    expect(() => validateReading(reading('P16 Chicago 02 · pause'))).toThrow(/input feedback/)
  })
  it('reports nearest ranks and an even median without changing original order', () => {
    const values = [9, 4, 1, 6]
    expect(percentile(values, 0.95)).toBe(9)
    expect(median(values)).toBe(5)
    expect(values).toEqual([9, 4, 1, 6])
    expect(percentile([], 0.95)).toBeNull()
    expect(() => median([])).toThrow()
  })
  it('counts missing frames even at both window edges, and does not invent an idle p95', () => {
    const measured = cadence([0, 150, 170, 180, 250], 100, 220)
    expect(measured).toMatchObject({
      draws: 3,
      perSecond: 25,
      gapMs: 50,
      gapAtMs: 0,
      over33: 2,
      p95: 20,
    })
    expect(cadence([], 25, 125)).toMatchObject({ draws: 0, perSecond: 0, p95: null, gapMs: 100 })
    expect(cadence([10], 0, 20).p95).toBeNull()
    expect(() => cadence([20, 10], 0, 30)).toThrow()
    expect(() => cadence([], 10, 10)).toThrow()
  })
  it('exposes a single rare hitch even if p99 looks ideal', () => {
    const stamps = Array.from({ length: 601 }, (_, i) => i * 16 + (i >= 400 ? 100 : 0))
    expect(cadence(stamps, 0, 9700)).toMatchObject({
      p99: 16,
      gapMs: 116,
      gapAtMs: 6384,
      over33: 1,
    })
  })
  it('uses first draw as the opening origin and requires actual meteor submissions near peak', () => {
    const { raw } = reading('P03')
    expect(openingWindows(raw)).toMatchObject({
      approach: { draws: 2 },
      peak: { draws: 3 },
      meteorDraws: 1,
    })
    expect(() => openingWindows({ ...raw, sweeps: [7250] })).toThrow()
    expect(() => openingWindows({ ...raw, end: 6500 })).toThrow()
    expect(() => openingWindows({ ...raw, catalog: [1220] })).toThrow()
  })
  it('distinguishes an absent clock from zero elapsed simulation time', () => {
    expect(elapsedUtc(reading('a').raw)).toBe(60000)
    expect(elapsedUtc(reading('a', { utc: null }).raw)).toBeNull()
    expect(() => elapsedUtc(reading('a', { utc: 'invalid' }).raw)).toThrow()
  })
  it('rejects interruption, empty active samples and stalled simulation', () => {
    expect(() => validateReading(reading('P15 Minute 1'))).not.toThrow()
    for (const invalid of [
      { contextLost: true },
      { hidden: true },
      { endUtc: initial },
      { endUtc: null },
      { catalog: [] },
      { end: 0 },
    ]) {
      expect(() => validateReading(reading('P15 Minute 1', invalid))).toThrow()
    }
    expect(() => validateReading(reading('P05 Featured Perseid', { catalog: [] }))).toThrow()
    expect(() => validateReading(reading('P06 Continuous camera drag'))).toThrow()
  })
  it('requires actual numerical replies in addition to a moving clock', () => {
    const label = 'P10 Thermal playback'
    const replies = [{ kind: 'exposure', knotBytes: 1200, ms: 80 }]
    expect(() => validateReading(reading(label))).toThrow()
    expect(() => validateReading(reading(label, { replies, endUtc: initial }))).toThrow()
    expect(() => validateReading(reading(label, { replies }))).not.toThrow()
  })
  it('checks clock and rendering independently while held', () => {
    for (const label of [
      'P16 Synthetic pagehide',
      'P16 Settled pause',
      'P16 Chicago 02 · paused',
    ]) {
      const held = { calls: 0, catalog: [], endUtc: initial }
      expect(() => validateReading(reading(label, held))).not.toThrow()
      expect(() => validateReading(reading(label, { ...held, calls: 1 }))).toThrow()
      expect(() => validateReading(reading(label, { ...held, endUtc: null }))).toThrow()
      expect(() => validateReading(reading(label, { calls: 0 }))).toThrow()
    }
  })
  it('keeps optional metrics distinct from zero and marks partial reports', () => {
    const r = reading('P13 Apply gaze', { waits: [2, 5] })
    expect(summarized(r)).toMatchObject({
      inputP95: null,
      cpuP95: 2,
      waitsMs: 7,
      backingBytes: null,
    })
    const partial = report(
      {
        config: options(['--only=sky']),
        startup: [],
        flights: [],
        switches: [],
        openings: [],
        readings: [],
        gpuMs: [],
      },
      'fail',
    )
    expect(partial).toContain('Measurement run · fail')
    expect(partial).toContain('sky')
    expect(partial).not.toContain('NaN')
  })
})

describe('desktop qualification', () => {
  it('requires the full workload and actual repeats', () => {
    const full = options(['--cycles=20', '--minutes=30'])
    expect(() => requireExtended(full)).not.toThrow()
    for (const change of [{ only: 'soak' }, { minutes: 29 }, { cycles: 19 }, { repeats: 2 }])
      expect(() => requireExtended({ ...full, ...change })).toThrow(/full benchmark/)
  })
  it('flags individual startup misses even when the median meets the target', () => {
    for (const [phase, mbps, limit] of [
      ['P01', 10, 3000],
      ['P01', 4, 5000],
      ['P02', 4, 1000],
    ] as const) {
      expect(missedStartup({ phase, mbps, usableMs: limit - 1 })).toBe(false)
      expect(missedStartup({ phase, mbps, usableMs: limit })).toBe(true)
    }
  })
  it('distinguishes a camera p95 from a late first response to a single control', () => {
    const times = [...Array.from({ length: 19 }, () => 50), 101]
    expect(feedback(times, 50, false).status).toBe('pass')
    expect(feedback(times, 100, true).status).toBe('review required')
    expect(() => feedback([], 100, true)).toThrow()
  })
  it('reports repeated stalls even when the median rate looks healthy', () => {
    const steady = cadence(
      Array.from({ length: 60 }, (_, i) => (i * 1000) / 60),
      0,
      1000,
    )
    const gap = { ...steady, over33: 1, gapMs: 43 }
    expect(pacing([steady, steady, gap]).status).toBe('pass')
    expect(pacing([steady, gap, gap]).status).toBe('review required')
    expect(pacing([{ ...steady, perSecond: 57.9 }]).status).toBe('review required')
    expect(pacing([{ ...steady, p95: 20.1 }]).status).toBe('review required')
    expect(() => pacing([cadence([], 0, 10)])).toThrow()
  })
  it('joins boundary gaps across samples and rejects unrelated minutes', () => {
    const first = reading('P15 Minute 1', { catalog: [60050, 60070] })
    const second = reading('P15 Minute 2', {
      start: 60100,
      end: 120100,
      utc: first.raw.endUtc,
      endUtc: '2026-12-14T08:03:20.000Z',
      catalog: [60130, 60150],
    })
    expect(continuous([first, second]).data).toMatchObject({ drift: 0, frames: { over33: 3 } })
    second.raw.utc = initial
    expect(() => continuous([first, second])).toThrow(/Discontinuous/)
  })
  it('reviews accumulated drift on an otherwise smooth observation', () => {
    const smooth = reading('P15 Minute 1', {
      catalog: Array.from({ length: 3600 }, (_, i) => 100 + (i * 1000) / 60),
    })
    expect(continuous([smooth]).status).toBe('pass')
    smooth.raw.endUtc = '2026-12-14T08:02:18.000Z'
    expect(continuous([smooth]).status).toBe('review required')
  })
})

describe('M9 qualification', () => {
  it('compares broad emission and rejects a missing signal or a displaced band', () => {
    const shape = Array.from({ length: 96 }, (_, i) => (i % 16 < 8 ? 25 : 0))
    expect(curtainDifference(shape, shape)).toBe(0)
    expect(
      curtainDifference(
        shape,
        shape.map((x) => x * 1.05),
      ),
    ).toBeCloseTo(0.05)
    expect(curtainDifference(shape, [...shape].reverse())).toBeGreaterThan(0.15)
    for (const invalid of [shape.slice(1), shape.map(() => 0), shape.map(() => NaN)])
      expect(() => curtainDifference(shape, invalid)).toThrow()
  })
  it('requires consecutive observation minutes and an entire settled minute', () => {
    const utc = (i: number) => new Date(Date.parse(initial) + 60000 * i).toISOString()
    const rows = Array.from({ length: 5 }, (_, i) =>
      reading('P15 AF12 minute ' + (i + 1), {
        start: i * 60000,
        end: (i + 1) * 60000,
        utc: utc(i),
        endUtc: utc(i + 1),
        catalog: Array.from({ length: 3600 }, (_, j) => 60000 * i + (j * 1000) / 60),
      }),
    )
    const idle = reading('P16 Settled AF12', { utc: utc(5), endUtc: utc(5), catalog: [], calls: 0 })
    expect(activeMinutes('AF12', [...rows, idle]).status).toBe('pass')
    expect(() => activeMinutes('AF02', [...rows, idle])).toThrow()
    expect(() => activeMinutes('AF12', [...rows])).toThrow()
    idle.raw.end -= 200
    expect(() => activeMinutes('AF12', [...rows, idle])).toThrow(/Truncated/)
    idle.raw.end += 200
    idle.raw.calls++
    expect(() => activeMinutes('AF12', [...rows, idle])).toThrow(/redraw/)
  })
  it('checks every preview dismissal and flags growth at matching returns', () => {
    const rows = Array.from({ length: 20 }, (_, i) => [
      reading('Valley ' + (i + 1)),
      { ...reading('Preview ' + (i + 1)), workers: 1 },
      reading('Dismiss ' + (i + 1)),
      reading('Prairie ' + (i + 1) + ' buffers 26'),
    ]).flat()
    expect(retention(rows).status).toBe('pass')
    expect(() => retention(rows.slice(4))).toThrow()
    rows[79]!.raw.textures++
    expect(retention(rows).status).toBe('review required')
    rows[2]!.workers++
    expect(() => retention(rows)).toThrow(/worker/)
  })
  it('separates dense stress from ordinary pacing and requires every peak and recovery', () => {
    const rows = Array.from({ length: 22 }, (_, i) =>
      reading(i < 20 ? 'D02 overlap ' + (i + 1) : i === 20 ? 'D08 overlap 1' : 'After stress', {
        start: 0,
        end: i === 21 ? 3000 : 1600,
        utc: '2026-12-14T08:01:27.000Z',
        endUtc: '2026-12-14T08:01:28.000Z',
        catalog: Array.from(
          { length: i === 21 ? 180 : i === 20 ? 32 : 96 },
          (_, j) => j * (i === 20 ? 50 : 1000 / 60),
        ),
        sweeps: [1200],
      }),
    )
    expect(overlaps(rows).twins.status).toBe('pass')
    expect(overlaps(rows).recovered.status).toBe('pass')
    expect(() => overlaps(rows.slice(0, -1))).toThrow()
    rows[21]!.raw.catalog = [200, 400]
    expect(overlaps(rows).recovered.status).toBe('review required')
    rows[8]!.raw.sweeps = []
    expect(() => overlaps(rows)).toThrow(/meteor/)
  })
})
