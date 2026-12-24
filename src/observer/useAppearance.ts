import { flashForAir, type AirProfile } from '../simulation/optics/profile'
import { sameSettings } from './workProtection'
import { computed, ref, shallowRef } from 'vue'
import {
  defaultAppearance,
  exposurePresets,
  type AppearanceSettings,
  type ExposureSettings,
} from '../simulation/appearance'
import type { SkyPoint } from './flights'
import type { Horizontal } from '../astronomy/frames'
import { defaultFlash, type FlashSettings, type FlashField } from '../simulation/illumination/types'
import type { FlashMetric } from './flashPlot'
import { defaultSurface, type SurfaceSettings } from '../simulation/surfaces/types'
import type { View } from './view'

export type AppearanceSlot = 'A' | 'B'
export type AppearanceTab = 'exposure' | 'optics' | 'inspect'
export type IlluminationTab = 'sky' | 'landscape' | 'surface'
export interface ComponentPoint extends SkyPoint {
  id: string
  name: string
}

/** The two looks share one camera, clock, color model and meteor gain. All edits
 * replace immutable values so copying an exposure never links two sliders. */
export function useAppearance(air?: Readonly<{ value: AirProfile | null }>) {
  const skyOptics = ref<AppearanceSettings['optics']>('refined')
  const skyAppearance = computed<AppearanceSettings>(() => ({
    ...defaultAppearance,
    optics: skyOptics.value,
  }))
  const slot = ref<AppearanceSlot>('A')
  const tab = ref<AppearanceTab>('exposure')
  const a = shallowRef<AppearanceSettings>(defaultAppearance)
  const b = shallowRef<AppearanceSettings>({
    ...defaultAppearance,
    exposure: exposurePresets.instant,
  })
  // Store intent in the slots. Never snapshot the resolved observation
  // values during a shutter, gain or tab edit, or while copying a slot.
  const raw = computed(() => (slot.value === 'A' ? a.value : b.value))
  const appearance = computed(() => {
    const lens = raw.value
    const illumination = flashForAir(lens.illumination, air?.value ?? null)
    return illumination === lens.illumination ? lens : { ...lens, illumination }
  })
  const componentPoints = shallowRef<ComponentPoint[]>([])
  const showComponents = ref(false)
  const viewportHeight = ref(0)
  const resolutionScale = ref(1)
  // A graph needs a stable direction even without an explicit user pin.
  // Only the latter is a substantive edit for work protection.
  const pinnedProbe = shallowRef<Horizontal | null>(null)
  const graphProbe = shallowRef<Horizontal | null>(null)
  const flashProbe = computed(() => pinnedProbe.value ?? graphProbe.value)
  const flashMetric = ref<FlashMetric | null>(null)
  const flashField = shallowRef<FlashField | null>(null)
  // A direct beam can light the terrain with no scattering field.
  const flashActive = ref(false)
  const flashPoint = shallowRef<SkyPoint | null>(null)
  const illuminationTab = ref<IlluminationTab>('sky')
  const landscapeBookmark = shallowRef<{ view: View; follow: boolean; paths: boolean } | null>(null)
  function editSurface(change: Partial<SurfaceSettings>) {
    editAppearance({ surface: { ...appearance.value.surface, ...change } })
  }
  function editFlash(change: Partial<FlashSettings>) {
    const local =
      air?.value &&
      (change.aerosolShare !== undefined ||
        change.directionality !== undefined ||
        change.scaleHeightKm !== undefined)
    editAppearance({
      illumination: local
        ? { ...appearance.value.illumination, ...change, localAir: true }
        : { ...raw.value.illumination, ...change },
    })
  }
  function resetAtmosphere() {
    const { mode, gain } = raw.value.illumination
    editAppearance({ illumination: { ...defaultFlash, mode, gain } })
  }
  // The optical recipes can follow the visit, but illuminating the
  // environment is an opt-in experiment for one arriving particle.
  function clearFlash() {
    for (const lens of [a, b]) {
      if (lens.value.illumination !== defaultFlash || lens.value.surface !== defaultSurface)
        lens.value = { ...lens.value, illumination: defaultFlash, surface: defaultSurface }
    }
    illuminationTab.value = 'sky'
    landscapeBookmark.value = null
    pinnedProbe.value =
      graphProbe.value =
      flashMetric.value =
      flashField.value =
      flashPoint.value =
        null
    flashActive.value = false
  }
  function setSlot(id: AppearanceSlot, settings: AppearanceSettings) {
    if (id === 'A') a.value = settings
    else b.value = settings
  }
  function editAppearance(edit: Partial<AppearanceSettings>) {
    // A manual glare change applies to both layers, even when the user
    // returns to the head's original numeric value. Copy the override with
    // the slot. Exposure, width and lighting edits leave inheritance alone.
    const next = { ...raw.value, ...edit }
    if (edit.glare !== undefined && edit.trainGlare === undefined) next.trainGlare = edit.glare
    setSlot(slot.value, next)
  }
  function editExposure(edit: Partial<ExposureSettings>) {
    editAppearance({ exposure: { ...appearance.value.exposure, ...edit } })
  }
  function original(id: AppearanceSlot) {
    return id === 'A'
      ? skyAppearance.value
      : { ...skyAppearance.value, exposure: exposurePresets.instant }
  }
  const overwritesAppearance = computed(() => {
    const to = slot.value === 'A' ? 'B' : 'A'
    const target = to === 'A' ? a.value : b.value
    return !sameSettings(target, original(to)) && !sameSettings(target, raw.value)
  })
  function copyAppearance() {
    setSlot(slot.value === 'A' ? 'B' : 'A', raw.value)
  }
  function resetAppearance() {
    setSlot(slot.value, original(slot.value))
  }
  function beginAppearance() {
    clearFlash()
    a.value = original('A')
    b.value = original('B')
    slot.value = 'A'
    tab.value = 'exposure'
    showComponents.value = false
    componentPoints.value = []
  }
  return {
    skyOptics,
    skyAppearance,
    appearance,
    appearanceA: a,
    appearanceB: b,
    appearanceSlot: slot,
    appearanceTab: tab,
    editAppearance,
    editExposure,
    copyAppearance,
    overwritesAppearance,
    resetAppearance,
    beginAppearance,
    componentPoints,
    showComponents,
    viewportHeight,
    resolutionScale,
    flashProbe,
    pinnedProbe,
    graphProbe,
    flashMetric,
    flashField,
    flashActive,
    flashPoint,
    illuminationTab,
    landscapeBookmark,
    editSurface,
    clearFlash,
    editFlash,
    resetAtmosphere,
  }
}
