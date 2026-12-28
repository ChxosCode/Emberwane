// Elapsed time comes from the last sky draw. The reference opening can be
// several seconds after observation start, so keep the boundary in scene time.
export const speeds = [1, 10, 60, 600]

// A slow-changing subject can replay the last 15 seconds of viewing at
// the chosen speed. The original studies still replay 15 sky seconds at 1×.
export function createReplay(atRate = false) {
  let endpoint: number | null = null
  let previousRate = 1
  function cancel() {
    if (endpoint === null) return null
    endpoint = null
    return previousRate
  }
  return {
    get active() {
      return endpoint !== null
    },
    start(elapsedMs: number, playing: boolean, rate = 1) {
      if (endpoint !== null || !Number.isFinite(elapsedMs) || elapsedMs <= 0) return null
      endpoint = elapsedMs
      previousRate = rate
      // Give the observer its exact stop before the next draw. A slow frame
      // must not advance a paused comparison past the original view.
      return {
        fromMs: Math.max(0, elapsedMs - 15000 * (atRate ? rate : 1)),
        pauseAtMs: playing ? null : endpoint,
      }
    },
    sample(elapsedMs: number) {
      return endpoint !== null && elapsedMs >= endpoint ? cancel() : null
    },
    cancel,
  }
}
