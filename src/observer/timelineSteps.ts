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

export const modifiers = {
  flight: { alt: 1, shift: 100 },
  train: { alt: 1000, shift: 60_000 },
  recovery: { alt: 10, shift: 10_000 },
} as const

export function timelineIncrement(
  workspace: keyof typeof modifiers,
  step: number,
  event: Pick<KeyboardEvent, 'altKey' | 'shiftKey'>,
) {
  const increments = modifiers[workspace]
  return event.altKey ? increments.alt : event.shiftKey ? increments.shift : step
}

export function stepLabel(ms: number) {
  if (ms === 60_000) return '1 min'
  return ms < 1000 ? ms + ' ms' : ms / 1000 + ' s'
}
