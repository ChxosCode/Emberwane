import { parseArgs } from 'node:util'
import type { Sample } from './probe.ts'

export function options(args: string[]) {
  const { values } = parseArgs({
    args,
    options: {
      quick: { type: 'boolean' },
      minutes: { type: 'string' },
      cycles: { type: 'string' },
      repeats: { type: 'string' },
      only: { type: 'string' },
    },
  })
  function amount(value: string | undefined, normal: number, max: number) {
    if (value === undefined) return values.quick ? 1 : normal
    if (!/^[1-9]\d*$/.test(value) || Number(value) > max)
      throw Error('Use a whole number from 1 to ' + max)
    return Number(value)
  }
  const only = values.only ?? 'all'
  const groups = [
    'all',
    'startup',
    'sky',
    'workspaces',
    'soak',
    'tiers',
    'flight',
    'loading',
    'pacing',
  ]
  if (!groups.includes(only)) throw Error('Choose --only from ' + groups.join(', '))
  return {
    only,
    repeats: amount(values.repeats, 3, 10),
    cycles: amount(values.cycles, 3, 20),
    minutes: amount(values.minutes, 2, 60),
  }
}

export function percentile(values: number[], fraction: number) {
  if (!values.length) return null
  const sorted = [...values].sort((a, b) => a - b)
  return sorted[Math.ceil(sorted.length * fraction) - 1]!
}

export function median(values: number[]) {
  if (!values.length) throw Error('Empty sample')
  const sorted = [...values].sort((a, b) => a - b)
  return (sorted[Math.floor((sorted.length - 1) / 2)]! + sorted[Math.floor(sorted.length / 2)]!) / 2
}

// Include gaps overlapping either edge, even if no draw landed inside the
// window. An idle or one-frame user action has no meaningful cadence.
export function cadence(stamps: number[], start: number, end: number) {
  if (!(end > start)) throw Error('Invalid interval')
  const times: number[] = []
  let prior = start,
    gapMs = 0,
    gapAtMs = 0,
    over33 = 0
  for (const t of stamps) {
    if (t < start || t > end) continue
    const delta = t - prior
    if (delta < 0) throw Error('Out of order submissions')
    if (delta > gapMs) {
      gapMs = delta
      gapAtMs = prior - start
    }
    if (delta > 1000 / 30) over33++
    times.push(delta)
    prior = t
  }
  if (end - prior > gapMs) {
    gapMs = end - prior
    gapAtMs = prior - start
  }
  if (end - prior > 1000 / 30) over33++
  const draws = times.length
  const full = times.slice(1)
  return {
    draws,
    perSecond: (draws * 1000) / (end - start),
    p95: percentile(full, 0.95),
    p99: percentile(full, 0.99),
    gapMs,
    gapAtMs,
    over33,
  }
}

export function openingWindows(raw: Sample) {
  if (!raw.firstDraw || raw.end - raw.firstDraw < 8500) throw Error('Truncated opening')
  // A normal, untouched visit. Keep the survey fade, HUD and all meteors.
  const start = raw.firstDraw
  const approach = cadence(raw.catalog, start + 1000, start + 5000)
  const peak = cadence(raw.catalog, start + 7000, start + 8000)
  const meteorDraws = raw.sweeps.filter((t) => t >= start + 7239 && t <= start + 7538).length
  if (!approach.draws || !peak.draws || !meteorDraws)
    throw Error('Missing opening sky or featured meteor submissions')
  return { approach, peak, meteorDraws }
}

export interface Reading {
  name: string
  raw: Sample
  heapBytes: number
  backingBytes: number | null
  workers: number
  taskMs: number
}

export function elapsedUtc(sample: Sample) {
  if (!sample.utc || !sample.endUtc) return null
  const change = Date.parse(sample.endUtc) - Date.parse(sample.utc)
  if (!Number.isFinite(change)) throw Error('Invalid observation clock')
  return change
}

export function validateReading({ name, raw }: Reading) {
  if (raw.contextLost || raw.hidden || raw.end <= raw.start)
    throw Error('Interrupted sample: ' + name)
  if (
    name === 'P10 Thermal playback' &&
    (!raw.catalog.length ||
      !raw.replies.some((r) => r.kind === 'exposure') ||
      !(Number(elapsedUtc(raw)) > 0))
  )
    throw Error('Missing numerical playback evidence')
  if (name.startsWith('P15')) {
    const delta = elapsedUtc(raw)
    // The displayed astronomical clock has 1 s granularity.
    if (!raw.catalog.length || delta === null || Math.abs(delta - (raw.end - raw.start)) > 1500)
      throw Error('Missing observation time or stalled playback')
  }
  if ((/^P0[5-8]/.test(name) || name.includes('pageshow')) && !raw.catalog.length)
    throw Error('No sky drawn during ' + name)
  if ((name.startsWith('P06') || /Chicago 02 · (select |pause$)/.test(name)) && !raw.inputMs.length)
    throw Error('No input feedback during ' + name)
  if (
    (name.startsWith('P16 Settled') ||
      name === 'P16 Synthetic pagehide' ||
      name === 'P16 Chicago 02 · paused') &&
    (raw.calls !== 0 || elapsedUtc(raw) !== 0)
  )
    throw Error('Unexpected redraw or clock movement during settled pause')
}

export function summarized(r: Reading) {
  const { raw: s, ...meta } = r
  return {
    ...meta,
    wallMs: s.end - s.start,
    utcMs: elapsedUtc(s),
    calls: s.calls,
    frames: cadence(s.catalog, s.start, s.end),
    cpuP95: percentile(s.cpuMs, 0.95),
    inputP95: percentile(s.inputMs, 0.95),
    waitsMs: s.waits.reduce((sum, t) => sum + t, 0),
    longTasks: s.longTasks.length,
    textureBytes: s.textureBytes,
    peakTextureBytes: s.peakTextureBytes,
    textures: s.textures,
    unknown: s.unknown,
  }
}

// A fast or empty run can only be compared if it actually covers the requested windows.
export function checkSequence(
  labels: string[],
  phase: 'observation' | 'workspaces' | 'soak' | 'speed',
  config: ReturnType<typeof options>,
) {
  const expected = {
    speed: [5, 5, 5, 5, 5, 16, 16],
    observation: [5, 6, 6, 5, 5, 7, 7, 8, 16, 16],
    workspaces: [
      ...Array.from({ length: config.cycles }, () => [
        9, 9, 10, 10, 11, 12, 12, 13, 13, 13, 14, 14,
      ]).flat(),
      10,
      10,
    ],
    soak: [...Array.from({ length: config.minutes }, () => 15), 16],
  }[phase]
  if (
    labels.length !== expected.length ||
    labels.some((l, i) => Number(l.slice(1, 3)) !== expected[i])
  )
    throw Error('Incomplete ' + phase + ' sequence')
}
