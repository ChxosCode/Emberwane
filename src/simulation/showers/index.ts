import type { Entry } from '../arrivals'
import { geminidDefinition } from './geminids'
import { perseidNumericalDefinition } from './perseidNumerical'
import { prepareShower } from './prepare'
import type {
  ProfileChoice,
  StructureChoice,
  ShowerDefinition,
  ShowerModel,
  ShowerPopulation,
} from './types'

export type * from './types'
export { prepareShower, peakDateUtc, streamMetrics } from './prepare'

/** Setup fields address a catalog choice, independent of the live population. */
export function catalogShowerKey(shower: ShowerDefinition) {
  return [shower.id, shower.version, shower.calibrationVersion].join('.')
}

/** This key identifies model results. Event generation deliberately ignores calibrationVersion. */
export function showerKey(shower: ShowerDefinition) {
  const base = catalogShowerKey(shower)
  const changes = shower.meteorControls
  return changes && (changes.activity !== 100 || changes.fireballs !== 0)
    ? base + '.adjusted1.' + changes.activity + '.' + changes.fireballs
    : base
}

export function createShowerRegistry(definitions: readonly ShowerDefinition[]) {
  const catalog = new Map<string, ShowerDefinition>()
  for (const item of definitions) {
    const key = item.id + '.' + item.version
    if (catalog.has(key)) throw new RangeError('Duplicate shower definition: ' + key)
    catalog.set(key, prepareShower(item))
  }
  return Object.freeze({
    list: Object.freeze([...catalog.values()]),
    get(id: string, version: number) {
      const item = catalog.get(id + '.' + version)
      if (!item) throw new RangeError('Unknown shower version: ' + id + '.' + version)
      return item
    },
  })
}
export const showerRegistry = createShowerRegistry([geminidDefinition, perseidNumericalDefinition])
export const geminidShower = showerRegistry.get('GEM', 1)
export const perseidShower = showerRegistry.get('PER', 1)

function population(shower: ShowerDefinition, id: string) {
  const p = shower.populations.find((p) => p.id === id)
  if (!p) throw new RangeError('Unknown population ' + id + ' in ' + shower.name)
  return p
}

export function assertEntryShower(shower: ShowerDefinition, entry: Entry) {
  if (entry.showerId !== shower.id || entry.showerVersion !== shower.version)
    throw new RangeError('Meteor belongs to another shower or version')
  return population(shower, entry.populationId)
}

export function empiricalCalibration(shower: ShowerDefinition, id: string) {
  const override = population(shower, id).models?.empirical
  return override === undefined ? shower.models.empirical : override
}

export function modelReason(
  shower: ShowerDefinition,
  model: ShowerModel,
  populationId?: string,
): string | null {
  function unavailable(p: ShowerPopulation) {
    return !(p.models?.[model] === undefined ? shower.models[model] : p.models[model])
  }
  const missing = populationId
    ? unavailable(population(shower, populationId))
      ? populationId
      : null
    : shower.populations.find(unavailable)?.id
  if (!missing) return null
  const subject = shower.populations.length > 1 ? shower.name + ' (' + missing + ')' : shower.name
  return model === 'empirical'
    ? 'No empirical calibration for ' + subject + '.'
    : 'The ' + model + ' model is unsupported for ' + subject + '.'
}

export function initialChoices(shower: ShowerDefinition): {
  profile: ProfileChoice
  structure: StructureChoice
} {
  return {
    profile: shower.populations.some((p) => p.defaults?.profile)
      ? 'population'
      : shower.defaults.profile,
    structure: shower.populations.some((p) => p.defaults?.structure)
      ? 'population'
      : shower.defaults.structure,
  }
}

export function resolveDefaults(
  shower: ShowerDefinition,
  id: string,
  profile: ProfileChoice = 'population',
  structure: StructureChoice = 'population',
) {
  const overrides = population(shower, id).defaults
  return {
    ...shower.defaults,
    ...overrides,
    profile: profile === 'population' ? (overrides?.profile ?? shower.defaults.profile) : profile,
    structure:
      structure === 'population' ? (overrides?.structure ?? shower.defaults.structure) : structure,
  }
}
