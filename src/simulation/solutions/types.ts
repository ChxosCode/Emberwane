import type { FlightSystem, BranchEnd } from '../fragmentation/types'
import type { FragmentLayout } from '../fragmentation/system'
import type { Vec3 } from '../../astronomy/vector'
import type { Entry } from '../arrivals'
import type { LightSummary, Photometry } from '../photometry'
import type { Termination } from '../physics'

export type Model = 'empirical' | 'classical' | 'thermal' | 'experiment'
export interface Experiment {
  readonly massMg: number
  readonly speedKmS: number
  readonly densityKgM3: number
  readonly heatMJkg: number
  readonly efficiencyPercent: number
}

export interface MotionSample {
  /** Earth-fixed kilometers, kilometers per second and zero-magnitude units at 100 km. */
  readonly position: Vec3
  readonly velocity: Vec3
  readonly intensity: number
}

export interface FlightSample extends MotionSample {
  /** Simultaneous emitters, already weighted by multiplicity. */
  readonly components?: readonly MotionSample[]
  readonly vaporizedMg?: number
  /** Whole-event span or selected component distance behind the leader. */
  readonly separationM?: number
  readonly opticalW: number
  readonly speedKmS: number
  readonly heightKm: number
  /** Against the indefinitely extrapolated entry speed, even after the empirical flight ends. */
  readonly lagM: number
  readonly densityKgM3: number
  readonly massMg: number | null
  readonly temperatureK: number | null
  readonly coreTemperatureK: number | null
  readonly massLossMgS: number | null
  readonly decelerationKmS2: number | null
  readonly dissipationKW: number | null
  /** Fraction of mechanical loss. */
  readonly efficiency: number | null
  readonly diameterMm: number | null
  readonly extrapolated: boolean
}

/** Diagnostic-only view of one solid or representative group. Both masses
 * are accepted solver knots, even at an exclusive transfer endpoint. */
export interface AblationHistory {
  readonly initialMg: number
  readonly terminalMg: number
  sample(utcMs: number): {
    readonly massMg: number
    readonly massLossMgS: number
    readonly speedKmS: number
    readonly dissipationKW: number
    readonly opticalW: number
  } | null
}

interface SolutionData {
  readonly model: Model
  readonly entry: Entry
  readonly light: LightSummary
  readonly photometry: Photometry
  readonly termination: BranchEnd | 'extinction'
  readonly experiment: Experiment | null
  /** Bulk density, distinct from the ambient density in a sample. */
  readonly densityKgM3: number | null
  readonly extrapolated: boolean
  readonly maxTemperatureMs: number | null
  readonly maxMassLossMs: number | null
  readonly maxDecelerationMs: number | null
  readonly maxDissipationMs: number | null
  readonly evaporationMs: number | null
}

export interface FlightSolution extends SolutionData {
  readonly system?: FlightSystem & { component?(id: string): FlightSolution | null }
  readonly branchId?: string
  /** Present on intact thermal histories and individual diagnostic tracks. */
  readonly ablation?: AblationHistory
  /** All absolute UTC milliseconds. Onset bounds exposure, not visibility. */
  readonly onsetMs: number
  readonly peakMs: number
  readonly endMs: number
  readonly peakIntensity: number
  readonly peakMagnitude: number
  sample(utcMs: number): FlightSample | null
  sampleMotion(utcMs: number): MotionSample | null
}

export interface Trace extends SolutionData {
  readonly layout?: FragmentLayout
  readonly model: Exclude<Model, 'empirical'>
  readonly termination: Termination
  readonly densityKgM3: number
  readonly knots: Float64Array<ArrayBuffer>
  readonly stride: number
}

/** Population playback retains the four columns used by sampleMotion.
 * Diagnostic fields are prepared separately on selection. */
export type MotionTrace = Pick<
  Trace,
  'entry' | 'termination' | 'light' | 'photometry' | 'knots'
> & {
  readonly layout?: FragmentLayout
  readonly model: 'classical' | 'thermal'
  readonly terminalMassKg: number
  readonly materialKey: string
}

export type MotionSolution = Omit<MotionTrace, 'knots' | 'layout' | 'materialKey'> & {
  readonly system?: FlightSystem
} & Pick<
    FlightSolution,
    'onsetMs' | 'peakMs' | 'endMs' | 'peakIntensity' | 'peakMagnitude' | 'sampleMotion'
  >

export const motionStride = 4

/** Interleaved accepted RK4 states. Temperatures are omitted for classical
 * flights. Position, velocity vector and atmospheric density are derived. */
export const field = {
  seconds: 0,
  distanceM: 1,
  speedMS: 2,
  massKg: 3,
  decelerationMS2: 4,
  massLossKgS: 5,
  dissipationW: 6,
  opticalW: 7,
  temperatureK: 8,
  coreTemperatureK: 9,
} as const
