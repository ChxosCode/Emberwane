import { LIGHT_HISTORY_MS } from '../simulation/flights/exposure'
import { motionSolution, traceBytes, type MotionSolution } from '../simulation/solutions'
import type { SkyService, CancelSkyRequest } from './skyService'
import { validateMotionTrace, validateTimeline } from '../simulation/solutions/validation'
import { entryOrder } from '../simulation/flights/discovery'
import { skyStamp, type Configuration, type ExposurePriority } from './skyProtocol'
import { calculationFailure, type CalculationFailure } from './calculationFailure'
import { useCalculationTiming } from './calculationTiming'

const SPAN = 1000
const MEMORY = 16 * 1024 * 1024
type Stored = { motion: MotionSolution; bytes: number }

export interface PreparedCoverage {
  readonly motions: readonly MotionSolution[]
  matches(config: Configuration, utcMs: number, minimumMg: number): boolean
}

// The opening frame only sees the active subset. A first second can include
// later flights, so transfer the entire validated page when committing it.
const pages = new WeakMap<
  PreparedCoverage,
  { start: number; minimumMg: number; group: Stored[]; stamp: string }
>()
function exposureStamp(config: Configuration, startMs: number, minimumMg: number) {
  // A handoff crosses workers. All physical inputs must match, independent
  // of worker generation and of the terrain revision used only for reports.
  return skyStamp(
    config,
    { kind: 'exposure', startMs, endMs: startMs + SPAN, minimumMg, known: [] },
    0,
    0,
  )
}

function opening(
  config: Configuration,
  utcMs: number,
  minimumMg: number,
  group: Stored[],
  motions: MotionSolution[],
): PreparedCoverage {
  const start = Math.floor(utcMs / SPAN) * SPAN
  const stamp = exposureStamp(config, start, minimumMg)
  const prepared: PreparedCoverage = Object.freeze({
    motions: Object.freeze(motions),
    matches(next: Configuration, at: number, cut: number) {
      return (
        pages.has(prepared) &&
        at === utcMs &&
        cut === minimumMg &&
        exposureStamp(next, start, cut) === stamp
      )
    },
  })
  pages.set(prepared, { start, minimumMg, group, stamp })
  return prepared
}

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
  let pending: { start: number; priority: ExposurePriority; cancel: CancelSkyRequest } | null = null
  let failure: { start: number; issue: CalculationFailure } | null = null
  let threshold: number | undefined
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
    threshold = undefined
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
  function priority(start: number): ExposurePriority {
    return start <= current ? 'current' : start === current + SPAN ? 'next' : 'speculative'
  }
  function prepare(start: number, minimumMg: number) {
    if (pending?.start === start || failure?.start === start) return
    cancel()
    const job = {
      kind: 'exposure' as const,
      startMs: start,
      endMs: start + SPAN,
      minimumMg,
      known: [...known.keys()],
      priority: priority(start),
    }
    timing.begin()
    const request: NonNullable<typeof pending> = { start, priority: job.priority, cancel() {} }
    pending = request
    const fail = (issue: CalculationFailure = 'invalid') => {
      if (pending !== request) return
      timing.end()
      failure = { start, issue }
      pending = null
      invalidate()
    }
    request.cancel = service.request(
      job,
      (data) => {
        if (pending !== request) return
        // Stage only references and wrappers. A rejected page must not
        // affect known IDs, budget accounting, or any earlier ready page.
        let group: Stored[]
        try {
          if (
            data.kind !== 'exposure' ||
            data.window.startMs !== start ||
            data.window.endMs !== job.endMs
          )
            return fail()
          const { traces, ids } = data.window
          const needed = new Set(ids)
          if (needed.size !== ids.length) return fail()
          const staged = new Map<string, Stored>()
          for (const trace of traces) {
            const id = trace.entry.id
            if (!needed.has(id) || known.has(id) || staged.has(id)) return fail()
            validateMotionTrace(trace)
            const motion = motionSolution(trace)
            validateTimeline(motion)
            staged.set(id, { motion, bytes: traceBytes(trace) })
          }
          group = []
          for (const id of ids) {
            const item = staged.get(id) ?? known.get(id)
            if (!item) return fail()
            const { entry, endMs } = item.motion
            const previous = group.at(-1)
            if (
              entry.massMg < minimumMg ||
              entry.utcMs > job.endMs ||
              endMs < start - LIGHT_HISTORY_MS ||
              (previous && entryOrder(previous.motion.entry, entry) >= 0)
            )
              return fail()
            group.push(item)
          }
        } catch (error) {
          const issue = calculationFailure(error)
          return fail(issue === 'interrupted' ? 'invalid' : issue)
        }
        pending = null
        timing.end()
        windows.set(start, group)
        prune()
        invalidate()
      },
      fail,
      timing.progress,
      timing.begin,
    )
  }
  function read(utcMs: number, minimumMg: number, playing: boolean) {
    // A shower/calibration change can reuse the same UTC and even the
    // same entry IDs. Terrain-only changes keep this generation.
    if (generation !== service.generation || threshold !== minimumMg) reset()
    threshold = minimumMg
    const prior = current
    current = Math.floor(utcMs / SPAN) * SPAN
    if (failure && Math.abs(failure.start - current) > 3000) failure = null
    if (pending) {
      if (pending.start < current || pending.start > current + 3 * SPAN) cancel()
      else {
        const next = priority(pending.start)
        if (pending.priority !== next) {
          pending.priority = next
          pending.cancel.promote?.(next)
        }
      }
    }
    const page = windows.get(current)
    if (!page) {
      prepare(current, minimumMg)
      return null
    }
    // A paused step into an already cached second may be the last draw for
    // a long time. Retire oversized history, but keep in-flight known IDs.
    if (prior !== current && !pending && bytes > budget) prune()
    if (playing && !pending) {
      for (let i = 1; i <= (bytes >= budget || limitedAt === current ? 1 : 3); i++) {
        const next = current + SPAN * i
        if (!windows.has(next)) {
          prepare(next, minimumMg)
          break
        }
      }
    }
    return visible(page, utcMs)
  }
  function visible(page: Stored[], utcMs: number) {
    const result: MotionSolution[] = []
    for (const { motion } of page) {
      if (motion.onsetMs <= utcMs && motion.endMs >= utcMs - LIGHT_HISTORY_MS) result.push(motion)
    }
    return result
  }
  return {
    read,
    prepared(config: Configuration, utcMs: number, minimumMg: number) {
      if (generation !== service.generation || threshold !== minimumMg) return null
      const group = windows.get(Math.floor(utcMs / SPAN) * SPAN)
      return group ? opening(config, utcMs, minimumMg, group, visible(group, utcMs)) : null
    },
    install(prepared: PreparedCoverage, config: Configuration) {
      const page = pages.get(prepared)
      if (!page || exposureStamp(config, page.start, page.minimumMg) !== page.stamp) return false
      pages.delete(prepared)
      reset()
      current = page.start
      threshold = page.minimumMg
      windows.set(current, page.group)
      prune()
      return true
    },
    timing: timing.phase,
    reset,
    cancel,
    retry() {
      cancel()
      failure = null
    },
    failed: () => failure?.start === current,
    issue: () => (failure?.start === current ? failure.issue : null),
    stats() {
      const displayed = windows.get(current) ?? []
      const active = new Set([...displayed, ...(windows.get(current + SPAN) ?? [])])
      let workingBytes = 0
      for (const item of active) workingBytes += item.bytes
      return {
        bytes,
        windows: windows.size,
        entries: known.size,
        workingBytes,
        displayedBytes: displayed.reduce((sum, item) => sum + item.bytes, 0),
      }
    },
  }
}
