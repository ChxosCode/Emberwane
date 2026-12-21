import { validateComposition } from '../../simulation/composition/profiles'
import type { CompositionSettings } from '../../simulation/composition/types'
import type { EmissionSettings } from '../../simulation/emission'
import { triggerLabels } from '../../simulation/fragmentation/settings'
import type { FragmentSettings } from '../../simulation/fragmentation/types'
import { experimentLimits } from '../../simulation/solutions/experiment'
import type { Experiment } from '../../simulation/solutions/types'
import { record, range, keys, choice, flag, problem, type Reader } from '../fields'

export const trial = record<Experiment>({
  massMg: range(...experimentLimits.massMg),
  speedKmS: range(...experimentLimits.speedKmS),
  densityKgM3: range(...experimentLimits.densityKgM3),
  heatMJkg: range(...experimentLimits.heatMJkg),
  efficiencyPercent: range(...experimentLimits.efficiencyPercent),
})

// The editor deliberately has smaller bin and batch limits than the solver.
const fragments = record<FragmentSettings>({
  mode: choice('split', 'dust', 'erosion', 'combined'),
  trigger: choice(...keys(triggerLabels)),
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
export const breakup: Reader<FragmentSettings> = (value, path, issues) => {
  const settings = fragments(value, path, issues)
  if (!settings) return
  if (settings.threshold > triggerLabels[settings.trigger].max)
    return problem(issues, path + '.threshold', 'Threshold exceeds the selected trigger limit.')
  if (settings.minDiameterUm > settings.maxDiameterUm)
    return problem(issues, path + '.minDiameterUm', 'Minimum diameter exceeds maximum diameter.')
  return settings
}

const unit = range(0, 1)
function inventory(reader: Reader<number>) {
  return record({ sodium: reader, magnesium: reader, iron: reader, other: reader })
}
const material = record<CompositionSettings>({
  fractions: inventory(unit),
  preferences: inventory(range(0.5, 6)),
})
export const composition: Reader<CompositionSettings> = (value, path, issues) => {
  const settings = material(value, path, issues)
  if (!settings) return
  try {
    return validateComposition(settings)
  } catch {
    return problem(issues, path + '.fractions', 'Elemental mass fractions must sum to one.')
  }
}

export const opticalFields = {
  optics: choice('refined', 'reference'),
  corePx: range(0.45, 2),
  envelope: range(0, 0.45),
  glare: range(0, 0.25),
}

export const spectralControls = { lines: unit, evolution: flag }
export const emission = record<EmissionSettings>({
  sodium: range(0, 2),
  iron: range(0, 2),
  ...spectralControls,
})
