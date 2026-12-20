import { computed, ref, shallowRef, type ComputedRef } from 'vue'
import type { TrainState } from '../persistence/studies'
import type { CompositionModel } from '../simulation/composition'
import {
  compileTrain,
  defaultTrain,
  type TrainRecord,
  type TrainSample,
  type TrainSettings,
} from '../simulation/trains'
import type { FlightInspection } from './useFlightInspection'
import { minInspectionFov, maxFov, type View } from './view'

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
  const trainReopen = ref(false)
  const trainSettings = shallowRef<TrainSettings>(defaultTrain)
  const trainTab = ref<TrainTab>('atmosphere')
  const trainTarget = ref<'centroid' | 'brightest'>('centroid')
  const trainSample = shallowRef<TrainSample | null>(null)
  // A prepared train belongs only to the exact inventory installed with it.
  // Changing composition or the physical solution creates a new inventory.
  const prepared = new WeakMap<CompositionModel, TrainRecord>()
  function adoptTrain(record: TrainRecord) {
    if (inventory.value) prepared.set(inventory.value, record)
  }
  const trainRecord = computed(() => {
    const model = trainEnabled.value && inventory.value
    return model ? (prepared.get(model) ?? compileTrain(model)) : null
  })
  function editTrain(change: Partial<TrainSettings>) {
    trainSettings.value = { ...trainSettings.value, ...change }
  }
  function clearTrain() {
    trainMode.value = false
    trainEnabled.value = false
    trainPanelOpen.value = null
    parkedTrain.value = null
    trainReopen.value = false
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
    trainReopen,
    adoptTrain,
    trainRecord,
    trainSample,
    trainSettings,
    trainTab,
    trainTarget,
    editTrain,
    clearTrain,
  }
}

/** A saved study already has its camera, including manually framed views.
 * Move its signed offset with the current flight end after a physical edit. */
export function restoreTrain(ui: FlightInspection, view: View, state: TrainState) {
  ui.trainMode = true
  ui.panel = state.conditionsOpen ? 'conditions' : null
  ui.trainPanelOpen = state.panelOpen
  ui.follow = state.follow
  ui.paths = state.paths
  ui.showComponents = false
  ui.loop = state.loop
  Object.assign(view, state.view)
  const at = ui.thermal!.endMs + state.endOffsetMs
  return { rate: state.rate, utcMs: Math.max(ui.start, Math.min(ui.stop, at)) }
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
