import type { Shower, Population } from '../arrivals/profile'
import type { CompositionProfileId } from '../composition/profiles'
import type { EmissionProfileId } from '../emission'
import type { Structure } from '../fragmentation/settings'
import type { MaterialProfileId } from '../materials'

export type ShowerModel = 'empirical' | 'classical' | 'thermal'
export type ProfileChoice = MaterialProfileId | 'population'
export type StructureChoice = Structure | 'population'

export interface ModelSupport {
  readonly confidence: 'observational' | 'experimental' | 'synthetic'
  readonly description: string
  readonly massMg: readonly [min: number, max: number]
  readonly geocentricKmS: readonly [min: number, max: number]
}

export interface EmpiricalCalibration extends ModelSupport {
  readonly anchors: readonly (readonly [
    magnitude: number,
    beginKm: number,
    endKm: number,
    peakFraction: number,
    endScatterKm: number,
  ])[]
  /** Optional residuals at the same magnitudes, replacing the three pooled values. */
  readonly anchorScatter?: readonly (readonly [
    beginSigmaKm: number,
    peakSigma: number,
    endCorrelation: number,
  ])[]
  /** Width of the smooth transition to maxHeightKm. Omit for the original hard cap. */
  readonly onsetRolloffKm?: number
  readonly minHeightKm: number
  readonly minBeginKm: number
  readonly maxHeightKm: number
  readonly maxFlightKm: number
  readonly magnitudeSigma: number
  readonly magnitudeIntercept: number
  readonly speedCoefficient: number
  readonly massCoefficient: number
  readonly slantReferenceDeg: number
  readonly minAngleDeg: number
  readonly beginSlopeKm: number
  readonly endSlopeKm: number
  readonly beginSigmaKm: number
  readonly endCorrelation: number
  readonly peakSlope: number
  readonly peakSigma: number
}

export interface ModelSupportMap {
  readonly empirical: EmpiricalCalibration | null
  readonly classical: ModelSupport | null
  readonly thermal: ModelSupport | null
}

export interface PopulationDefaults {
  readonly profile: MaterialProfileId
  readonly structure: Structure
  readonly emission: EmissionProfileId
  readonly composition: CompositionProfileId
}

export interface ShowerPopulation extends Population {
  readonly defaults?: Partial<PopulationDefaults>
  /** Omitted models inherit. An explicit null disables a model for this population. */
  readonly models?: Partial<ModelSupportMap>
}

export interface ShowerDefinition extends Shower {
  readonly singular: string
  readonly classification: 'annual' | 'synthetic'
  readonly parentBody?: string
  readonly nominalZhr?: number
  readonly calibrationVersion: number
  readonly primaryPopulationId: string
  readonly populations: readonly ShowerPopulation[]
  readonly defaults: PopulationDefaults & {
    readonly model: ShowerModel
    readonly minimumMg: number
  }
  readonly massThresholds: readonly number[]
  readonly models: ModelSupportMap
  readonly guide: {
    readonly constellation: string
    readonly stars: readonly number[]
    readonly streamLabel: string
    readonly calendarLabel: string
    readonly peakLabel?: string
    /** Typical annual dates and rounded catalog values for the observation setup. */
    readonly seasonLabel?: string
    readonly peakDatesLabel?: string
    readonly speedKmS?: number
    readonly radiantRegion?: string
    readonly chicagoUtcMs?: number
    /** Unwrapped J2000 solar longitude, right ascension and declination, in degrees. */
    readonly calendar?: readonly (readonly [longitudeDeg: number, raDeg: number, decDeg: number])[]
  }
  readonly source: {
    readonly label: string
    readonly url?: string
    readonly license?: { readonly label: string; readonly url: string }
    readonly limitations: string
    readonly references: readonly string[]
  }
}
