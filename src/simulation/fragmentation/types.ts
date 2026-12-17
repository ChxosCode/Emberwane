import type { Termination } from '../physics'
import type { MotionSample } from '../solutions/types'

export type FragmentMode = 'split' | 'dust' | 'erosion' | 'combined'
export type TriggerKind = 'time' | 'altitude' | 'pressure' | 'temperature' | 'heating' | 'mass'
export interface FragmentSettings {
  readonly mode: FragmentMode
  /** time s, descending altitude km, Γρv² kPa, temperature K, heating MJ/m², mass remaining % */
  readonly trigger: TriggerKind
  readonly threshold: number
  /** Fraction of solid mass at trigger available for transfer, (0,1]. */
  readonly fraction: number
  /** Count of equal macroscopic pieces, excluding a possible leading remnant. */
  readonly count: number
  /** In combined mode this fraction of the transferable mass is reserved for erosion. */
  readonly dustFraction: number
  readonly minDiameterUm: number
  readonly maxDiameterUm: number
  /** dN/dm ∝ m^−index */
  readonly index: number
  readonly bins: number
  /** Maximum number of release batches. */
  readonly batches: number
  /** Erosion coefficient kg/MJ, multiplying drag power. */
  readonly erosion: number
}

export type BranchKind = 'parent' | 'remnant' | 'fragment' | 'grain'
export type BranchEnd = Termination | 'split' | 'release'
export interface BranchInfo {
  readonly id: string
  readonly parentId: string | null
  readonly kind: BranchKind
  readonly multiplicity: number
  readonly densityKgM3: number
  readonly termination: BranchEnd
}
export interface PhysicalBranch extends BranchInfo {
  /** Unweighted 10-column diagnostic steps. Time and distance measured from entry.
   * Last field is optical joules relative to this branch's birth. */
  readonly knots: Float64Array<ArrayBuffer>
}
export interface FragmentEvent {
  readonly kind: 'split' | 'dust' | 'erosion'
  readonly elapsedS: number
  readonly altitudeM: number
  readonly pressurePa: number
  readonly parentId: string
  readonly releasedKg: number
}
export interface SystemBudget {
  readonly initialKg: number
  readonly vaporizedKg: number
  readonly residualKg: number
  readonly initialJ: number
  readonly residualJ: number
  readonly opticalJ: number
  readonly thermalResidualJ: number
}
export interface PhysicalSystem {
  readonly branches: readonly PhysicalBranch[]
  readonly events: readonly FragmentEvent[]
  readonly budget: SystemBudget
}
export interface FlightBranch extends BranchInfo {
  readonly startMs: number
  readonly endMs: number
  readonly peakMs: number
  /** Already includes multiplicity and is null outside the owned interval. */
  sampleMotion(utcMs: number): MotionSample | null
}
export interface FlightSystem {
  readonly settings: FragmentSettings
  readonly branches: readonly FlightBranch[]
  readonly events: readonly FragmentEvent[]
  readonly budget: SystemBudget
}
