import { landscapes, type LandscapeId } from '../landscapes/registry'
import { maxFov, minFov } from '../observer/view'
import { structureLabels } from '../simulation/fragmentation/settings'
import { materialProfiles } from '../simulation/materials'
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

const sky = record<ScenarioSky>({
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
})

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
export const readValues = record<ScenarioValues>(fields)
export const readScenario = record<Scenario>({
  formatVersion: (v, p, issues) =>
    v === scenarioFormatVersion
      ? v
      : problem(
          issues,
          p,
          'Unsupported scenario format. Expected version ' + scenarioFormatVersion + '.',
          'unsupported-format',
        ),
  ...fields,
  compatibility,
})
