import { reactive, shallowRef } from 'vue'

// No per-pixel buffers or continuously advancing times in the interface.
export const redrawDust = shallowRef<(() => void) | null>(null)
export const dustStudy = reactive({
  ready: false,
  pending: false,
  error: '',
  ms: 0,
  count: 0,
  bytes: 0,
  intervalHours: 0,
  coverageDeg: 0,
  clippedFraction: 0,
  particles: 0,
  maxAgeDays: 0,
  retry: (): void => {},
})
