import { cadence, median } from '../../release/performance/metrics.ts'
import { summary } from './passTimer.ts'

// A hook in the isolated C.5.4.1 Vite build brackets actual sky draws.
// Flight presence describes the renderer's input, not a sighting.
declare global {
  interface Window {
    reconstructionTrace?: {
      // Return true to update the observer projection in this same draw.
      begin(utc?: number): boolean | void
      end(utc: number, flights?: readonly { entry: { id: string } }[]): void
    }
  }
}
export type Peaks = { emission: number; clear: number; cloudy: number }
export type Interval = {
  start: number
  end: number
  peaks?: Peaks
  target?: string
  pan?: { center: number; span: number }
}
export type HistorySample = {
  used: boolean
  reason: string
  bytes: number
  historyBytes: number
}
type Draw = {
  utc: number
  wall: number
  flight: boolean
  gpuMs: number | null
  history?: HistorySample
  azimuth?: number
}

// Sent to the page by Playwright. Warm the renderer before entering this
// function. Rewind *before* arming and start timing *before* playback.
// The guard frames bracket the requested interval even at low frame rates.
export async function recordWindow(input: Interval & { timer: boolean; traceHistory?: boolean }) {
  const s = window.cloudStudy
  const gl = document
    .querySelector<HTMLCanvasElement>('canvas[aria-label="Night sky"]')
    ?.getContext('webgl2')
  if (!gl || window.reconstructionTrace || s.playing) throw Error('Expected idle WebGL sky')
  const ext = input.timer
    ? (gl.getExtension('EXT_disjoint_timer_query_webgl2') as {
        TIME_ELAPSED_EXT: number
        GPU_DISJOINT_EXT: number
      } | null)
    : null
  if (input.timer && !ext) throw Error('GPU timing became unavailable')
  const frame = () => new Promise<void>((r) => requestAnimationFrame(() => r()))
  const seek = input.start - s.scene.startUtcMs - 100
  if (seek < 0) throw Error('No pre-roll for the requested UTC range')
  s.setRate(1)
  s.seek(seek)
  await s.settle()
  const signature = () =>
    JSON.stringify([
      s.scene.id,
      s.view,
      s.settings,
      s.landscape,
      s.sunlight,
      s.moonlight,
      gl.drawingBufferWidth,
      gl.drawingBufferHeight,
    ])
  const expected = signature()
  const pan = input.pan
  if (pan && s.view.azimuth !== pan.center) throw Error('Wrong starting camera')
  const queries: WebGLQuery[] = []
  const draws: Draw[] = []
  let active = false,
    failed = ''
  const interrupt = () => {
    failed = 'The tab was hidden'
  }
  const check = () => {
    if (failed || gl.isContextLost() || document.hidden || !s.ready || s.rate !== 1)
      throw Error(failed || 'Interrupted sky')
  }
  check()
  if (ext) {
    if (gl.getQuery(ext.TIME_ELAPSED_EXT, gl.CURRENT_QUERY)) throw Error('GPU timer busy')
    gl.getParameter(ext.GPU_DISJOINT_EXT)
  }
  const before = window.cloudResources!().rebuilds
  window.emberProbe.sample()
  document.addEventListener('visibilitychange', interrupt)
  try {
    let wall = 0
    window.reconstructionTrace = {
      begin(utc) {
        if (active) {
          failed = 'Missing end of sky draw'
          return
        }
        // Use simulation time rather than draw count. Each profile sees the
        // same pan even when the GPU submits a different number of frames.
        if (pan) {
          if (utc === undefined) {
            failed = 'Missing camera time'
            return
          }
          const t = Math.max(0, Math.min(1, (utc - input.start) / (input.end - input.start)))
          s.view.azimuth = (360 + pan.center + (t - 0.5) * pan.span) % 360
        }
        wall = performance.now()
        if (ext) {
          const q = gl.createQuery()
          if (!q) {
            failed = 'Could not allocate GPU query'
            return
          }
          queries.push(q)
          gl.beginQuery(ext.TIME_ELAPSED_EXT, q)
        }
        active = true
        return !!pan
      },
      end(utc, flights) {
        if (!active) {
          failed = 'Unexpected sky draw'
          return
        }
        if (ext) gl.endQuery(ext.TIME_ELAPSED_EXT)
        active = false
        const draw: Draw = {
          utc,
          wall,
          flight: !!input.target && !!flights?.some((f) => f.entry.id === input.target),
          gpuMs: null,
          ...(pan && { azimuth: s.view.azimuth }),
        }
        // Record the just-rendered live frame, after closing its GPU query.
        // Allocated history and eligible history are distinct observations.
        if (input.traceHistory) {
          const r = window.cloudResources!()
          draw.history = {
            used: r.historyUsed[0] ?? false,
            reason: r.historyStatus[0] ?? (r.targets ? '' : 'Clear'),
            bytes: r.bytes,
            historyBytes: r.historyBytes,
          }
        }
        draws.push(draw)
      },
    }
    const deadline = performance.now() + input.end - input.start + 4000
    s.toggle()
    while ((draws.at(-1)?.utc ?? 0) < input.end) {
      await frame()
      check()
      if (!s.playing || performance.now() > deadline) throw Error('Study clock stopped or stalled')
    }
    delete window.reconstructionTrace
    const raw = window.emberProbe.sample()
    const rebuilds = window.cloudResources!().rebuilds - before
    if (pan) s.view.azimuth = pan.center
    if (raw.contextLost || raw.hidden || signature() !== expected || active)
      throw Error('Invalid sky or settings')
    s.seek(seek)
    if (ext) {
      if (queries.length !== draws.length) throw Error('Missing GPU samples')
      const done = performance.now() + 2500
      while (!gl.getQueryParameter(queries.at(-1)!, gl.QUERY_RESULT_AVAILABLE)) {
        check()
        if (performance.now() > done) throw Error('GPU query timed out')
        await new Promise((r) => setTimeout(r, 4))
      }
      if (gl.getParameter(ext.GPU_DISJOINT_EXT)) throw Error('Disjoint GPU queries')
      queries.forEach((q, i) => {
        draws[i]!.gpuMs = Number(gl.getQueryParameter(q, gl.QUERY_RESULT)) / 1e6
      })
    }
    check()
    return { draws, rebuilds, waits: raw.waits }
  } finally {
    delete window.reconstructionTrace
    if (pan) s.view.azimuth = pan.center
    document.removeEventListener('visibilitychange', interrupt)
    if (ext && active && !gl.isContextLost()) gl.endQuery(ext.TIME_ELAPSED_EXT)
    for (const q of queries) gl.deleteQuery(q)
    if (s.playing && s.ready) s.seek(seek)
  }
}

export function verifyWindow(input: Interval, draws: Draw[], timer: boolean) {
  if (!draws.length || draws[0]!.utc > input.start || draws.at(-1)!.utc < input.end)
    throw Error('Incomplete UTC window')
  const samples = draws.filter((d) => d.utc >= input.start && d.utc <= input.end)
  const first = samples[0],
    last = samples.at(-1)
  if (
    samples.length < 3 ||
    !first ||
    !last ||
    first.utc - input.start > 100 ||
    input.end - last.utc > 100
  )
    throw Error('Missing edge of UTC window')
  let gapMs = 0
  for (const [i, d] of draws.entries()) {
    if (
      !Number.isFinite(d.utc) ||
      !Number.isFinite(d.wall) ||
      (timer && !(d.gpuMs !== null && Number.isFinite(d.gpuMs) && d.gpuMs > 0))
    )
      throw Error('Invalid frame measurement')
    if (input.pan) {
      const { center, span } = input.pan
      const t = Math.max(0, Math.min(1, (d.utc - input.start) / (input.end - input.start)))
      const expected = (360 + center + (t - 0.5) * span) % 360
      if (!(span > 0 && d.azimuth !== undefined && Math.abs(d.azimuth - expected) < 1e-6))
        throw Error('Wrong pan position for live draw')
    } else if (d.azimuth !== undefined) throw Error('Unexpected camera path')
    if (!i) continue
    const prev = draws[i - 1]!
    if (d.wall <= prev.wall || d.utc <= prev.utc) throw Error('Interrupted study clock')
    gapMs = Math.max(gapMs, d.utc - prev.utc)
  }
  if (gapMs > 100) throw Error('UTC gap above 100 ms')
  const peaks = Object.entries(input.peaks ?? {}).map(([label, utc]) => {
    const earlier = samples.filter((d) => d.utc < utc).at(-1)
    const later = samples.find((d) => d.utc >= utc)
    if (!earlier || !later) throw Error('Missing peak coverage')
    const closest = utc - earlier.utc < later.utc - utc ? earlier : later
    if (!closest.flight) throw Error('Expected the target flight at ' + label + ' peak')
    return {
      label,
      utc,
      nearestUtc: closest.utc,
      offsetMs: closest.utc - utc,
      gapMs: later.utc - earlier.utc,
      nearestGpuMs: closest.gpuMs,
    }
  })
  const pacing = timer
    ? null
    : cadence(
        samples.map((d) => d.wall),
        first.wall,
        last.wall,
      )
  // Both endpoints are observed draws, so N submissions span N−1
  // intervals. This estimates submission rate, not display refresh.
  if (pacing) pacing.perSecond = (1000 * (pacing.draws - 1)) / (last.wall - first.wall)
  return {
    firstUtc: first.utc,
    lastUtc: last.utc,
    count: samples.length,
    gapMs,
    peaks,
    gpu: timer ? summary(samples.map((d) => d.gpuMs!)) : null,
    cadence: pacing,
  }
}

// Deltas can be negative. A difference between two whole-frame percentiles
// is not a percentile of the cloud pass.
export function variation(deltas: number[]) {
  if (!deltas.length) return null
  const low = Math.min(...deltas),
    high = Math.max(...deltas),
    mid = median(deltas)
  return {
    low,
    high,
    median: mid,
    values: deltas,
    inconclusive: deltas.length < 3 || high - low >= Math.abs(mid),
  }
}

interface TimedTrial<Name extends string> {
  trial: Name | 'clear'
  timed: { gpu: { median: number; p95: number } | null } | null
}

// Compare medians within each same-UTC round. A profile measured once
// must never inherit repeats from another profile in the same scene.
export function compareRounds<Name extends string>(
  rounds: TimedTrial<Name>[][],
  reference: Name | 'control' = 'control',
) {
  const comparisons = []
  for (const { trial } of rounds[0]!) {
    if (trial === 'clear') continue
    const whole: number[] = [],
      added: number[] = [],
      p95Difference: number[] = [],
      controlDifference: number[] = []
    for (const round of rounds) {
      const gpu = (name: Name | 'clear' | 'control') =>
        round.find((t) => t.trial === name)?.timed?.gpu
      const current = gpu(trial)
      if (!current) continue
      const clear = gpu('clear'),
        baseline = gpu(reference)
      if (!clear || !baseline) throw Error('Missing matched Clear or control')
      whole.push(current.median)
      added.push(current.median - clear.median)
      p95Difference.push(current.p95 - clear.p95)
      if (trial !== reference) controlDifference.push(current.median - baseline.median)
    }
    comparisons.push({
      name: trial,
      whole: variation(whole),
      added: variation(added),
      p95Difference: variation(p95Difference),
      controlDifference: variation(controlDifference),
    })
  }
  return comparisons
}
