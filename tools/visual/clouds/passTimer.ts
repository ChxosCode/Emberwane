import type { CloudPass } from '../../../src/renderer/clouds/sampling'
import type { useCloudStudy } from './study'

type Scope = CloudPass | 'combined'
interface TimerExtension {
  TIME_ELAPSED_EXT: number
  GPU_DISJOINT_EXT: number
}
interface Batch {
  forceRebuild: boolean
  scope: Scope
  measure: (scope: Scope, draw: () => void) => void
}
export let batch: Batch | undefined
let busy = false
export const repetitions = 3

export function summary(raw: number[]) {
  if (!raw.length || raw.some((x) => !Number.isFinite(x) || x <= 0))
    throw Error('No reliable GPU samples. Try another browser.')
  const ordered = [...raw].sort((a, b) => a - b)
  const percentile = (p: number) => ordered[Math.ceil(ordered.length * p) - 1]!
  return {
    median: (percentile(0.5) + ordered[Math.floor(ordered.length / 2)]!) / 2,
    p95: percentile(0.95),
    raw,
  }
}

// No timers while simply using the viewer. Match the entire frozen sky on
// every draw. Multiple elapsed queries in a single Metal submission can
// count the same work. Redraw one stage per frame with warm, frozen inputs
// and interleave independent whole draws. Never sum these percentiles.
export async function measurePasses(
  study: ReturnType<typeof useCloudStudy>,
  count = 24,
  forceRebuild = false,
) {
  if (busy) throw Error('Another measurement is running.')
  const canvas = document.querySelector<HTMLCanvasElement>('canvas[aria-label="Night sky"]')
  const gl = canvas?.getContext('webgl2')
  const timer = gl?.getExtension('EXT_disjoint_timer_query_webgl2') as TimerExtension | null
  if (!gl || !timer)
    throw Error('GPU timing is unavailable in this browser. Comparisons still work.')
  if (
    study.playing ||
    study.settings.split ||
    !['B', 'C'].includes(study.settings.method) ||
    !window.cloudResources?.().targets
  )
    throw Error('Pause on a single cloudy view to measure.')
  const signature = () =>
    JSON.stringify([
      study.utcMs,
      study.view,
      study.settings,
      study.landscape,
      study.sunlight,
      study.moonlight,
      gl.drawingBufferWidth,
      gl.drawingBufferHeight,
    ])
  const original = signature()
  const queries: Record<Scope, WebGLQuery[]> = {
    field: [],
    sky: [],
    volume: [],
    composite: [],
    combined: [],
  }
  let invalid = false
  function interrupt() {
    invalid = true
  }
  document.addEventListener('visibilitychange', interrupt)
  const check = () => {
    if (
      invalid ||
      gl.isContextLost() ||
      document.hidden ||
      study.playing ||
      !study.ready ||
      original !== signature()
    )
      throw Error('The view changed. Pause and measure again.')
  }
  let failure = ''
  const session: Batch = {
    forceRebuild,
    scope: 'combined',
    measure(scope, draw) {
      if (scope !== session.scope) return
      const q = gl.createQuery()
      if (!q || gl.getQuery(timer.TIME_ELAPSED_EXT, gl.CURRENT_QUERY)) {
        if (q) gl.deleteQuery(q)
        failure = 'GPU timer busy. Try again.'
        return draw()
      }
      queries[scope].push(q)
      gl.beginQuery(timer.TIME_ELAPSED_EXT, q)
      try {
        for (let n = 0; n < repetitions; n++) draw()
      } finally {
        gl.endQuery(timer.TIME_ELAPSED_EXT)
        // A draw to a texture does not present. Submit even offscreen work
        // before the next scope, without waiting synchronously for the GPU.
        gl.flush()
      }
    },
  }
  const frame = () => new Promise<number>((resolve) => requestAnimationFrame(resolve))
  try {
    busy = true
    check()
    gl.getParameter(timer.GPU_DISJOINT_EXT)
    const order: Scope[] = ['combined', 'sky', 'volume', 'composite']
    if (forceRebuild && window.cloudResources?.().atlasBytes) order.push('field')
    for (let i = 0; i < count * order.length; i++) {
      session.scope = order[i % order.length]!
      batch = session
      study.redraw()
      await frame()
      batch = undefined
      check()
      if (failure) throw Error(failure)
      const q = queries[session.scope].at(-1)
      if (!q) throw Error('No render submitted. Try again.')
      // Even across animation frames, a long Reference submission may still
      // be running. Do not let it bleed into the next pass's time.
      const deadline = performance.now() + 2500
      while (!gl.getQueryParameter(q, gl.QUERY_RESULT_AVAILABLE)) {
        if (performance.now() > deadline) throw Error('GPU timing timed out.')
        await new Promise((resolve) => setTimeout(resolve, 4))
        check()
      }
    }
    if (order.some((scope) => queries[scope].length !== count))
      throw Error('Incomplete render sequence. Try again.')
    check()
    if (gl.getParameter(timer.GPU_DISJOINT_EXT)) throw Error('GPU timer interrupted. Try again.')
    const read = (q: WebGLQuery[]) =>
      summary(
        q.map((token) => Number(gl.getQueryParameter(token, gl.QUERY_RESULT)) / 1e6 / repetitions),
      )
    return {
      ...(queries.field.length ? { field: read(queries.field) } : {}),
      sky: read(queries.sky),
      volume: read(queries.volume),
      composite: read(queries.composite),
      combined: read(queries.combined),
    }
  } finally {
    batch = undefined
    busy = false
    if (study.ready) study.redraw()
    document.removeEventListener('visibilitychange', interrupt)
    for (const q of Object.values(queries).flat()) gl.deleteQuery(q)
  }
}
