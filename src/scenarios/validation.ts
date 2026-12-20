import { landscapes, type LandscapeId } from '../landscapes/registry'
import { maxFov, minFov } from '../observer/view'
import { structureLabels } from '../simulation/fragmentation/settings'
import { materialProfiles } from '../simulation/materials'
import { isScenarioStart, type ScenarioTime } from './time'
import {
  scenarioFormatVersion,
  type Scenario,
  type ScenarioCompatibility,
  type ScenarioIssue,
  type ScenarioOpening,
  type ScenarioPresentation,
  type ScenarioSky,
  type ScenarioValues,
} from './types'

type Reader<T> = (value: unknown, path: string, issues: ScenarioIssue[]) => T | undefined
type Fields<T> = { [K in keyof T]-?: Reader<T[K]> }

function problem(
  issues: ScenarioIssue[],
  path: string,
  message: string,
  code: ScenarioIssue['code'] = 'invalid',
) {
  issues.push({ path: path || '$', code, message })
  return undefined
}

function plain(value: unknown): value is object {
  if (typeof value !== 'object' || value === null) return false
  const proto = Object.getPrototypeOf(value)
  return proto === Object.prototype || proto === null
}

// These are closed application tables, never keys taken from a scenario.
function keys<T extends object>(table: T) {
  return Object.keys(table) as (keyof T & string)[]
}

// Copy only the declared fields. Validate before any JSON conversion could
// discard a private field, coerce a nonfinite number or execute a getter.
function record<T extends object>(fields: Fields<T>): Reader<T> {
  return (value, path, issues) => {
    if (!plain(value)) return problem(issues, path, 'Expected a plain object.')
    const prefix = path ? path + '.' : ''
    const start = issues.length
    for (const key of Reflect.ownKeys(value)) {
      if (!Object.hasOwn(fields, key))
        problem(
          issues,
          prefix + String(key),
          'Field is outside the scenario definition.',
          'unexpected',
        )
    }
    const copy: Partial<T> = {}
    for (const key of keys(fields)) {
      const name = prefix + key
      const field = Object.getOwnPropertyDescriptor(value, key)
      if (!field) {
        problem(issues, name, 'Required field is missing.', 'missing')
      } else if (!field.enumerable || !('value' in field)) {
        problem(issues, name, 'Expected a plain data field.')
      } else {
        const parsed = fields[key](field.value, name, issues)
        if (parsed !== undefined) copy[key] = parsed
      }
    }
    // Each reader either supplied its field or recorded an issue.
    return issues.length === start ? (Object.freeze(copy) as T) : undefined
  }
}

function nullable<T>(read: Reader<T>): Reader<T | null> {
  return (value, path, issues) => (value === null ? null : read(value, path, issues))
}

function choice<const T extends string | number>(...choices: T[]): Reader<T> {
  return (value, path, issues) => {
    const match = choices.find((item) => item === value)
    return match ?? problem(issues, path, 'Expected one of ' + choices.join(', ') + '.')
  }
}

function range(low: number, high: number, integer = false): Reader<number> {
  const kind = integer ? 'an integer' : 'a number'
  return (value, path, issues) =>
    typeof value === 'number' &&
    Number.isFinite(value) &&
    value >= low &&
    value <= high &&
    (!integer || Number.isSafeInteger(value))
      ? value
      : problem(issues, path, `Expected ${kind} from ${low} to ${high}.`)
}

const finite: Reader<number> = (v, p, issues) =>
  typeof v === 'number' && Number.isFinite(v) ? v : problem(issues, p, 'Expected a finite number.')
const flag: Reader<boolean> = (v, p, issues) =>
  typeof v === 'boolean' ? v : problem(issues, p, 'Expected true or false.')
const identifier: Reader<string> = (v, p, issues) =>
  typeof v === 'string' && v.trim() !== ''
    ? v
    : problem(issues, p, 'Expected a nonempty identifier.')
const revision = range(1, Number.MAX_SAFE_INTEGER, true)
const seed = range(0, 0xffffffff, true)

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

const absolute = record({ kind: choice('absolute'), utcMs: finite })
const relative = record({ kind: choice('relative'), offsetMs: finite })
const time: Reader<ScenarioTime> = (v, p, issues) => {
  if (!plain(v)) return problem(issues, p, 'Expected an absolute or relative time.')
  const field = Object.getOwnPropertyDescriptor(v, 'kind')
  if (!field) return problem(issues, p + '.kind', 'Opening time rule is missing.', 'missing')
  if (field.value === 'absolute') return absolute(v, p, issues)
  if (field.value === 'relative') return relative(v, p, issues)
  return problem(issues, p + '.kind', 'Expected absolute or relative.')
}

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
