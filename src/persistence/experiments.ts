import type { Horizontal } from '../astronomy/frames'
import type { SolutionRestore } from '../observer/useSolutions'
import type { AppearanceSettings } from '../simulation/appearance'
import { validateComposition } from '../simulation/composition/profiles'
import type { CompositionSettings } from '../simulation/composition/types'
import type { EmissionSettings } from '../simulation/emission'
import { triggerLabels } from '../simulation/fragmentation/settings'
import type { FragmentSettings } from '../simulation/fragmentation/types'
import { experimentLimits } from '../simulation/solutions/experiment'
import type { Experiment } from '../simulation/solutions/types'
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

const trial = record<Experiment>({
  massMg: range(...experimentLimits.massMg),
  speedKmS: range(...experimentLimits.speedKmS),
  densityKgM3: range(...experimentLimits.densityKgM3),
  heatMJkg: range(...experimentLimits.heatMJkg),
  efficiencyPercent: range(...experimentLimits.efficiencyPercent),
})

// The editor deliberately has smaller bin and batch limits than the solver.
const fragments = record<FragmentSettings>({
  mode: oneOf('split', 'dust', 'erosion', 'combined'),
  trigger: oneOf(...(Object.keys(triggerLabels) as (keyof typeof triggerLabels)[])),
  threshold: range(0, 1e6),
  fraction: range(0.0001, 1),
  count: range(1, 64, true),
  dustFraction: range(0, 1),
  minDiameterUm: range(1, 1000),
  maxDiameterUm: range(1, 1000),
  index: range(0.1, 4),
  bins: range(1, 16, true),
  batches: range(1, 8, true),
  erosion: range(0, 100),
})
const breakup: Reader<FragmentSettings> = (value, path) => {
  const settings = fragments(value, path)
  if (settings.threshold > triggerLabels[settings.trigger].max) invalid(path + '.threshold')
  if (settings.minDiameterUm > settings.maxDiameterUm) invalid(path + '.minDiameterUm')
  return settings
}

const thermal = record({ camo: flag, shell: flag })
export const previous = record<SolutionRestore['previous']>({
  thermal: nullable(thermal),
  trial: nullable(record({ experiment: trial, breakup: nullable(breakup) })),
})

const unit = range(0, 1)
function inventory(reader: Reader<number>) {
  return record({ sodium: reader, magnesium: reader, iron: reader, other: reader })
}
const material = record<CompositionSettings>({
  fractions: inventory(unit),
  preferences: inventory(range(0.5, 6)),
})
const composition: Reader<CompositionSettings> = (value, path) => {
  const settings = material(value, path)
  try {
    return validateComposition(settings)
  } catch {
    return invalid(path + '.fractions', 'Elemental mass fractions must sum to one.')
  }
}

const appearance = record<AppearanceSettings>({
  optics: oneOf('refined', 'reference'),
  corePx: range(0.45, 2),
  envelope: range(0, 0.45),
  glare: range(0, 0.25),
  trainGlare: optional(range(0, 0.25)),
  exposure: record({
    shutterMs: range(0, 180),
    taper: flag,
    wake: range(0, 0.6),
    decayMs: range(5, 100),
    tracking: flag,
  }),
  illumination: record({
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
  compositionSettings: composition,
  emissionSettings: record<EmissionSettings>({
    sodium: range(0, 2),
    iron: range(0, 2),
    lines: unit,
    evolution: flag,
  }),
  appearanceA: appearance,
  appearanceB: appearance,
  pinnedProbe: probe,
}
