import type { Horizontal } from '../astronomy/frames'
import type { SolutionRestore } from '../observer/useSolutions'
import type { AppearanceSettings } from '../simulation/appearance'
import type { Reader as Parameter } from '../scenarios/fields'
import type { ScenarioIssue } from '../scenarios/types'
import * as parameters from '../scenarios/meteors/parameters'
import type { CompositionSettings } from '../simulation/composition/types'
import type { EmissionSettings } from '../simulation/emission'
import { materials } from '../simulation/surfaces/materials'
import {
  flag,
  invalid,
  nullable,
  oneOf,
  optional,
  range,
  record,
  type Reader,
} from './workspaceReader'

// Public events and private experiments share the same physical editor limits.
// Keep workspace failure reporting and the enclosing private record separate.
function parameter<T>(reader: Parameter<T>): Reader<T> {
  return (value, path) => {
    const issues: ScenarioIssue[] = []
    const result = reader(value, path, issues)
    if (result === undefined) return invalid(issues[0]?.path ?? path, issues[0]?.message)
    return result
  }
}

const trial = parameter(parameters.trial)
const breakup = parameter(parameters.breakup)
const thermal = record({ camo: flag, shell: flag })
export const previous = record<SolutionRestore['previous']>({
  thermal: nullable(thermal),
  trial: nullable(record({ experiment: trial, breakup: nullable(breakup) })),
})

const unit = range(0, 1)
const appearance = record<AppearanceSettings>({
  optics: parameter(parameters.opticalFields.optics),
  corePx: parameter(parameters.opticalFields.corePx),
  envelope: parameter(parameters.opticalFields.envelope),
  glare: parameter(parameters.opticalFields.glare),
  trainGlare: optional(range(0, 0.25)),
  exposure: record({
    shutterMs: range(0, 180),
    taper: flag,
    wake: range(0, 0.6),
    decayMs: range(5, 100),
    tracking: flag,
  }),
  illumination: record<AppearanceSettings['illumination']>({
    localAir: optional(flag),
    mode: oneOf('off', 'physical', 'inspect'),
    aerosolShare: unit,
    directionality: range(0, 0.85),
    scaleHeightKm: range(0.5, 3),
    visualOffsetMag: range(-2, 2),
    gain: oneOf(10, 100, 1000, 10000),
  }),
  surface: record({
    mode: oneOf('sky', 'both', 'direct', 'scattered'),
    material: oneOf(...(Object.keys(materials) as (keyof typeof materials)[])),
    reflectance: unit,
    tiltDeg: range(0, 90),
    azimuthDeg: range(0, 359),
    skyExposure: unit,
  }),
})
export const probe = nullable(
  record<Horizontal>({
    azimuthDeg: (v, p) => {
      const angle = range(0, 360)(v, p)
      return angle < 360 ? angle : invalid(p)
    },
    altitudeDeg: range(0, 90),
  }),
)

/** Original inputs are reconstructible from the immutable entry and material
 * profile. Only overrides enter the trial editor's narrower range. A guided
 * baseline can itself contain a trial, separate from the requested inputs. */
export interface ExperimentInputs extends Pick<SolutionRestore, 'settings' | 'trial' | 'breakup'> {
  readonly spectral: boolean
  readonly useMaterial: boolean
  readonly compositionSettings: CompositionSettings
  readonly emissionSettings: EmissionSettings
  readonly appearanceA: AppearanceSettings
  readonly appearanceB: AppearanceSettings
  readonly pinnedProbe: Horizontal | null
}
export const experimentFields = {
  settings: thermal,
  trial: nullable(trial),
  breakup: nullable(breakup),
  spectral: flag,
  useMaterial: flag,
  compositionSettings: parameter(parameters.composition),
  emissionSettings: parameter(parameters.emission),
  appearanceA: appearance,
  appearanceB: appearance,
  pinnedProbe: probe,
}
