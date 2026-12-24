import type { Horizontal } from '../../astronomy/frames'
import type { Vec3 } from '../../astronomy/vector'
import type { RGB } from '../emission'

export interface FlashSettings {
  /** Omitted for an inherited profile. Never serialized as a meteor property. */
  readonly localAir?: boolean
  readonly mode: 'off' | 'physical' | 'inspect'
  /** Fraction of the site's zenith optical depth due to aerosols. */
  readonly aerosolShare: number
  readonly directionality: number
  readonly scaleHeightKm: number
  /** Approximate V magnitude minus the flight's camera magnitude. */
  readonly visualOffsetMag: number
  /** Display gain for the atmosphere and enabled terrain lighting in Inspect. */
  readonly gain: number
}

export const defaultFlash: FlashSettings = Object.freeze({
  mode: 'off',
  aerosolShare: 0.457,
  directionality: 0.7,
  scaleHeightKm: 1.2,
  visualOffsetMag: 0,
  gain: 100,
})

export interface FlashSource {
  /** East, north, up in kilometers relative to the observer. */
  readonly enu: Vec3
  /** Unattenuated V-equivalent illuminance at 100 km, including the time weight. */
  readonly lux100: number
  readonly color: RGB
}

export interface FlashSample {
  readonly sources: readonly FlashSource[]
  readonly opticalW: number
  readonly normalLux: number
  readonly horizontalLux: number
  readonly direction: Horizontal | null
}

/** Direct beam at the site, weighted by the emitting interval. Includes
 * transmission and inverse square dilution. A terrain obstruction affects
 * the local receiver only. Earth-occluded beams never reach this stage. */
export interface SurfaceBeam {
  readonly direction: Vec3
  readonly normalLux: number
  readonly color: RGB
  readonly blocked: boolean
}

/** Full azimuth, elevation from horizon to zenith. The grid starts at
 * north and wraps in azimuth. Row fraction is sqrt(elevation / 90°). */
export interface FlashField {
  readonly width: number
  readonly height: number
  /** Linear RGB and independent luminance, in cd/m² before display scaling. */
  readonly rgba: Float32Array
  readonly gain: number
}
