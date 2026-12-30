import { activityLevels, fireballLevels, brightnessLevels } from '../simulation/arrivals/streams'
import { validZone } from '../exploration/civil'
import { landscapes, type LandscapeId } from '../landscapes/registry'
import { maxFov, minFov } from '../observer/view'
import { parseAurora, type AuroraConfig } from '../simulation/aurora/config'
import { structureLabels } from '../simulation/fragmentation/settings'
import { materialProfiles } from '../simulation/materials'
import { readClouds } from './clouds'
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
  cloudScenarioVersion,
  explorationScenarioVersion,
  meteorScenarioVersion,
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

const exploration = record<NonNullable<ScenarioSky['exploration']>>({
  name: (value, p, issues) =>
    typeof value === 'string' &&
    value.length <= 100 &&
    value.trim() &&
    !/[\p{Cc}\u202a-\u202e\u2066-\u2069]/u.test(value)
      ? value
      : problem(issues, p, 'Expected a place name.'),
  zone: (value, p, issues) =>
    typeof value === 'string' && validZone(value)
      ? value
      : problem(issues, p, 'This time zone is unavailable.', 'unknown-resource'),
  activity: choice('seasonal', 'fixed'),
})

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
} satisfies Parameters<
  typeof record<Omit<ScenarioSky, 'atmosphere' | 'exploration' | 'meteorControls'>>
>[0]
const originalSky =
  record<Omit<ScenarioSky, 'atmosphere' | 'exploration' | 'meteorControls'>>(skyFields)
const atmosphere: Reader<2> = (v, p, issues) =>
  v === 2 ? 2 : problem(issues, p, 'Unsupported atmosphere revision.', 'incompatible-revision')
const clearSky = record<Omit<ScenarioSky, 'exploration' | 'meteorControls'>>({
  ...skyFields,
  atmosphere,
})
const explorationSky = record<Omit<ScenarioSky, 'meteorControls'>>(
  { ...skyFields, atmosphere, exploration },
  ['atmosphere'],
)
const meteorControls = record<NonNullable<ScenarioSky['meteorControls']>>(
  {
    activity: choice(...activityLevels),
    fireballs: choice(...fireballLevels),
    brightness: choice(...brightnessLevels),
    originalSeed: seed,
  },
  ['originalSeed'],
)
const adjustedSky = record<ScenarioSky>({ ...skyFields, atmosphere, exploration, meteorControls }, [
  'atmosphere',
  'exploration',
])
const sky: Reader<ScenarioSky> = (v, p, issues) =>
  v && typeof v === 'object' && Object.hasOwn(v, 'meteorControls')
    ? adjustedSky(v, p, issues)
    : v && typeof v === 'object' && Object.hasOwn(v, 'exploration')
      ? explorationSky(v, p, issues)
      : v && typeof v === 'object' && Object.hasOwn(v, 'atmosphere')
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

// Each format has a closed set of required and optional fields. A reader
// accepts every combination of the latter without duplicating schemas.
const values = record<ScenarioValues>({ ...fields, meteors, aurora, clouds: readClouds }, [
  'meteors',
  'aurora',
  'clouds',
])
export const readValues: Reader<ScenarioValues> = (v, p, issues) => {
  const result = values(v, p, issues)
  if (result?.clouds && !result.sky.atmosphere)
    return problem(
      issues,
      'sky.atmosphere',
      'Clouds require atmosphere revision 2.',
      'incompatible-revision',
    )
  return result
}

const originalFields = { ...fields, sky: originalSky }
const clearFields = { ...fields, sky: clearSky, compatibility }
const clearScenario = record<Omit<Scenario, 'clouds'>>(
  { ...clearFields, formatVersion: choice(atmosphereScenarioVersion), meteors, aurora },
  ['meteors', 'aurora'],
)
const cloudScenario = record<Scenario>(
  {
    ...clearFields,
    formatVersion: choice(cloudScenarioVersion),
    meteors,
    aurora,
    clouds: readClouds,
  },
  ['meteors', 'aurora'],
)
const plainScenario = record<Omit<Scenario, 'meteors' | 'aurora' | 'clouds'>>({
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
const auroraScenario = record<Omit<Scenario, 'clouds'>>(
  {
    ...originalFields,
    aurora,
    compatibility,
    formatVersion: choice(auroraScenarioVersion),
    meteors,
  },
  ['meteors'],
)

const adjustedScenario = record<Scenario>(
  {
    ...fields,
    sky: adjustedSky,
    compatibility,
    formatVersion: choice(meteorScenarioVersion),
    meteors,
    aurora,
    clouds: readClouds,
  },
  ['meteors', 'aurora', 'clouds'],
)
const explorationScenario = record<Scenario>(
  {
    ...fields,
    sky: explorationSky,
    compatibility,
    formatVersion: choice(explorationScenarioVersion),
    meteors,
    aurora,
    clouds: readClouds,
  },
  ['meteors', 'aurora', 'clouds'],
)
export const readScenario: Reader<Scenario> = (value, path, issues) => {
  if (value && typeof value === 'object') {
    const version = Object.getOwnPropertyDescriptor(value, 'formatVersion')?.value
    if (version === explorationScenarioVersion || version === meteorScenarioVersion) {
      const parsed = (version === meteorScenarioVersion ? adjustedScenario : explorationScenario)(
        value,
        path,
        issues,
      )
      if (parsed?.clouds && !parsed.sky.atmosphere)
        return problem(
          issues,
          'sky.atmosphere',
          'Clouds require atmosphere revision 2.',
          'incompatible-revision',
        )
      return parsed
    }
    if (version === cloudScenarioVersion) return cloudScenario(value, path, issues)
    if (version === atmosphereScenarioVersion) return clearScenario(value, path, issues)
    if (version === auroraScenarioVersion) return auroraScenario(value, path, issues)
    if (version === authoredScenarioVersion && Object.hasOwn(value, 'meteors'))
      return authoredScenario(value, path, issues)
  }
  return plainScenario(value, path, issues)
}
