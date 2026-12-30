import { withMeteorControls } from '../simulation/arrivals/controls'
import { maxFov, minInspectionFov, type View } from '../observer/view'
import { resolveScenario, type Scenario } from '../scenarios'
import { resolveMeteorSet } from '../scenarios/meteors'
import { resolveOpeningTime } from '../scenarios/time'
import { createEntryLookup, type Entry } from '../simulation/arrivals'
import { massForStream, streamForWindow } from '../exploration/seasons'
import { showerRegistry } from '../simulation/showers'
import type { Failure, Result } from './contracts'

export type Reader<T> = (value: unknown, path: string) => T
type Fields<T> = { [K in keyof T]-?: Reader<T[K]> }

class WorkspaceIssue extends Error {
  readonly failure: Failure
  constructor(failure: Failure) {
    super(failure.message)
    this.failure = failure
  }
}

function reject(failure: Failure): never {
  throw new WorkspaceIssue(failure)
}
export function invalid(path: string, message = 'Invalid workspace value.'): never {
  return reject({ ok: false, reason: 'invalid', message: path + ' · ' + message })
}
export function incompatible(
  path: string,
  message = 'This workspace requires a different revision.',
): never {
  return reject({ ok: false, reason: 'incompatible', message: path + ' · ' + message })
}

export const scenarioValue: Reader<Scenario> = (value) => {
  const result = resolveScenario(value)
  if (result.ok) return result.scenario
  const mismatch = result.issues.some(
    ({ code }) =>
      code === 'unsupported-format' ||
      code === 'unknown-resource' ||
      code === 'unsupported-choice' ||
      code === 'incompatible-revision',
  )
  return reject({
    ok: false,
    reason: mismatch ? 'incompatible' : 'invalid',
    message: result.issues[0]?.message ?? 'Invalid sky.',
    issues: result.issues,
  })
}

export function read<T>(reader: Reader<T>, value: unknown): Result<T> {
  try {
    return { ok: true, value: reader(value, 'workspace') }
  } catch (error) {
    if (error instanceof WorkspaceIssue) return error.failure
    throw error
  }
}

// Use declared own data fields throughout. Neither getters nor a structured
// clone should run before we know which private data is safe to retain.
export function field(value: unknown, key: string, path: string) {
  if (!value || typeof value !== 'object') return invalid(path)
  const desc = Object.getOwnPropertyDescriptor(value, key)
  if (!desc) return undefined
  if (!desc.enumerable || !('value' in desc)) return invalid(path + '.' + key)
  return desc.value as unknown
}

export function record<T extends object>(fields: Fields<T>): Reader<T> {
  const keys = Object.keys(fields) as (keyof T & string)[]
  return (value, path) => {
    if (!value || typeof value !== 'object') return invalid(path)
    const proto = Object.getPrototypeOf(value)
    if (proto !== null && proto !== Object.prototype) return invalid(path)
    for (const key of Reflect.ownKeys(value)) {
      if (!Object.hasOwn(fields, key)) invalid(path + '.' + String(key), 'Unexpected field.')
    }
    const copy: Partial<T> = {}
    for (const key of keys) {
      const parsed = fields[key](field(value, key, path), path + '.' + key)
      if (parsed !== undefined) copy[key] = parsed
    }
    return Object.freeze(copy) as T
  }
}

export function list<T>(item: Reader<T>, limit: number): Reader<readonly T[]> {
  return (value, path) => {
    if (
      !Array.isArray(value) ||
      value.length > limit ||
      Reflect.ownKeys(value).length !== value.length + 1
    )
      return invalid(path)
    const result: T[] = []
    for (let i = 0; i < value.length; i++) {
      const element = field(value, String(i), path)
      if (element === undefined) invalid(path)
      result.push(item(element, path + '[' + i + ']'))
    }
    return Object.freeze(result)
  }
}

export const nullable =
  <T>(reader: Reader<T>): Reader<T | null> =>
  (v, p) =>
    v === null ? null : reader(v, p)
export const optional =
  <T>(reader: Reader<T>): Reader<T | undefined> =>
  (v, p) =>
    v === undefined ? undefined : reader(v, p)
export const text: Reader<string> = (v, p) => (typeof v === 'string' ? v : invalid(p))
export const identifier: Reader<string> = (v, p) =>
  typeof v === 'string' && v.trim() ? v : invalid(p)
export const flag: Reader<boolean> = (v, p) => (typeof v === 'boolean' ? v : invalid(p))
export const finite: Reader<number> = (v, p) =>
  typeof v === 'number' && Number.isFinite(v) ? v : invalid(p)
export function range(min: number, max: number, integer = false): Reader<number> {
  return (v, p) => {
    const n = finite(v, p)
    return n >= min && n <= max && (!integer || Number.isSafeInteger(n)) ? n : invalid(p)
  }
}
export function oneOf<const T extends string | number>(...choices: T[]): Reader<T> {
  return (v, p) => choices.find((choice) => choice === v) ?? invalid(p)
}
export function revision<const T extends string | number>(expected: T): Reader<T> {
  return (v, p) => {
    if (typeof v !== typeof expected) return invalid(p)
    return v === expected ? expected : incompatible(p)
  }
}

export function view(minFov = minInspectionFov): Reader<Readonly<View>> {
  return record({
    azimuth: (v, p) => {
      const degrees = finite(v, p)
      return degrees >= 0 && degrees < 360 ? degrees : invalid(p)
    },
    altitude: range(0, 90),
    fov: range(minFov, maxFov),
  })
}

export type MeteorRef = Pick<Entry, 'id' | 'utcMs' | 'showerId' | 'showerVersion' | 'populationId'>
const ref = record<MeteorRef>({
  id: identifier,
  utcMs: finite,
  showerId: identifier,
  showerVersion: range(1, Number.MAX_SAFE_INTEGER, true),
  populationId: identifier,
})

/** Reproduce exactly one generator cell. The ID and UTC are independent
 * checks on the seed, stream, block and random arrival within that cell. */
export function meteor(
  scenario: Scenario,
  purpose: 'summary' | 'restore' = 'restore',
  previous = false,
): Reader<MeteorRef> {
  const { sky } = scenario
  const current = showerRegistry.get(sky.shower.id, sky.shower.version)
  // Discovery can check the declared stream and revisions without generating
  // arrivals for every entry in every checkpoint. Actions always verify the
  // actual crossing before handing out work or changing a row.
  let lookup: ReturnType<typeof createEntryLookup> | undefined
  const set = scenario.meteors && resolveMeteorSet(scenario.meteors, sky.epochUtcMs)
  if (set && !set.ok) return invalid('workspace.scenario.meteors')
  const events = set?.value
  return (value, path) => {
    const entry = ref(value, path)
    if (entry.id.startsWith('authored:')) {
      const incident = events?.find(entry.id)?.incident
      if (
        !incident ||
        entry.utcMs !== incident.utcMs ||
        entry.showerId !== incident.showerId ||
        entry.showerVersion !== incident.showerVersion ||
        entry.populationId !== incident.populationId
      )
        invalid(path, 'The authored meteor is missing or has changed.')
      return entry
    }
    const shower =
      previous &&
      sky.exploration?.activity === 'seasonal' &&
      Number.isSafeInteger(entry.utcMs) &&
      Math.abs(entry.utcMs) < 8.64e15
        ? streamForWindow(entry.utcMs)
        : current
    if (events?.replacementFor(entry.id)) invalid(path, 'This generated meteor has been replaced.')
    if (
      entry.showerId !== shower.id ||
      entry.showerVersion !== shower.version ||
      !Number.isSafeInteger(entry.utcMs) ||
      entry.id.length > 256
    )
      return invalid(path, 'Invalid meteor reference.')
    try {
      resolveOpeningTime(sky.epochUtcMs, { kind: 'absolute', utcMs: entry.utcMs })
    } catch {
      return invalid(path + '.utcMs')
    }
    if (purpose === 'summary') {
      if (!shower.populations.some((p) => p.id === entry.populationId))
        invalid(path, 'Unknown meteor population.')
      return entry
    }
    lookup ??= createEntryLookup(sky.seed, withMeteorControls(shower, sky.meteorControls))
    const generated = lookup(entry)
    if (!generated || generated.massMg < massForStream(current, shower, sky.minimumMg))
      return invalid(path, 'This meteor is absent from the working sky.')
    return entry
  }
}
