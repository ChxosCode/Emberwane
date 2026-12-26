import type { ScenarioTime } from './time'
import type { ScenarioIssue } from './types'

export type Reader<T> = (value: unknown, path: string, issues: ScenarioIssue[]) => T | undefined
type Fields<T> = { [K in keyof T]-?: Reader<T[K]> }
type OptionalKey<T> = { [K in keyof T]-?: {} extends Pick<T, K> ? K : never }[keyof T]

export function problem(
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
export function keys<T extends object>(table: T) {
  return Object.keys(table) as (keyof T & string)[]
}

// Copy only the declared fields. Validate before any JSON conversion could
// discard a private field, coerce a nonfinite number or execute a getter.
export function record<T extends object>(
  fields: Fields<T>,
  optional: readonly OptionalKey<T>[] = [],
): Reader<T> {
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
        // Only absence is optional. An explicit undefined, accessor or
        // unsupported field is still invalid at the persistence boundary.
        if (optional.some((k) => k === key)) continue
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

export function nullable<T>(read: Reader<T>): Reader<T | null> {
  return (value, path, issues) => (value === null ? null : read(value, path, issues))
}

export function choice<const T extends string | number>(...choices: T[]): Reader<T> {
  return (value, path, issues) => {
    const match = choices.find((item) => item === value)
    return match ?? problem(issues, path, 'Expected one of ' + choices.join(', ') + '.')
  }
}

export function range(low: number, high: number, integer = false): Reader<number> {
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

export const finite: Reader<number> = (v, p, issues) =>
  typeof v === 'number' && Number.isFinite(v) ? v : problem(issues, p, 'Expected a finite number.')
export const flag: Reader<boolean> = (v, p, issues) =>
  typeof v === 'boolean' ? v : problem(issues, p, 'Expected true or false.')
export const identifier: Reader<string> = (v, p, issues) =>
  typeof v === 'string' && v.trim() !== ''
    ? v
    : problem(issues, p, 'Expected a nonempty identifier.')
export const revision = range(1, Number.MAX_SAFE_INTEGER, true)
export const seed = range(0, 0xffffffff, true)

const absolute = record({ kind: choice('absolute'), utcMs: finite })
const relative = record({ kind: choice('relative'), offsetMs: finite })
export const time: Reader<ScenarioTime> = (v, p, issues) => {
  if (!plain(v)) return problem(issues, p, 'Expected an absolute or relative time.')
  const field = Object.getOwnPropertyDescriptor(v, 'kind')
  if (!field) return problem(issues, p + '.kind', 'Time rule is missing.', 'missing')
  if (field.value === 'absolute') return absolute(v, p, issues)
  if (field.value === 'relative') return relative(v, p, issues)
  return problem(issues, p + '.kind', 'Expected absolute or relative.')
}
