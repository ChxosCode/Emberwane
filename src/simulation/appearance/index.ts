import { defaultFlash, type FlashSettings } from '../illumination/types'
import { defaultSurface, type SurfaceSettings } from '../surfaces/types'

/** Display exposure is measured in simulation milliseconds. A zero shutter
 * is instantaneous. All kernels use at most the existing 180 ms history. */
export interface ExposureSettings {
  readonly shutterMs: number
  readonly taper: boolean
  readonly wake: number
  readonly decayMs: number
  readonly tracking: boolean
}

/** Gaussian widths are standard deviations in reference display pixels.
 * Envelope and glare are shares of the incoming light, before display gain. */
export interface AppearanceSettings {
  readonly illumination: FlashSettings
  readonly surface: SurfaceSettings
  readonly optics: 'refined' | 'reference'
  readonly corePx: number
  readonly envelope: number
  readonly glare: number
  /** Absent until glare is explicitly edited. Zero is a valid override. */
  readonly trainGlare?: number
  readonly exposure: ExposureSettings
}

function shutter(shutterMs: number, taper = false, wake = 0): ExposureSettings {
  return Object.freeze({ shutterMs, taper, wake, decayMs: 32, tracking: false })
}

export const exposurePresets = Object.freeze({
  observation: shutter(50, true, 0.12),
  instant: shutter(0),
  speed: shutter(1),
  video: shutter(16),
})
export type ExposurePreset = keyof typeof exposurePresets
export const appearanceVersion = 4
export const defaultAppearance: AppearanceSettings = Object.freeze({
  illumination: defaultFlash,
  surface: defaultSurface,
  optics: 'refined',
  corePx: 0.72,
  envelope: 0.1,
  glare: 0.01,
  exposure: exposurePresets.observation,
})

type OpticalSettings = Pick<AppearanceSettings, 'corePx' | 'envelope' | 'glare'>

// The extended source keeps its original blur even when the head uses
// Reference sprites. Refined width and envelope edits still apply to both.
const defaultTrainOptics: OpticalSettings = Object.freeze({
  corePx: 0.72,
  envelope: 0.1,
  glare: 0.035,
})

export function trainOptics(lens?: AppearanceSettings): OpticalSettings {
  if (lens?.optics !== 'refined') return defaultTrainOptics
  return {
    corePx: lens.corePx,
    envelope: lens.envelope,
    glare: lens.trainGlare ?? defaultTrainOptics.glare,
  }
}
