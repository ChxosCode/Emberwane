import { landscapes, type LandscapeId } from '../landscapes/registry'
import { maxFov, minFov } from '../observer/view'
import { parseAurora, type AuroraConfig } from '../simulation/aurora/config'
import { structureLabels } from '../simulation/fragmentation/settings'
import { materialProfiles } from '../simulation/materials'
import { readMeteor } from './meteors/validation'
import type { AuthoredMeteor } from './meteors/types'
import type { Reader } from './fields'
import { isScenarioStart } from './time'
import {
  keys,
  record,
  problem,
  nullable,
  choice,
  range,
  finite,
  flag,
  identifier,
  revision,
  seed,
  time,
} from './fields'
import {
  scenarioFormatVersion,
  authoredScenarioVersion,
  auroraScenarioVersion,
  atmosphereScenarioVersion,
  type Scenario,
  type ScenarioCompatibility,
  type ScenarioOpening,
  type ScenarioPresentation,
  type ScenarioSky,
  type ScenarioValues,
} from './types'

function isLandscapeId(value: unknown): value is LandscapeId {
  return typeof value === 'string' && Object.hasOwn(landscapes, value)
}

const skyFields = {
  epochUtcMs: (v, p, issues) =>
    typeof v === 'number' && isScenarioStart(v)
      ? v
      : problem(issues, p, 'Expected whole UTC milliseconds in the years 1900 through 2100.'),
  site: record({
    latitudeDeg: range(-90, 90),
    longitudeDeg: range(-180, 180),
    elevationM: range(-500, 10000),
  }),
  landscapeId: (v, p, issues) =>
    isLandscapeId(v) ? v : problem(issues, p, 'Unknown landscape.', 'unknown-resource'),
  shower: record({ id: identifier, version: revision }),
  seed,
  model: choice('empirical', 'classical', 'thermal'),
  profile: choice(...keys(materialProfiles), 'population'),
  structure: choice(...keys(structureLabels), 'population'),
  minimumMg: finite,
  conditions: record({
    skyMag: range(16, 22),
    extinction: range(0.05, 0.8),
    moonlight: flag,
    sunlight: flag,
    sensitivity: range(-2, 2),
    limit: nullable(range(-5, 8)),
    azimuthDeg: range(0, 359, true),
    observerSeed: seed,
  }),
} satisfies Parameters<typeof record<Omit<ScenarioSky, 'atmosphere'>>>[0]
const originalSky = record<Omit<ScenarioSky, 'atmosphere'>>(skyFields)
const clearSky = record<ScenarioSky>({
  ...skyFields,
  atmosphere: (v, p, issues) =>
    v === 2 ? 2 : problem(issues, p, 'Unsupported atmosphere revision.', 'incompatible-revision'),
})
const sky: Reader<ScenarioSky> = (v, p, issues) =>
  v && typeof v === 'object' && Object.hasOwn(v, 'atmosphere')
    ? clearSky(v, p, issues)
    : originalSky(v, p, issues)

const presentation = record<ScenarioPresentation>({
  entries: flag,
  flights: flag,
  paths: flag,
  enhanced: flag,
  spectral: flag,
  optics: choice('refined', 'reference'),
  appearance: choice('natural', 'detailed'),
  milkyWay: flag,
  planets: flag,
  twinkling: nullable(flag),
  grassMotion: nullable(flag),
})

const opening = record<ScenarioOpening>({
  time,
  view: record({
    azimuth: (v, p, issues) =>
      typeof v === 'number' && v >= 0 && v < 360
        ? v
        : problem(issues, p, 'Expected an azimuth from 0 up to but excluding 360 degrees.'),
    altitude: range(0, 90),
    fov: range(minFov, maxFov),
  }),
  rate: choice(0.01, 0.05, 0.1, 0.25, 0.5, 1, 2, 5, 10, 60, 600, 3600),
  autoplay: flag,
})

const compatibility = record<ScenarioCompatibility>({
  generator: identifier,
  calibrationVersion: revision,
  obstructionRevision: revision,
  sharedScience: revision,
  flightModel: identifier,
  material: nullable(identifier),
  breakup: nullable(identifier),
  emission: nullable(revision),
})
const fields = { sky, presentation, opening }
export const meteorLimit = 32
const meteors: Reader<readonly AuthoredMeteor[]> = (input, path, issues) => {
  if (
    !Array.isArray(input) ||
    input.length === 0 ||
    input.length > meteorLimit ||
    Object.getPrototypeOf(input) !== Array.prototype ||
    Reflect.ownKeys(input).length !== input.length + 1
  )
    return problem(issues, path, 'Expected between 1 and ' + meteorLimit + ' authored meteors.')
  const result: AuthoredMeteor[] = []
  for (let index = 0; index < input.length; index++) {
    const field = Object.getOwnPropertyDescriptor(input, index)
    if (!field?.enumerable || !('value' in field))
      return problem(issues, path, 'Expected plain event definitions.')
    const m = readMeteor(field.value, path + '[' + index + ']', issues)
    if (!m) return
    result.push(m)
  }
  return Object.freeze(result)
}
const aurora: Reader<AuroraConfig> = (input, path, issues) => {
  const version =
    input && typeof input === 'object'
      ? Object.getOwnPropertyDescriptor(input, 'revision')?.value
      : undefined
  if (Number.isSafeInteger(version) && version > 1)
    return problem(
      issues,
      path + '.revision',
      'Unsupported aurora revision.',
      'incompatible-revision',
    )
  return parseAurora(input) ?? problem(issues, path, 'Invalid aurora configuration.')
}

const plainValues = record<Omit<ScenarioValues, 'meteors' | 'aurora'>>(fields)
const authoredValues = record({ ...fields, meteors })
const auroraValues = record({ ...fields, aurora })
const combinedValues = record({ ...fields, meteors, aurora })
const originalFields = { ...fields, sky: originalSky }
const clearFields = {
  ...fields,
  sky: clearSky,
  compatibility,
  formatVersion: choice(atmosphereScenarioVersion),
}
const clearPlain = record(clearFields)
const clearAuthored = record({ ...clearFields, meteors })
const clearAurora = record({ ...clearFields, aurora })
const clearCombined = record({ ...clearFields, meteors, aurora })
const plainScenario = record<Omit<Scenario, 'meteors' | 'aurora'>>({
  formatVersion: (v, p, issues) =>
    v === scenarioFormatVersion
      ? v
      : problem(
          issues,
          p,
          'Unsupported scenario format. Expected version ' + scenarioFormatVersion + '.',
          'unsupported-format',
        ),
  ...originalFields,
  compatibility,
})

const authoredScenario = record({
  ...originalFields,
  meteors,
  compatibility,
  formatVersion: choice(authoredScenarioVersion),
})
const auroraFields = {
  ...originalFields,
  aurora,
  compatibility,
  formatVersion: choice(auroraScenarioVersion),
}
const auroraScenario = record(auroraFields)
const combinedScenario = record({ ...auroraFields, meteors })

// Select a closed reader for each supported shape. In v3 an omitted collection
// is valid, but an empty, undefined or malformed one still invalidates the sky.
export const readValues: Reader<ScenarioValues> = (value, path, issues) => {
  if (value && typeof value === 'object') {
    const events = Object.hasOwn(value, 'meteors')
    if (Object.hasOwn(value, 'aurora'))
      return (events ? combinedValues : auroraValues)(value, path, issues)
    if (events) return authoredValues(value, path, issues)
  }
  return plainValues(value, path, issues)
}
export const readScenario: Reader<Scenario> = (value, path, issues) => {
  if (value && typeof value === 'object') {
    const version = Object.getOwnPropertyDescriptor(value, 'formatVersion')?.value
    const events = Object.hasOwn(value, 'meteors')
    if (version === atmosphereScenarioVersion) {
      const read = Object.hasOwn(value, 'aurora')
        ? events
          ? clearCombined
          : clearAurora
        : events
          ? clearAuthored
          : clearPlain
      return read(value, path, issues)
    }
    if (version === auroraScenarioVersion)
      return (events ? combinedScenario : auroraScenario)(value, path, issues)
    if (events && version === authoredScenarioVersion) return authoredScenario(value, path, issues)
  }
  return plainScenario(value, path, issues)
}
