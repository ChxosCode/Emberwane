import type { Page } from '@playwright/test'

/** Isolated, optional timer pass on a playing astronomical sky. Never mix
 * the query overhead into the normal submission and input measurements. */
export function gpuSample(page: Page): Promise<number[]> {
  return page.evaluate(async () => {
    const gl = document
      .querySelector<HTMLCanvasElement>('canvas[aria-label="Night sky"]')
      ?.getContext('webgl2')
    const ext = gl?.getExtension('EXT_disjoint_timer_query_webgl2') as {
      TIME_ELAPSED_EXT: number
      GPU_DISJOINT_EXT: number
    } | null
    if (!gl || !ext || gl.isContextLost() || document.hidden) return []

    // Bracket the app's synchronous frame submission. Only retain timers
    // for callbacks that actually submitted the stellar catalog.
    const raf = window.requestAnimationFrame
    const draw = gl.drawArrays
    const queries: WebGLQuery[] = []
    let sampling = true
    let catalog = 0
    gl.drawArrays = function (mode, first, count) {
      if (mode === gl.POINTS && count === 8870) catalog++
      draw.call(this, mode, first, count)
    }
    window.requestAnimationFrame = (callback) =>
      raf.call(window, (stamp) => {
        const query = sampling && !gl.isContextLost() && gl.createQuery()
        if (!query) return callback(stamp)
        const before = catalog
        gl.beginQuery(ext.TIME_ELAPSED_EXT, query)
        try {
          callback(stamp)
        } finally {
          gl.endQuery(ext.TIME_ELAPSED_EXT)
          if (catalog > before) queries.push(query)
          else gl.deleteQuery(query)
        }
      })
    try {
      // Clear any earlier disjoint flag. A disjoint during this batch
      // invalidates all timings, including results already available.
      gl.getParameter(ext.GPU_DISJOINT_EXT)
      await new Promise((resolve) => setTimeout(resolve, 2000))
      sampling = false
      const deadline = performance.now() + 1000
      while (queries.some((q) => !gl.getQueryParameter(q, gl.QUERY_RESULT_AVAILABLE))) {
        if (gl.isContextLost() || performance.now() >= deadline) return []
        await new Promise((resolve) => setTimeout(resolve, 20))
      }
      if (gl.isContextLost() || document.hidden || gl.getParameter(ext.GPU_DISJOINT_EXT)) return []
      return queries
        .map((q) => Number(gl.getQueryParameter(q, gl.QUERY_RESULT)) / 1e6)
        .filter((ms) => Number.isFinite(ms) && ms > 0)
    } finally {
      sampling = false
      window.requestAnimationFrame = raf
      gl.drawArrays = draw
      for (const q of queries) gl.deleteQuery(q)
    }
  })
}
