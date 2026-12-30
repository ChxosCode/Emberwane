import { landscapes, type LandscapeDefinition } from '../landscapes/registry'
import { arrivalGeneratorVersion } from '../simulation/arrivals'
import { emissionVersion } from '../simulation/emission'
import { STRUCTURE_VERSION } from '../simulation/fragmentation/settings'
import { profileKey } from '../simulation/materials'
import {
  initialChoices,
  modelReason,
  resolveDefaults,
  showerRegistry,
  showerKey,
  type ShowerDefinition,
  type ShowerModel,
} from '../simulation/showers'
import type { ScenarioCompatibility, ScenarioIssue, ScenarioSky, ScenarioValues } from './types'

/** Trusted application dependencies, never supplied by a portable scenario. */
export interface ScenarioCatalog {
  readonly showers: typeof showerRegistry
  readonly landscapes: typeof landscapes
  readonly sharedScience: number
  readonly flightModels: Readonly<Record<ShowerModel, number>>
}

export const currentCatalog: ScenarioCatalog = Object.freeze({
  showers: showerRegistry,
  landscapes,
  // Advance for changes to common calculations such as ephemerides and detection.
  sharedScience: 1,
  // Solver changes are independent of shower calibration and of other solvers.
  flightModels: Object.freeze({ empirical: 1, classical: 1, thermal: 1 }),
})

export function checkShower(sky: ScenarioSky, catalog: ScenarioCatalog, issues: ScenarioIssue[]) {
  const { id, version } = sky.shower
  const shower = catalog.showers.list.find((s) => s.id === id && s.version === version)
  if (!shower) {
    const known = catalog.showers.list.some((s) => s.id === id)
    issues.push(
      known
        ? {
            path: 'sky.shower.version',
            code: 'incompatible-revision',
            message: 'This arrival revision is unavailable for the selected shower.',
          }
        : { path: 'sky.shower.id', code: 'unknown-resource', message: 'Unknown meteor shower.' },
    )
    return
  }
  const reason = modelReason(shower, sky.model)
  if (reason) issues.push({ path: 'sky.model', code: 'unsupported-choice', message: reason })
  if (!shower.massThresholds.includes(sky.minimumMg))
    issues.push({
      path: 'sky.minimumMg',
      code: 'unsupported-choice',
      message: 'Choose a mass cut in mg from ' + shower.massThresholds.join(', ') + '.',
    })
  const defaults = initialChoices(shower)
  for (const key of ['profile', 'structure'] as const) {
    if (sky[key] === 'population' && defaults[key] !== 'population')
      issues.push({
        path: 'sky.' + key,
        code: 'unsupported-choice',
        message: 'This shower does not declare population defaults for this choice.',
      })
  }
  return shower
}

// Use configured inputs, never a list of every installed solver or the temporary
// state of the renderer. Fast playback may have suspended the chosen model.
export function dependencies(
  { sky, presentation }: ScenarioValues,
  shower: ShowerDefinition,
  landscape: LandscapeDefinition,
  catalog: ScenarioCatalog,
): ScenarioCompatibility {
  const numerical = sky.model !== 'empirical'
  const choices = numerical
    ? shower.populations.map((p) => resolveDefaults(shower, p.id, sky.profile, sky.structure))
    : []
  const profiles = new Set(choices.map((c) => profileKey(c.profile)))
  const generator =
    // The seasonal rule and both scientific revisions belong to the saved
    // observation even when it opens in a quiet interval.
    sky.exploration?.activity === 'seasonal'
      ? [
          arrivalGeneratorVersion(),
          'seasonal1',
          ...catalog.showers.list
            .filter((item) => item.id === 'PER' || item.id === 'GEM')
            .map(showerKey)
            .sort(),
        ].join(':')
      : arrivalGeneratorVersion()
  return Object.freeze({
    generator: sky.meteorControls ? generator + ':adjustments1' : generator,
    calibrationVersion: shower.calibrationVersion,
    obstructionRevision: landscape.obstructionRevision,
    sharedScience: catalog.sharedScience,
    flightModel: sky.model + '.' + catalog.flightModels[sky.model],
    material: numerical ? [...profiles].sort().join(',') : null,
    breakup:
      sky.model === 'thermal' && choices.some((c) => c.structure !== 'intact')
        ? STRUCTURE_VERSION
        : null,
    emission: presentation.spectral ? emissionVersion : null,
  })
}

const names: Record<keyof ScenarioCompatibility, string> = {
  generator: 'Arrival generator',
  calibrationVersion: 'Shower calibration',
  obstructionRevision: 'Landscape horizon',
  sharedScience: 'Shared simulation',
  flightModel: 'Flight model',
  material: 'Material profile',
  breakup: 'Breakup model',
  emission: 'Spectral emission',
}

export function checkDependencies(
  saved: ScenarioCompatibility,
  current: ScenarioCompatibility,
  issues: ScenarioIssue[],
) {
  for (const key of Object.keys(current) as (keyof ScenarioCompatibility)[]) {
    if (saved[key] === current[key]) continue
    const required = saved[key] ?? 'inactive'
    const available = current[key] ?? 'inactive'
    issues.push({
      path: 'compatibility.' + key,
      code: 'incompatible-revision',
      message: `${names[key]} differs. Saved ${required}, available ${available}.`,
    })
  }
}
