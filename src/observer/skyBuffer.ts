import { LIGHT_HISTORY_MS } from '../simulation/flights/exposure'
import { motionSolution, traceBytes, type MotionSolution } from '../simulation/solutions'
import type { SkyService } from './skyService'
import { useCalculationTiming } from './calculationTiming'

const SPAN = 1000
const MEMORY = 16 * 1024 * 1024
type Stored = { motion: MotionSolution; bytes: number }
// One-second coverage intervals include the full preceding shutter and wake.
// Intervals share the same immutable traces, including long grazing passes.
export function createSkyBuffer(
  service: Pick<SkyService, 'request' | 'generation'>,
  invalidate: () => void,
  budget = MEMORY,
) {
  const timing = useCalculationTiming()
  const windows = new Map<number, Stored[]>()
  let generation = service.generation
  let known = new Map<string, Stored>()
  let pending: { start: number; cancel: () => void } | null = null
  let failure: number | null = null
  let current = 0
  let bytes = 0
  let limitedAt: number | null = null
  function cancel() {
    timing.end()
    pending?.cancel()
    pending = null
  }
  function reset() {
    cancel()
    generation = service.generation
    windows.clear()
    known.clear()
    failure = null
    bytes = 0
    limitedAt = null
  }
  function prune() {
    // Prefer a little lead over old replay history. If a speculative page
    // won't fit, don't request it again until the playhead advances.
    const rank = (start: number) =>
      start >= current && start <= current + 3 * SPAN
        ? start - current
        : Math.abs(start - current) + 3 * SPAN
    const keep = [...windows.keys()].sort((a, b) => rank(a) - rank(b))
    known = new Map()
    bytes = 0
    for (const start of keep) {
      const group = windows.get(start)!
      const extra = group.reduce(
        (total, x) => total + (known.has(x.motion.entry.id) ? 0 : x.bytes),
        0,
      )
      // The displayed page and next page are the working set, even if an
      // exceptional trajectory exceeds the history budget by itself.
      if (
        start !== current &&
        start !== current + SPAN &&
        (bytes + extra > budget || Math.abs(start - current) > 12000)
      ) {
        if (start > current + SPAN && start <= current + 3 * SPAN) limitedAt = current
        windows.delete(start)
        continue
      }
      bytes += extra
      for (const item of group) known.set(item.motion.entry.id, item)
    }
  }
  function prepare(start: number, minimumMg: number) {
    if (pending?.start === start || failure === start) return
    cancel()
    const job = {
      kind: 'exposure' as const,
      startMs: start,
      endMs: start + SPAN,
      minimumMg,
      known: [...known.keys()],
    }
    timing.begin()
    const request: NonNullable<typeof pending> = { start, cancel() {} }
    pending = request
    const fail = () => {
      if (pending !== request) return
      timing.end()
      failure = start
      pending = null
      invalidate()
    }
    request.cancel = service.request(
      job,
      (data) => {
        if (pending !== request) return
        if (data.kind !== 'exposure' || data.window.startMs !== start) return fail()
        const { traces, ids } = data.window
        for (const trace of traces)
          known.set(trace.entry.id, {
            motion: motionSolution(trace),
            bytes: traceBytes(trace),
          })
        if (ids.some((id) => !known.has(id))) return fail()
        pending = null
        timing.end()
        windows.set(
          start,
          ids.map((id) => known.get(id)!),
        )
        prune()
        invalidate()
      },
      fail,
      timing.progress,
    )
  }
  function read(utcMs: number, minimumMg: number, playing: boolean) {
    // A shower/calibration change can reuse the same UTC and even the
    // same entry IDs. Terrain-only changes keep this generation.
    if (generation !== service.generation) reset()
    current = Math.floor(utcMs / SPAN) * SPAN
    if (failure !== null && Math.abs(failure - current) > 3000) failure = null
    const page = windows.get(current)
    if (!page) {
      prepare(current, minimumMg)
      return null
    }
    if (pending && (pending.start < current || pending.start > current + 3 * SPAN)) cancel()
    if (playing && !pending) {
      for (let i = 1; i <= (bytes >= budget || limitedAt === current ? 1 : 3); i++) {
        const next = current + SPAN * i
        if (!windows.has(next)) {
          prepare(next, minimumMg)
          break
        }
      }
    }
    const result: MotionSolution[] = []
    for (const { motion } of page) {
      if (motion.onsetMs <= utcMs && motion.endMs >= utcMs - LIGHT_HISTORY_MS) result.push(motion)
    }
    return result
  }
  return {
    read,
    timing: timing.phase,
    reset,
    cancel,
    failed: () => failure === current,
    stats: () => ({ bytes, windows: windows.size, entries: known.size }),
  }
}
