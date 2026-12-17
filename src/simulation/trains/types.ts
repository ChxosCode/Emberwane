import type { Horizontal } from '../../astronomy/frames'
import type { Vec3 } from '../../astronomy/vector'
import type { Inventory } from '../composition'
import type { RGB } from '../emission'

export interface WindVector {
  readonly eastMS: number
  readonly northMS: number
}
export interface TrainSettings {
  readonly centerKm: number
  readonly spreadKm: number
  readonly ozone: number
  /** Horizontal wind components at 85, 90 and 95 km respectively. */
  readonly wind: readonly [WindVector, WindVector, WindVector]
  /** Initial Gaussian standard deviation, in meters. */
  readonly radiusM: number
  /** Effective diffusion coefficient in square meters per second. */
  readonly diffusivity: number
  readonly afterglow: number
  readonly afterglowS: number
  readonly persistent: number
  readonly riseS: number
  readonly decayS: number
}

export interface TrainRecord {
  readonly entryId: string
  readonly entryMs: number
  readonly endMs: number
  /** Number and typed-array footprint of nonempty deposition intervals. */
  readonly count: number
  readonly bytes: number
  readonly depositedMg: Inventory
  /** Kinetic energy lost by solids, including ablation and deceleration. */
  readonly energyJ: number
  /** At least one track stopped at a numerical limit. */
  readonly partial: boolean
  readonly originEcefKm: Vec3
  readonly directionEcef: Vec3
  readonly branchIds: readonly string[]
  /** Interleaved source packets, in ascending order of distance along the ray. */
  readonly deposits: Float64Array
}

/** Physical endpoints projected into the observer's east, north, up
 * coordinates in km. Flux includes range and atmospheric loss once. */
export interface TrainSegment {
  readonly branchId: string
  readonly originalStartEnu: Vec3
  readonly originalEndEnu: Vec3
  /** Original geodetic altitude of the deposit, in km. */
  readonly heightKm: number
  /** Intersects the central 98% of visible flux in along-track order. */
  readonly core: boolean
  readonly startEnu: Vec3
  readonly endEnu: Vec3
  readonly sigmaM: number
  readonly flux: number
  readonly color: RGB
}
export interface TrainSample {
  readonly segments: readonly TrainSegment[]
  readonly utcMs: number
  readonly entryId: string
  readonly centroid: Horizontal | null
  readonly brightest: Horizontal | null
  /** Amount vaporized since entry at all altitudes and before any optical losses. */
  readonly activeMg: Inventory
  /** Intrinsic intensity in experiment units. Remaining intensities on this
   * sample are received, with inverse-square and atmospheric loss applied. */
  readonly intrinsic: number
  readonly flux: number
  readonly afterglow: number
  readonly persistent: number
  /** Deformed path length of the luminous core, unioned over branches. */
  readonly lengthKm: number
  /** Diameter about the centroid including three widths beyond core endpoints. */
  readonly extentDeg: number
  /** Flux-weighted mean absolute displacement, in meters. */
  readonly displacementM: number
  /** Root of the flux-weighted mean transverse variance, in meters. */
  readonly sigmaM: number
  /** Estimated maximum received light per square degree before lens effects. */
  readonly peakSurface: number
  readonly minHeightKm: number | null
  readonly maxHeightKm: number | null
}
