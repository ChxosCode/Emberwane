import { appearanceVersion } from '../../simulation/appearance'
import { arrivalGeneratorVersion, createEntryLookup, type Entry } from '../../simulation/arrivals'
import { compositionVersion } from '../../simulation/composition/profiles'
import { emissionVersion } from '../../simulation/emission'
import { entryOrder } from '../../simulation/flights/discovery'
import { STRUCTURE_VERSION } from '../../simulation/fragmentation/settings'
import { profileKey } from '../../simulation/materials'
import { modelReason, type ShowerDefinition } from '../../simulation/showers'
import { experimentEntry } from '../../simulation/solutions/experiment'
import { currentCatalog, type ScenarioCatalog } from '../compatibility'
import { keys, problem } from '../fields'
import { isScenarioStart, resolveOpeningTime } from '../time'
import type { ScenarioIssue } from '../types'
import {
  type AuthoredId,
  type AuthoredMeteor,
  type MeteorCompatibility,
  type MeteorResult,
  type MeteorValues,
  type ResolvedMeteor,
} from './types'
import { definitionVersion } from './names'
import { relocateEntry } from './placement'
import { readMeteor, readMeteorValues } from './validation'

export * from './types'

function dependencies(
  m: MeteorValues,
  shower: ShowerDefinition,
  catalog: ScenarioCatalog,
): MeteorCompatibility {
  return Object.freeze({
    generator: arrivalGeneratorVersion(),
    calibrationVersion: shower.calibrationVersion,
    sharedScience: catalog.sharedScience,
    thermal: catalog.flightModels.thermal,
    material: profileKey(m.profile),
    breakup: m.breakup ? STRUCTURE_VERSION : null,
    composition: m.spectrum?.kind === 'material' ? compositionVersion : null,
    emission: m.spectrum ? emissionVersion : null,
    appearance: m.appearance ? appearanceVersion : null,
  })
}

/** Freeze the freshly generated vectors too. An editor cannot move the
 * original by mutating an incident particle or a sibling's trajectory. */
function freezeEntry(entry: Entry) {
  Object.freeze(entry.positionEcefKm)
  Object.freeze(entry.velocityEcefKmS)
  Object.freeze(entry.velocityEciKmS)
  Object.freeze(entry.radiantEci)
  return Object.freeze(entry)
}

function bind(
  values: MeteorValues,
  epochUtcMs: number,
  catalog: ScenarioCatalog,
  path: string,
  issues: ScenarioIssue[],
  saved?: AuthoredMeteor,
): ResolvedMeteor | undefined {
  const { source, id, role, time } = values
  const shower = catalog.showers.list.find(
    (s) => s.id === source.showerId && s.version === source.showerVersion,
  )
  if (!shower) {
    const known = catalog.showers.list.some((s) => s.id === source.showerId)
    return problem(
      issues,
      path + '.source.' + (known ? 'showerVersion' : 'showerId'),
      'The source shower is unavailable.',
      known ? 'incompatible-revision' : 'unknown-resource',
    )
  }
  if (!shower.populations.some((p) => p.id === source.populationId))
    return problem(
      issues,
      path + '.source.populationId',
      'Unknown source population.',
      'unknown-resource',
    )
  const reason = modelReason(shower, 'thermal', source.populationId)
  if (reason) return problem(issues, path + '.source', reason, 'unsupported-choice')

  const expected = dependencies(values, shower, catalog)
  if (saved) {
    const start = issues.length
    for (const key of keys(expected)) {
      if (expected[key] !== saved.compatibility[key])
        problem(
          issues,
          path + '.compatibility.' + key,
          'The authored meteor requires a different simulation revision.',
          'incompatible-revision',
        )
    }
    if (start !== issues.length) return
  }

  if (!isScenarioStart(epochUtcMs))
    return problem(issues, 'sky.epochUtcMs', 'Invalid scenario start.')
  if (!Number.isSafeInteger(source.utcMs))
    return problem(issues, path + '.source.utcMs', 'Expected a whole millisecond crossing.')
  const absolute = time.kind === 'absolute'
  const timePath = path + (absolute ? '.time.utcMs' : '.time.offsetMs')
  if (!Number.isSafeInteger(absolute ? time.utcMs : time.offsetMs))
    return problem(issues, timePath, 'Schedule the entry in whole milliseconds.')
  let utcMs: number
  try {
    utcMs = resolveOpeningTime(epochUtcMs, time)
  } catch (error) {
    if (!(error instanceof RangeError)) throw error
    return problem(issues, timePath, 'Scheduled entry is outside the supported clock.')
  }

  // Reproduce the original cell using its own seed and UTC, never the live
  // shower, camera, mass filter, site or rescheduled time.
  let original: Entry | undefined
  try {
    resolveOpeningTime(epochUtcMs, { kind: 'absolute', utcMs: source.utcMs })
    original = createEntryLookup(source.seed, shower)(source)
  } catch (error) {
    if (!(error instanceof RangeError)) throw error
  }
  if (!original)
    return problem(issues, path + '.source', 'Could not reproduce the original crossing.')

  // The source supplies the physical draw even on a relocated ray.
  let ray = original
  if (values.placement) {
    try {
      ray = relocateEntry(original, values.placement)
    } catch (error) {
      if (!(error instanceof RangeError)) throw error
      return problem(issues, path + '.placement', error.message)
    }
  }
  const draws = Object.freeze({
    physical: original.id,
    observer: role === 'replacement' ? original.id : id,
  })
  const incident = freezeEntry({ ...ray, id, utcMs, draws })
  const entry = freezeEntry(experimentEntry(incident, values.experiment))
  const definition =
    saved ??
    Object.freeze({
      ...values,
      version: definitionVersion(values),
      compatibility: expected,
    })
  return Object.freeze({ definition, shower, original: freezeEntry(original), incident, entry })
}

/** Only fresh authoring inputs acquire current revisions. An existing
 * definition must pass through resolveMeteor, including during duplication. */
export function createMeteor(
  values: MeteorValues,
  epochUtcMs: number,
  catalog = currentCatalog,
): MeteorResult {
  const issues: ScenarioIssue[] = []
  const parsed = readMeteorValues(values, 'meteor', issues)
  const value = parsed && bind(parsed, epochUtcMs, catalog, 'meteor', issues)
  return value ? { ok: true, value } : { ok: false, issues }
}

export function resolveMeteor(
  input: unknown,
  epochUtcMs: number,
  catalog = currentCatalog,
): MeteorResult {
  const issues: ScenarioIssue[] = []
  const saved = readMeteor(input, 'meteor', issues)
  const value = saved && bind(saved, epochUtcMs, catalog, 'meteor', issues, saved)
  return value ? { ok: true, value } : { ok: false, issues }
}

export function duplicateMeteor(
  meteor: AuthoredMeteor,
  id: AuthoredId,
  epochUtcMs: number,
  catalog = currentCatalog,
): MeteorResult {
  const source = resolveMeteor(meteor, epochUtcMs, catalog)
  if (!source.ok) return source
  if (id === source.value.definition.id)
    return {
      ok: false,
      issues: [{ path: 'meteor.id', code: 'invalid', message: 'A duplicate needs its own ID.' }],
    }
  return resolveMeteor({ ...source.value.definition, id, role: 'addition' }, epochUtcMs, catalog)
}

export interface MeteorSet {
  readonly events: readonly ResolvedMeteor[]
  find(id: string): ResolvedMeteor | undefined
  replacementFor(generatedId: string): ResolvedMeteor | undefined
  /** Whole Earth, by shell crossing. Caller supplies the generated interval
   * with its population filter applied. Sightings have a separate peak clock. */
  entriesBetween(fromMs: number, toMs: number, generated: readonly Entry[]): Entry[]
}

/** Resolve the complete collection before exposing any claim. A replacement's
 * claim outlives its original minute even if it is dark or has moved away. */
export function resolveMeteorSet(
  input: unknown,
  epochUtcMs: number,
  catalog = currentCatalog,
): MeteorResult<MeteorSet> {
  const issues: ScenarioIssue[] = []
  if (!isScenarioStart(epochUtcMs)) {
    problem(issues, 'sky.epochUtcMs', 'Invalid scenario start.')
    return { ok: false, issues }
  }
  if (
    !Array.isArray(input) ||
    Object.getPrototypeOf(input) !== Array.prototype ||
    Reflect.ownKeys(input).length !== input.length + 1
  ) {
    problem(issues, 'meteors', 'Expected a dense array of authored meteors.')
    return { ok: false, issues }
  }
  const byId = new Map<string, ResolvedMeteor>()
  const claims = new Map<string, ResolvedMeteor>()
  for (let i = 0; i < input.length; i++) {
    const path = 'meteors[' + i + ']'
    const field = Object.getOwnPropertyDescriptor(input, i)
    if (!field?.enumerable || !('value' in field)) {
      problem(issues, path, 'Expected a plain meteor definition.')
      continue
    }
    const saved = readMeteor(field.value, path, issues)
    if (!saved) continue
    if (byId.has(saved.id)) {
      problem(issues, path + '.id', 'Duplicate authored meteor ID.')
      continue
    }
    if (saved.role === 'replacement' && claims.has(saved.source.id)) {
      problem(issues, path + '.source.id', 'This generated meteor already has a replacement.')
      continue
    }
    const resolved = bind(saved, epochUtcMs, catalog, path, issues, saved)
    if (!resolved) continue
    byId.set(saved.id, resolved)
    if (saved.role === 'replacement') claims.set(saved.source.id, resolved)
  }
  if (issues.length) return { ok: false, issues }
  const events = Object.freeze([...byId.values()].sort((a, b) => entryOrder(a.entry, b.entry)))
  const value: MeteorSet = {
    events,
    find: (id) => byId.get(id),
    replacementFor: (id) => claims.get(id),
    entriesBetween(fromMs, toMs, generated) {
      if (!Number.isSafeInteger(fromMs) || !Number.isSafeInteger(toMs) || fromMs > toMs)
        throw new RangeError('Expected ordered whole UTC milliseconds.')
      const inWindow = (e: Entry) => e.utcMs >= fromMs && e.utcMs < toMs
      const entries = generated.filter((e) => inWindow(e) && !claims.has(e.id))
      for (const { entry } of events) {
        if (entry.utcMs >= toMs) break
        if (entry.utcMs >= fromMs) entries.push(entry)
      }
      return entries.sort(entryOrder)
    },
  }
  return { ok: true, value: Object.freeze(value) }
}
