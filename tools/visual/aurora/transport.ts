// Elapsed time comes from the last sky draw. The reference opening can be
// several seconds after observation start, so keep the boundary in scene time.
export function createReplay() {
  let endpoint: number | null = null
  return {
    get active() {
      return endpoint !== null
    },
    start(elapsedMs: number, playing: boolean) {
      if (endpoint !== null || !Number.isFinite(elapsedMs) || elapsedMs <= 0) return null
      endpoint = elapsedMs
      // Give the observer its exact stop before the next draw. A slow frame
      // must not advance a paused comparison past the original view.
      return { fromMs: Math.max(0, elapsedMs - 15000), pauseAtMs: playing ? null : endpoint }
    },
    sample(elapsedMs: number) {
      if (endpoint !== null && elapsedMs >= endpoint) endpoint = null
    },
    cancel() {
      endpoint = null
    },
  }
}
