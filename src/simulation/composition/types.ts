import type { BranchInfo } from '../fragmentation/types'
import type { FlightSolution } from '../solutions'

export const elements = ['sodium', 'magnesium', 'iron', 'other'] as const
export type Element = (typeof elements)[number]
export type Inventory = Readonly<Record<Element, number>>

export interface CompositionSettings {
  /** Bulk mass fractions at entry, including the untracked balance. */
  readonly fractions: Inventory
  /** Positive relative release weights. Only their ratios matter. */
  readonly preferences: Inventory
}

export interface CompositionSample {
  /** Current solid mass. Event totals include residuals of finished tracks. */
  readonly solidMg: Inventory
  /** Cumulative evaporation since entry (or since birth for one track). */
  readonly releasedMg: Inventory
  readonly rateMgS: Inventory
}

export interface CompositionEmission {
  readonly rateMgS: Inventory
  readonly speedKmS: number
  readonly dissipationKW: number
  readonly opticalW: number
}

/** All masses, rates, and powers include the group multiplicity exactly once. */
export interface CompositionBranch extends Omit<BranchInfo, 'densityKgM3'> {
  readonly startMs: number
  readonly endMs: number
  readonly initialMg: Inventory
  /** Remaining solids handed off at a transfer, or residual solids at a cutoff. */
  readonly terminalMg: Inventory
  readonly vaporizedMg: Inventory
  sample(utcMs: number): CompositionSample | null
  emission(utcMs: number): CompositionEmission | null
}

export interface CompositionModel {
  readonly solution: FlightSolution
  readonly entryId: string
  readonly settings: CompositionSettings
  readonly initialMg: Inventory
  readonly branches: readonly CompositionBranch[]
  readonly budget: { readonly vaporizedMg: Inventory; readonly residualMg: Inventory }
  /** An omitted or empty branch ID samples every component at one instant. */
  sample(utcMs: number, branchId?: string): CompositionSample | null
}
