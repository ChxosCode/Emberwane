import { getCurrentScope, onScopeDispose, ref } from 'vue'

export type CalculationPhase = 'idle' | 'pending' | 'working' | 'slow' | 'stalled'

const displayMs = 250
const slowMs = 8000
const stalledMs = 30000

/** Measure visible wait time only. A stall is an offer to restart, not a timeout.
 * Progress resets the stall timer without hiding an existing slow-operation hint.
 */
export function useCalculationTiming() {
  const phase = ref<CalculationPhase>('idle')
  let elapsed = 0
  let lastProgress = 0
  let since: number | null = null
  let timer: ReturnType<typeof setTimeout> | undefined

  function sample() {
    clearTimeout(timer)
    if (since !== null) {
      const now = performance.now()
      elapsed += now - since
      since = now
    }
  }
  function schedule() {
    const stall = lastProgress + stalledMs
    phase.value =
      elapsed >= stall
        ? 'stalled'
        : elapsed >= slowMs
          ? 'slow'
          : elapsed >= displayMs
            ? 'working'
            : 'pending'
    if (since === null || phase.value === 'stalled') return
    const next = elapsed < displayMs ? displayMs : elapsed < slowMs ? slowMs : stall
    timer = setTimeout(
      () => {
        sample()
        schedule()
      },
      Math.ceil(next - elapsed),
    )
  }
  function resume() {
    sample()
    since = typeof document !== 'undefined' && document.hidden ? null : performance.now()
    schedule()
  }
  function progress() {
    if (phase.value === 'idle') return
    sample()
    lastProgress = elapsed
    schedule()
  }
  function begin() {
    elapsed = lastProgress = 0
    since = null
    if (typeof document !== 'undefined') document.addEventListener('visibilitychange', resume)
    resume()
  }
  function end() {
    clearTimeout(timer)
    since = null
    phase.value = 'idle'
    if (typeof document !== 'undefined') document.removeEventListener('visibilitychange', resume)
  }
  if (getCurrentScope()) onScopeDispose(end)
  return { phase, begin, progress, end }
}
