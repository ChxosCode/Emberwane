import { computed, ref, type Ref } from 'vue'

export type FlightStep = 1 | 10 | 100
export type RecoveryWindow = 2 | 60 | 600

/** Transport buttons, J/L and Help share these increments in milliseconds.
 * Each graph keeps its own keyboard resolution for fine scrubbing. */
export function useTimelineSteps(recoveryWindow: Ref<RecoveryWindow>) {
  const flightStep = ref<FlightStep>(10)
  const trainZoom = ref(false)
  const trainStepMs = computed(() => (trainZoom.value ? 1000 : 10_000))
  const recoveryStepMs = computed(() =>
    recoveryWindow.value === 2 ? 10 : recoveryWindow.value === 60 ? 1000 : 10_000,
  )
  return { flightStep, trainZoom, trainStepMs, recoveryStepMs }
}
