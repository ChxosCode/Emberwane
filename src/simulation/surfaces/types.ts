import type { SurfaceBeam } from '../illumination/types'
import type { MaterialId } from './materials'

export type { SurfaceBeam, MaterialId }
export type SurfaceMode = 'sky' | 'both' | 'direct' | 'scattered'
export type SurfaceColor = readonly [number, number, number, number]

/** A local matte plane. Tilt is measured from horizontal and its aspect
 * is the clockwise bearing from true north of the outward normal. */
export interface SurfaceSettings {
  readonly mode: SurfaceMode
  readonly material: MaterialId
  readonly reflectance: number
  readonly tiltDeg: number
  readonly azimuthDeg: number
  readonly skyExposure: number
}

export const defaultSurface: SurfaceSettings = Object.freeze({
  mode: 'sky',
  material: 'gray',
  reflectance: 0.18,
  tiltDeg: 0,
  azimuthDeg: 0,
  skyExposure: 1,
})

/** Lighting at one UTC before display gain. Both coefficient sets are
 * interleaved linear red, green, blue and photopic illuminance in lux. */
export interface SurfaceLight {
  readonly beams: readonly SurfaceBeam[]
  readonly scattered: Float32Array
  readonly daylight: readonly SurfaceBeam[]
  readonly ambient: Float32Array
  /** Background illuminance of a horizontal, fully open plane. */
  readonly baselineLux: number
}

export interface SurfaceReading {
  readonly directLux: number
  readonly scatteredLux: number
  readonly addedLux: number
  readonly baselineLux: number
  readonly totalLux: number
  readonly reflectedCdM2: number
  readonly addedCdM2: number
  readonly incidenceDeg: number | null
  /** Linear RGB and independent luminance of the incremental reflection. */
  readonly addedColor: SurfaceColor
}
