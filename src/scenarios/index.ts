import { withMeteorControls } from '../simulation/arrivals/controls'
import { resolveMeteorSet } from './meteors'
import type { View } from '../observer/view'
import {
  checkDependencies,
  checkShower,
  currentCatalog,
  dependencies,
  type ScenarioCatalog,
} from './compatibility'
import { resolveOpeningTime } from './time'
import {
  scenarioFormatVersion,
  authoredScenarioVersion,
  auroraScenarioVersion,
  atmosphereScenarioVersion,
  cloudScenarioVersion,
  explorationScenarioVersion,
  meteorScenarioVersion,
  type ScenarioCompatibility,
  type ScenarioIssue,
  type ScenarioOpening,
  type ScenarioResult,
  type ScenarioValues,
} from './types'
import { readScenario, readValues } from './validation'

export * from './types'
export { resolveTime, type ScenarioTime } from './time'
export { currentCatalog, type ScenarioCatalog } from './compatibility'

/** A new opening starts paused at an explicit UTC. Never apply defaults on replay. */
export function openingAt(utcMs: number, view: Readonly<View>, rate = 1): ScenarioOpening {
  return Object.freeze({
    time: Object.freeze({ kind: 'absolute', utcMs }),
    view: Object.freeze({ ...view }),
    rate,
    autoplay: false,
  })
}

/** Construct and stamp new values. Use resolveScenario for an existing definition. */
export function createScenario(values: ScenarioValues, catalog = currentCatalog): ScenarioResult {
  const issues: ScenarioIssue[] = []
  const input = readValues(values, '', issues)
  return input ? resolve(input, catalog) : { ok: false, issues }
}

/** Validate a portable value and bind references without installing a live sky. */
export function resolveScenario(value: unknown, catalog = currentCatalog): ScenarioResult {
  const issues: ScenarioIssue[] = []
  const input = readScenario(value, '', issues)
  return input ? resolve(input, catalog, input.compatibility) : { ok: false, issues }
}

function resolve(
  values: ScenarioValues,
  catalog: ScenarioCatalog,
  saved?: ScenarioCompatibility,
): ScenarioResult {
  const issues: ScenarioIssue[] = []
  const { sky, opening } = values
  const shower = checkShower(sky, catalog, issues)
  const landscape = catalog.landscapes[sky.landscapeId]
  if (!landscape || landscape.id !== sky.landscapeId)
    issues.push({
      path: 'sky.landscapeId',
      code: 'unknown-resource',
      message: 'Landscape is unavailable.',
    })
  let openingUtcMs: number | undefined
  try {
    openingUtcMs = resolveOpeningTime(sky.epochUtcMs, opening.time)
  } catch (error) {
    if (!(error instanceof RangeError)) throw error
    issues.push({
      path: opening.time.kind === 'absolute' ? 'opening.time.utcMs' : 'opening.time.offsetMs',
      code: 'invalid',
      message: 'Opening and its surrounding observation window must fit the UTC range.',
    })
  }
  if (!shower || openingUtcMs === undefined || issues.length) return { ok: false, issues }
  let ordered = values.meteors
  if (values.meteors) {
    const collection = resolveMeteorSet(values.meteors, sky.epochUtcMs, catalog)
    if (!collection.ok) return collection
    // Use the preparation order at every boundary, including the clean baseline.
    ordered = Object.freeze(collection.value.events.map((e) => e.definition))
  }
  const compatibility = dependencies(values, shower, landscape, catalog)
  if (saved) checkDependencies(saved, compatibility, issues)
  if (issues.length) return { ok: false, issues }
  return {
    ok: true,
    scenario: Object.freeze({
      ...values,
      ...(ordered && { meteors: ordered }),
      formatVersion: sky.meteorControls
        ? meteorScenarioVersion
        : sky.exploration
          ? explorationScenarioVersion
          : values.clouds
            ? cloudScenarioVersion
            : sky.atmosphere
              ? atmosphereScenarioVersion
              : values.aurora
                ? auroraScenarioVersion
                : values.meteors
                  ? authoredScenarioVersion
                  : scenarioFormatVersion,
      compatibility,
    }),
    resolved: Object.freeze({
      shower: withMeteorControls(shower, sky.meteorControls),
      landscape,
      openingUtcMs,
    }),
  }
}
