import { cadence, median, percentile } from '../../release/performance/metrics.ts'
import type { Sample } from '../../release/performance/probe.ts'
import type { Method, SceneId } from './settings.ts'

type FrameSample = Pick<
  Sample,
  'start' | 'end' | 'catalog' | 'cpuMs' | 'contextLost' | 'waits' | 'hidden'
>

// Frame samples are actual stellar catalog submissions. A separate pass
// times GPU work. Unsupported timers and disjoint results have no estimate.
export function timing(raw: FrameSample, gpu: number[], simulatedMs: number) {
  const wallMs = raw.end - raw.start
  if (
    raw.contextLost ||
    raw.hidden ||
    raw.waits.length ||
    wallMs < 1000 ||
    !Number.isFinite(simulatedMs) ||
    Math.abs(simulatedMs - wallMs) > 250
  )
    throw Error('Interrupted, stalled or incomplete playback sample')
  const frames = cadence(raw.catalog, raw.start, raw.end)
  if (frames.draws < 2 || !raw.cpuMs.length || frames.draws !== raw.cpuMs.length)
    throw Error('Missing sky submissions or frame timings')
  const gpuMs = gpu.length ? median(gpu) : null
  return {
    wallMs,
    simulatedMs,
    frames,
    cpuMs: median(raw.cpuMs),
    cpuP95Ms: percentile(raw.cpuMs, 0.95),
    gpuMs,
    gpuP95Ms: percentile(gpu, 0.95),
    queries: gpu.length,
  }
}

interface Case {
  scene: SceneId
  dpr: number
  pan: boolean
  method: Method
  gpuMs: number | null
  cpuMs: number
}

export const methods = ['off', 'A', 'B'] as const
export const productionMethods = ['off', 'B', 'F'] as const

export function compareTimings(
  rows: Case[],
  expected: typeof methods | typeof productionMethods = methods,
) {
  if (!rows.length) throw Error('No timing data')
  return rows.map((r) => {
    const group = rows.filter((s) => s.scene === r.scene && s.dpr === r.dpr && s.pan === r.pan)
    const off = group.find((s) => s.method === 'off')
    if (
      !off ||
      group.length !== expected.length ||
      expected.some((method) => !group.some((s) => s.method === method))
    )
      throw Error(
        `Expected exactly one of each method (${expected.join(', ')}) per scene, density and camera`,
      )
    return {
      scene: r.scene,
      dpr: r.dpr,
      pan: r.pan,
      method: r.method,
      addedCpuMs: r.cpuMs - off.cpuMs,
      addedGpuMs: off.gpuMs === null || r.gpuMs === null ? null : r.gpuMs - off.gpuMs,
    }
  })
}
