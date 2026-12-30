import type { Horizontal } from '../astronomy/frames'
import { landscapes, type LandscapeId } from '../landscapes/registry'
import type { ElementMetric } from '../observer/elementPlot'
import type { FlashMetric } from '../observer/flashPlot'
import { minimumSpanMs } from '../observer/flightZoomLimits'
import type { Metric } from '../observer/plot'
import type { FlightStep } from '../observer/timelineSteps'
import type { AppearanceSlot, AppearanceTab, IlluminationTab } from '../observer/useAppearance'
import type { EmissionTab, InspectorPanel } from '../observer/useFlightInspection'
import type { SolutionRestore } from '../observer/useSolutions'
import type { View } from '../observer/view'
import { currentCatalog, type Scenario } from '../scenarios'
import { appearanceVersion, defaultAppearance } from '../simulation/appearance'
import { compositionProfiles, compositionVersion } from '../simulation/composition/profiles'
import { emissionProfiles, emissionVersion } from '../simulation/emission'
import { LIGHT_HISTORY_MS } from '../simulation/flights/shutter'
import { STRUCTURE_VERSION } from '../simulation/fragmentation/settings'
import { profileKey } from '../simulation/materials'
import { referenceLimits } from '../simulation/physics/propagate'
import {
  modelReason,
  resolveDefaults,
  showerRegistry,
  type ShowerModel,
} from '../simulation/showers'
import type { Conditions } from '../simulation/visibility/environment'
import { experimentFields, previous, probe, type ExperimentInputs } from './experiments'
import { illuminationVersion } from './flightVersions'
import {
  finite,
  flag,
  identifier,
  incompatible,
  invalid,
  meteor,
  nullable,
  oneOf,
  optional,
  range,
  record,
  text,
  view,
  type MeteorRef,
  type Reader,
} from './workspaceReader'

interface FlightInputs extends SolutionRestore, ExperimentInputs {
  readonly guided?: boolean
  readonly entry: MeteorRef
  readonly skyPeakMs: number | null
  readonly baseline: ExperimentInputs
  readonly utcMs: number
  readonly view: Readonly<View>
  readonly rate: number
  readonly step: FlightStep
  readonly compare: boolean
  readonly paths: boolean
  readonly enhanced: boolean
  readonly showComponents: boolean
  readonly follow: boolean
  readonly loop: boolean
  readonly componentId: string
  readonly tracking: 'leader' | 'remnant' | 'centroid'
  readonly conditions: Readonly<Conditions>
  readonly landscapeId: LandscapeId
  readonly panel: InspectorPanel
  readonly folded: boolean
  readonly appearanceSlot: AppearanceSlot
  readonly appearanceTab: AppearanceTab
  readonly emissionTab: EmissionTab
  readonly illuminationTab: IlluminationTab
  readonly graphProbe: Horizontal | null
  readonly metric: Metric
  readonly flashMetric: FlashMetric | null
  readonly elementMetric: ElementMetric | null
  readonly graphRange: { readonly fromMs: number; readonly toMs: number } | null
}

export interface FlightState extends FlightInputs {
  readonly compatibility: ReturnType<typeof flightCompatibility>
}

function edited<T extends object>(value: T, original: T) {
  return (Object.keys(original) as (keyof T)[]).some((key) => value[key] !== original[key])
}

// A private model can differ from the generated shower. Include dependencies
// of the selected comparison, trial and saved studies. Opportunistic prefetch
// of an unselected default Thermal solve does not turn it into required work.
export function flightCompatibility(scenario: Scenario, state: FlightInputs, needsThermal = false) {
  const { sky } = scenario
  const authored = scenario.meteors?.find((m) => m.id === state.entry.id)
  const shower = showerRegistry.get(state.entry.showerId, state.entry.showerVersion)
  const population = state.entry.populationId
  const { profile, structure, composition, emission } = resolveDefaults(
    shower,
    population,
    authored?.profile ?? sky.profile,
    authored ? 'intact' : sky.structure,
  )
  const uses = (model: ShowerModel) =>
    state.model === model || (state.compare && !modelReason(shower, model, population))
  const inputs = [state, state.baseline]
  const lighting = !!(
    state.flashMetric ||
    inputs.some(
      (i) =>
        i.pinnedProbe ||
        [i.appearanceA, i.appearanceB].some(
          (look) =>
            edited(look.illumination, defaultAppearance.illumination) ||
            edited(look.surface, defaultAppearance.surface),
        ),
    )
  )
  // A user can switch back to broadband or turn off lighting after editing
  // either recipe. These inputs are still part of the private investigation.
  const original = compositionProfiles[composition]
  const materialLight =
    !!state.elementMetric ||
    inputs.some(
      (i) =>
        i.useMaterial ||
        edited(i.compositionSettings.fractions, original.fractions) ||
        edited(i.compositionSettings.preferences, original.preferences),
    )
  const thermal = !!(
    needsThermal ||
    uses('thermal') ||
    lighting ||
    materialLight ||
    state.previous.thermal?.camo ||
    state.previous.thermal?.shell ||
    inputs.some((i) => i.trial || i.settings.camo || i.settings.shell)
  )
  const breakup =
    thermal &&
    (structure !== 'intact' || inputs.some((i) => i.breakup) || !!state.previous.trial?.breakup)
  const spectral =
    materialLight ||
    inputs.some((i) => i.spectral || edited(i.emissionSettings, emissionProfiles[emission]))
  const { flightModels } = currentCatalog
  return Object.freeze({
    empirical: uses('empirical') ? flightModels.empirical : null,
    classical: uses('classical') ? flightModels.classical : null,
    thermal: thermal ? flightModels.thermal : null,
    material:
      thermal || uses('classical') || state.panel === 'material' ? profileKey(profile) : null,
    breakup: breakup ? STRUCTURE_VERSION : null,
    composition: thermal ? compositionVersion : null,
    emission: spectral || thermal ? emissionVersion : null,
    appearance: appearanceVersion,
    illumination: lighting ? illuminationVersion : null,
    obstruction: landscapes[state.landscapeId].obstructionRevision,
  })
}

const version = range(1, Number.MAX_SAFE_INTEGER, true)
const compatibility = record({
  empirical: nullable(version),
  classical: nullable(version),
  thermal: nullable(version),
  material: nullable(identifier),
  breakup: nullable(identifier),
  composition: nullable(version),
  emission: nullable(version),
  appearance: version,
  illumination: nullable(version),
  obstruction: version,
})

const conditions = record<Conditions>({
  skyMag: range(16, 22),
  extinction: range(0.05, 0.8),
  moonlight: flag,
  sunlight: flag,
  sensitivity: range(-2, 2),
  limit: nullable(range(-5, 8)),
  azimuthDeg: range(0, 359, true),
  observerSeed: range(0, 0xffffffff, true),
})

// Keep study plotting and rendering modules out of the storage chunk.
const flightControls = {
  guided: optional(flag),
  ...experimentFields,
  previous,
  baseline: record<ExperimentInputs>(experimentFields),
  model: oneOf('empirical', 'classical', 'thermal', 'experiment'),
  skyPeakMs: nullable(finite),
  utcMs: finite,
  view: view(),
  rate: oneOf(0.01, 0.05, 0.1, 0.25, 0.5, 1),
  step: oneOf(1, 10, 100),
  compare: flag,
  paths: flag,
  enhanced: flag,
  showComponents: flag,
  follow: flag,
  loop: flag,
  componentId: text,
  tracking: oneOf('leader', 'remnant', 'centroid'),
  conditions,
  landscapeId: oneOf(...(Object.keys(landscapes) as LandscapeId[])),
  panel: nullable(
    oneOf(
      'flight',
      'observation',
      'summary',
      'conditions',
      'experiment',
      'breakup',
      'emission',
      'appearance',
      'after',
      'illumination',
      'info',
      'material',
      'entry',
    ),
  ),
  folded: flag,
  appearanceSlot: oneOf('A', 'B'),
  appearanceTab: oneOf('exposure', 'optics', 'inspect'),
  emissionTab: oneOf('spectrum', 'composition', 'evolution'),
  illuminationTab: oneOf('sky', 'landscape', 'surface'),
  graphProbe: probe,
  metric: oneOf(
    'power',
    'absolute',
    'received',
    'efficiency',
    'height',
    'velocity',
    'deceleration',
    'lag',
    'angular',
    'mass',
    'diameter',
    'massLoss',
    'temperature',
    'core',
    'dissipation',
    'density',
    'pressure',
    'range',
    'separation',
    'vaporized',
  ),
  flashMetric: nullable(
    oneOf(
      'scattered',
      'normalLux',
      'horizontalLux',
      'surfaceDirect',
      'surfaceSky',
      'surfaceAdded',
      'surfaceTotal',
      'surfaceReflected',
    ),
  ),
  elementMetric: nullable(oneOf('fraction', 'solid', 'released', 'rate', 'signal', 'ratios')),
  graphRange: nullable(record({ fromMs: finite, toMs: finite })),
}

export function flight(
  scenario: Scenario,
  needsThermal = false,
  crossing = meteor(scenario),
): Reader<FlightState> {
  const parse = record<FlightInputs & { compatibility: ReturnType<typeof compatibility> }>({
    ...flightControls,
    entry: crossing,
    compatibility,
  })
  return (value, path) => {
    const state = parse(value, path)
    const { entry, model, utcMs, skyPeakMs, graphRange, componentId } = state
    if (
      (!state.trial && (model === 'experiment' || state.breakup || state.previous.trial)) ||
      (!state.baseline.trial && state.baseline.breakup)
    )
      invalid(path + '.trial', 'A trial must accompany experimental settings.')
    if (state.elementMetric && state.flashMetric) invalid(path + '.elementMetric')
    if (
      componentId &&
      (!componentId.startsWith(entry.id + '/') ||
        !/^(body|fragment|remnant\/\d+|dust\/\d+\/\d+)$/.test(
          componentId.slice(entry.id.length + 1),
        ))
    )
      invalid(path + '.componentId')

    // Full intervals depend on a fresh physical solution. Bound the input
    // before reconstruction, never treating the old peak as a solution.
    const end = entry.utcMs + referenceLimits.maxTimeS * 1000
    if (skyPeakMs !== null && (skyPeakMs < entry.utcMs || skyPeakMs > end))
      invalid(path + '.skyPeakMs')
    if (utcMs < entry.utcMs || utcMs > end + LIGHT_HISTORY_MS) invalid(path + '.utcMs')
    if (
      graphRange &&
      (graphRange.fromMs < entry.utcMs ||
        graphRange.toMs > end + LIGHT_HISTORY_MS ||
        graphRange.toMs - graphRange.fromMs < minimumSpanMs - 0.001)
    )
      invalid(path + '.graphRange')

    const expected = flightCompatibility(scenario, state, needsThermal)
    const shower = showerRegistry.get(entry.showerId, entry.showerVersion)
    for (const model of ['empirical', 'classical', 'thermal'] as const) {
      if (expected[model] !== null && modelReason(shower, model, entry.populationId))
        incompatible(path + '.model', 'Unsupported model for this meteor.')
    }
    for (const key of Object.keys(expected) as (keyof typeof expected)[]) {
      if (state.compatibility[key] !== expected[key]) incompatible(path + '.compatibility.' + key)
    }
    return Object.freeze({ ...state, compatibility: expected })
  }
}
