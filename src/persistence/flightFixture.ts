import { examples } from '../observer/examples'
import type { Scenario } from '../scenarios'
import { defaultAppearance, exposurePresets } from '../simulation/appearance'
import { createArrivals, entryRegion } from '../simulation/arrivals'
import { compositionProfiles } from '../simulation/composition/profiles'
import { emissionProfiles } from '../simulation/emission'
import { resolveDefaults, showerRegistry } from '../simulation/showers'
import { flightCompatibility, type FlightState } from './flight'
import type { MeteorRef } from './workspaceReader'

export function guideEntry(scenario: Scenario): MeteorRef {
  const { sky } = scenario
  const shower = showerRegistry.get(sky.shower.id, sky.shower.version)
  const { target } = sky.shower.id === 'GEM' ? examples.watch : examples.watchPerseids
  const entries = createArrivals(sky.seed, shower).between(
    target.utcMs,
    target.utcMs + 1,
    entryRegion(sky.site, 150),
  )
  const match = entries.find((entry) => entry.id === target.id)
  if (!match) throw Error('Expected a guided meteor.')
  const { id, utcMs, showerId, showerVersion, populationId } = match
  return { id, utcMs, showerId, showerVersion, populationId }
}

export function sampleFlight(
  scenario: Scenario,
  needsThermal = false,
  entry = guideEntry(scenario),
): FlightState {
  const { sky } = scenario
  const shower = showerRegistry.get(sky.shower.id, sky.shower.version)
  const defaults = resolveDefaults(shower, entry.populationId)
  const baseline = {
    settings: { camo: false, shell: false },
    trial: null,
    breakup: null,
    spectral: scenario.presentation.spectral,
    useMaterial: false,
    compositionSettings: compositionProfiles[defaults.composition],
    emissionSettings: emissionProfiles[defaults.emission],
    appearanceA: defaultAppearance,
    appearanceB: { ...defaultAppearance, exposure: exposurePresets.instant },
    pinnedProbe: null,
  }
  const state = {
    entry,
    ...baseline,
    baseline,
    model: needsThermal ? 'thermal' : sky.model,
    previous: { thermal: null, trial: null },
    skyPeakMs: null,
    utcMs: entry.utcMs + 145.625,
    view: { azimuth: 14, altitude: 55, fov: 1 },
    rate: 0.1,
    step: 10,
    compare: false,
    paths: true,
    enhanced: false,
    showComponents: false,
    follow: false,
    loop: false,
    componentId: '',
    tracking: 'leader',
    conditions: sky.conditions,
    landscapeId: sky.landscapeId,
    panel: 'experiment',
    folded: false,
    appearanceSlot: 'A',
    appearanceTab: 'exposure',
    emissionTab: 'spectrum',
    illuminationTab: 'sky',
    graphProbe: null,
    metric: 'power',
    flashMetric: null,
    elementMetric: null,
    graphRange: null,
  } as const
  return { ...state, compatibility: flightCompatibility(scenario, state, needsThermal) }
}
