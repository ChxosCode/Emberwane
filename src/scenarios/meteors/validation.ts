import { materialProfiles } from '../../simulation/materials'
import {
  choice,
  identifier,
  keys,
  nullable,
  problem,
  record,
  revision,
  seed,
  time,
  finite,
  type Reader,
} from '../fields'
import {
  trial,
  breakup,
  composition,
  emission,
  opticalFields,
  spectralControls,
} from './parameters'
import {
  meteorVersion,
  type AuthoredId,
  type AuthoredMeteor,
  type MeteorCompatibility,
  type MeteorSource,
  type MeteorValues,
  type MeteorSpectrum,
} from './types'

// Generated IDs are dot-separated. A slash is reserved for descendant branches.
const authoredId: Reader<AuthoredId> = (value, path, issues) =>
  typeof value === 'string' && /^authored:[A-Za-z0-9_-]{1,64}$/.test(value)
    ? (value as AuthoredId)
    : problem(issues, path, 'Expected a namespaced authored meteor ID.')

const source = record<MeteorSource>({
  id: (value, path, issues) =>
    typeof value === 'string' && value.length > 0 && value.length <= 256
      ? value
      : problem(issues, path, 'Invalid generated entry ID.'),
  showerId: identifier,
  showerVersion: revision,
  populationId: identifier,
  utcMs: finite,
  seed,
})

const lines = record({ kind: choice('lines'), settings: emission })
const material = record({
  kind: choice('material'),
  settings: record(spectralControls),
  composition,
})
const spectrum: Reader<MeteorSpectrum> = (value, path, issues) =>
  value &&
  typeof value === 'object' &&
  Object.getOwnPropertyDescriptor(value, 'kind')?.value === 'material'
    ? material(value, path, issues)
    : lines(value, path, issues)

const inputs = {
  id: authoredId,
  role: choice('replacement', 'addition'),
  source,
  time,
  profile: choice(...keys(materialProfiles)),
  experiment: trial,
  breakup: nullable(breakup),
  spectrum: nullable(spectrum),
  appearance: nullable(record(opticalFields)),
}

export const readMeteorValues = record<MeteorValues>(inputs)

export const readMeteor = record<AuthoredMeteor>({
  version: (value, path, issues) =>
    value === meteorVersion
      ? meteorVersion
      : problem(issues, path, 'Unsupported authored meteor version.', 'unsupported-format'),
  ...inputs,
  compatibility: record<MeteorCompatibility>({
    generator: identifier,
    calibrationVersion: revision,
    sharedScience: revision,
    thermal: revision,
    material: identifier,
    breakup: nullable(identifier),
    composition: nullable(revision),
    emission: nullable(revision),
    appearance: nullable(revision),
  }),
})
