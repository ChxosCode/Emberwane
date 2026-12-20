import assert from 'node:assert/strict'
import type { Outcome } from '../record.ts'
import {
  cadence,
  checkSequence,
  median,
  openingWindows,
  percentile,
  summarized,
  validateReading,
  type Reading,
} from './metrics.ts'
import type { Measurements } from './report.ts'

export function requireExtended({ only, minutes, repeats, cycles }: Measurements['config']) {
  assert(
    only === 'all' &&
      Number.isInteger(repeats) &&
      repeats >= 3 &&
      cycles === 20 &&
      Number.isInteger(minutes) &&
      minutes >= 30,
    'Run the full benchmark with at least three repeats, 20 cycles and 30 minutes',
  )
}

// Recheck the samples, including repetitions. A successful smoke run, or a
// missing group replaced by a duplicate, must not qualify the candidate.
function validateCoverage(data: Measurements) {
  requireExtended(data.config)
  const { config, startup, openings, flights, switches, readings } = data
  const { repeats, cycles, minutes } = config
  assert(
    data.lateSurvey &&
      startup.length === repeats * 8 &&
      openings.length === repeats * 3 &&
      flights.length === repeats * 4 &&
      switches.length === cycles * 4,
    'Missing benchmark samples',
  )
  for (let i = 1; i <= repeats; i++) {
    for (const phase of ['P01', 'P02'])
      for (const mbps of [4, 10])
        for (const profile of ['desktop', 'compact']) {
          const row = startup.find(
            (s) => s.phase === phase && s.mbps === mbps && s.profile === profile && s.repeat === i,
          )
          assert(
            row &&
              !row.fixed &&
              !row.interrupted &&
              row.usableMs > 0 &&
              row.initialAzimuth !== row.drawnAzimuth,
            'Missing changed camera draw',
          )
          assert(
            phase === 'P01' ? row.cachedResources === 0 : row.cachedResources > 0,
            'Unexpected startup cache',
          )
        }
    for (const route of ['guided', 'live'])
      for (const visit of ['first', 'repeat'])
        assert(
          flights.some(
            (s) => s.route === route && s.visit === visit && s.repeat === i && s.feedbackMs >= 0,
          ),
          'Missing Flight feedback',
        )
  }
  for (const [dpr, constrained] of [
    [1, false],
    [2, false],
    [2, true],
  ] as const)
    assert.equal(
      openings.filter((o) => o.device.dpr === dpr && o.constrained === constrained).length,
      repeats,
      'Incomplete openings',
    )
  for (const o of openings) {
    validateReading(o.reading)
    assert.deepEqual(o.windows, openingWindows(o.reading.raw))
  }
  for (const tier of ['high', 'compact'])
    for (const scene of ['mountain-valley', 'open-prairie'])
      assert.deepEqual(
        switches.filter((s) => s.tier === tier && s.scene === scene).map((s) => s.cycle),
        Array.from({ length: cycles }, (_, i) => i + 1),
        'Incomplete landscape round trips',
      )

  const rows = readings.map(({ reading }) => reading)
  rows.forEach(validateReading)
  const labels = rows.map((r) => r.name)
  checkSequence(labels.splice(0, 10), 'observation', config)
  for (let i = 0; i < repeats; i++) checkSequence(labels.splice(0, 7), 'speed', config)
  checkSequence(labels.splice(0, 12 * cycles + 2), 'workspaces', config)
  checkSequence(labels, 'soak', config)
  const soak = rows.slice(-minutes - 1, -1)
  soak.forEach((r, i) => {
    assert.equal(r.name, 'P15 Minute ' + (i + 1))
    assert(r.raw.end - r.raw.start >= 59990, 'Short observation minute')
  })
  const pause = rows.at(-1)!
  assert(
    pause.name === 'P16 Settled pause' && pause.raw.end - pause.raw.start >= 9990,
    'Missing settled pause',
  )
  assert(
    rows.some((r) => r.name === 'P10 Thermal playback' && r.raw.end - r.raw.start >= 9990),
    'Missing Thermal playback',
  )
  return { rows, soak }
}

function signal(detail: string, review: boolean, data: unknown): Outcome {
  return { status: review ? 'review required' : 'pass', detail, data }
}

export function feedback(times: number[], limit: number, individual: boolean) {
  assert(times.length && times.every((t) => Number.isFinite(t) && t >= 0), 'Missing feedback')
  const p95 = percentile(times, 0.95)!
  const worst = Math.max(...times)
  return signal(
    'p95 ' + p95.toFixed(1) + ' ms, worst ' + worst.toFixed(1) + ' ms',
    (individual ? worst : p95) > limit,
    { p95, worst, limit },
  )
}

export function pacing(samples: ReturnType<typeof cadence>[]) {
  const rate = median(samples.map((s) => s.perSecond))
  const p95 = median(
    samples.map((s) => {
      assert(s.p95 !== null, 'Insufficient draws for a complete interval')
      return s.p95
    }),
  )
  const worst = Math.max(...samples.map((s) => s.gapMs))
  const gaps = samples.reduce((n, s) => n + s.over33, 0)
  return signal(
    `${rate.toFixed(2)}/s, p95 ${p95.toFixed(1)} ms, worst ${worst.toFixed(1)} ms, ${gaps} gaps over 33.3 ms`,
    rate < 58 || p95 > 20 || gaps > 1,
    { rate, p95, worst, gaps },
  )
}

// Joining the underlying timestamps keeps a stall across a minute boundary
// visible. The whole-second UTC display permits a little quantization error.
export function continuous(rows: Reading[]) {
  assert(rows.length > 0, 'No observation minutes')
  const first = rows[0]!.raw
  const last = rows.at(-1)!.raw
  for (let i = 1; i < rows.length; i++) {
    const prior = rows[i - 1]!.raw
    const next = rows[i]!.raw
    assert(
      prior.endUtc === next.utc && Math.abs(next.start - prior.end) < 10,
      'Discontinuous observation',
    )
  }
  const drift = Date.parse(last.endUtc!) - Date.parse(first.utc!) - (last.end - first.start)
  assert(Number.isFinite(drift), 'Missing observation clock')
  const frames = cadence(
    rows.flatMap((r) => r.raw.catalog),
    first.start,
    last.end,
  )
  const result = pacing([frames])
  return signal(
    result.detail + ', UTC minus wall ' + Math.round(drift) + ' ms',
    result.status !== 'pass' || Math.abs(drift) > 1500,
    { frames, drift },
  )
}

export function missedStartup({
  phase,
  mbps,
  usableMs,
}: Pick<Measurements['startup'][number], 'phase' | 'mbps' | 'usableMs'>) {
  return usableMs >= (phase === 'P02' ? 1000 : mbps === 10 ? 3000 : 5000)
}

export function budgets(data: Measurements) {
  const { rows, soak } = validateCoverage(data)
  const misses = data.startup.filter(missedStartup)
  const signals: Record<string, Outcome> = {
    startup: signal(
      misses.length + ' of ' + data.startup.length + ' changed draws at or over target',
      misses.length > 0,
      misses.map(({ profile, phase, mbps, repeat, usableMs }) => ({
        profile,
        phase,
        mbps,
        repeat,
        usableMs,
      })),
    ),
    'gaze-feedback': feedback(
      rows.filter((r) => r.name === 'P13 Gaze feedback').map((r) => r.raw.end - r.raw.start),
      100,
      true,
    ),
    flight: feedback(
      data.flights.map((f) => f.feedbackMs),
      100,
      true,
    ),
  }
  for (const r of rows.filter((r) => r.name.startsWith('P06')))
    signals[r.name] = feedback(r.raw.inputMs, 50, false)
  // Only ordinary desktop visits use the 60 Hz reference. Keep CPU slowdown,
  // 3600x and numerical stress separate in the original performance report.
  for (const dpr of [1, 2]) {
    const group = data.openings.filter((o) => !o.constrained && o.device.dpr === dpr)
    for (const window of ['approach', 'peak'] as const)
      signals[window + '-dpr' + dpr] = pacing(group.map((o) => o.windows[window]))
  }
  signals['return-to-1x'] = pacing(
    rows.filter((r) => r.name === 'P05 Chicago 02 · resumed 1×').map((r) => summarized(r).frames),
  )
  const middle = Math.floor((soak.length - 5) / 2)
  signals.observation = continuous(soak)
  for (const start of [0, middle, soak.length - 5])
    signals['minutes-' + (start + 1) + '-' + (start + 5)] = continuous(soak.slice(start, start + 5))

  const prairie = rows.filter((r) => r.name === 'P09 Switch to Open Prairie')
  assert.equal(prairie.length, data.config.cycles)
  assert(
    prairie.every(({ raw }) => raw.unknown === 0 && raw.textureBytes > 0 && raw.textures > 0),
    'Incomplete texture accounting',
  )
  const retained = prairie
    .slice(1)
    .map(({ raw, workers }) => [raw.textureBytes, raw.textures, workers])
  signals.retention = signal(
    'Tracked texture bytes, texture and worker counts on prairie returns 2–20',
    new Set(retained.map((r) => r.join('/'))).size > 1,
    retained,
  )
  return signals
}
