import { computed, ref, shallowRef, type ComputedRef } from 'vue'
import type { TrainState } from '../persistence/studies'
import type { CompositionModel } from '../simulation/composition'
import {
  compileTrain,
  defaultTrain,
  type TrainSample,
  type TrainSettings,
} from '../simulation/trains'
import { minInspectionFov, maxFov } from './view'

export const trainDurationS = 900
export const trainRates = [1, 5, 10, 30, 60, 120]
export type TrainTab = 'formation' | 'atmosphere' | 'evolution' | 'measure'

/** Wind and chemistry are evaluated at absolute UTC. Only a new physical
 * solution or inventory requires compiling a new deposition record. */
export function useTrain(inventory: ComputedRef<CompositionModel | null>) {
  const trainEnabled = ref(false)
  const trainMode = ref(false)
  const trainPanelOpen = ref<boolean | null>(null)
  const parkedTrain = shallowRef<TrainState | null>(null)
  const trainSettings = shallowRef<TrainSettings>(defaultTrain)
  const trainTab = ref<TrainTab>('atmosphere')
  const trainTarget = ref<'centroid' | 'brightest'>('centroid')
  const trainSample = shallowRef<TrainSample | null>(null)
  const trainRecord = computed(() =>
    trainEnabled.value && inventory.value ? compileTrain(inventory.value) : null,
  )
  function editTrain(change: Partial<TrainSettings>) {
    trainSettings.value = { ...trainSettings.value, ...change }
  }
  function clearTrain() {
    trainMode.value = false
    trainEnabled.value = false
    trainPanelOpen.value = null
    parkedTrain.value = null
    trainSettings.value = defaultTrain
    trainTab.value = 'atmosphere'
    trainTarget.value = 'centroid'
    trainSample.value = null
  }
  return {
    trainEnabled,
    trainMode,
    trainPanelOpen,
    parkedTrain,
    trainRecord,
    trainSample,
    trainSettings,
    trainTab,
    trainTarget,
    editTrain,
    clearTrain,
  }
}

/** Bound the luminous core around the spherical centroid. Preserve room
 * for progression in the vertical field and for the side panels. */
export function fitTrain(sample: TrainSample, width: number, height: number) {
  if (!sample.centroid || height <= 0 || width <= 0) return null
  const aperture = Math.min(1, width / height)
  const halfAngle = (Math.min(88, sample.extentDeg / 2) * Math.PI) / 180
  const fov = (Math.atan((1.38 * Math.tan(halfAngle)) / aperture) * 360) / Math.PI
  return {
    azimuth: sample.centroid.azimuthDeg,
    altitude: Math.max(0, sample.centroid.altitudeDeg),
    fov: Math.min(maxFov, Math.max(minInspectionFov, fov)),
  }
}

export function trainAge(ms: number) {
  const seconds = Math.round(Math.abs(ms) / 1000)
  const sign = ms < 0 ? '−' : '+'
  if (Math.abs(ms) < 10000) return sign + (Math.abs(ms) / 1000).toFixed(3) + ' s'
  return sign + Math.floor(seconds / 60) + ':' + String(seconds % 60).padStart(2, '0')
}
