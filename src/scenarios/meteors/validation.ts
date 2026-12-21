import { meteorNameError } from './names'
import { materialProfiles } from '../../simulation/materials'
import {
  choice,
  range,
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
  type AuthoredId,
  type AuthoredMeteor,
  type MeteorCompatibility,
  type MeteorSource,
  type MeteorValues,
  type EntryLocation,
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

const placement = record<EntryLocation>({
  latitudeDeg: range(-90, 90),
  longitudeDeg: range(-180, 180),
})
const originalValues = record(inputs)
const movedValues = record({ ...inputs, placement })
const name: Reader<string> = (value, path, issues) =>
  typeof value === 'string' && !meteorNameError(value)
    ? value
    : problem(issues, path, 'Invalid meteor name.')
const namedValues = record({ ...inputs, name })
const namedMovedValues = record({ ...inputs, placement, name })
export const readMeteorValues: Reader<MeteorValues> = (value, path, issues) => {
  const moved = value && typeof value === 'object' && Object.hasOwn(value, 'placement')
  if (value && typeof value === 'object' && Object.hasOwn(value, 'name'))
    return (moved ? namedMovedValues : namedValues)(value, path, issues)
  return (moved ? movedValues : originalValues)(value, path, issues)
}

const compatibility = record<MeteorCompatibility>({
  generator: identifier,
  calibrationVersion: revision,
  sharedScience: revision,
  thermal: revision,
  material: identifier,
  breakup: nullable(identifier),
  composition: nullable(revision),
  emission: nullable(revision),
  appearance: nullable(revision),
})
const original = record({
  ...inputs,
  compatibility,
  version: (value, path, issues) =>
    value === 1
      ? (1 as const)
      : problem(issues, path, 'Unsupported authored meteor version.', 'unsupported-format'),
})
const moved = record({ ...inputs, compatibility, version: choice(2), placement })
const named = record({ ...inputs, compatibility, version: choice(3), name })
const namedMoved = record({ ...inputs, compatibility, version: choice(3), placement, name })
export const readMeteor: Reader<AuthoredMeteor> = (value, path, issues) => {
  if (value && typeof value === 'object') {
    const version = Object.getOwnPropertyDescriptor(value, 'version')?.value
    if (version === 3)
      return (Object.hasOwn(value, 'placement') ? namedMoved : named)(value, path, issues)
    if (version === 2) return moved(value, path, issues)
  }
  return original(value, path, issues)
}
