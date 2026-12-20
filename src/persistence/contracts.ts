import { resolveScenario, type Scenario, type ScenarioIssue } from '../scenarios'
import type { View } from '../observer/view'

export interface LocalScenario {
  readonly id: string
  readonly name: string
  readonly revision: string
  readonly createdAt: number
  readonly modifiedAt: number
  readonly scenario: Scenario
}

/** This is the private working sky. Its opening remains independent of the cursor. */
export interface WorkingSnapshot {
  readonly scenario: Scenario
  readonly utcMs: number
  readonly view: Readonly<View>
  readonly rate: number
}

export const checkpointVersion = 1
export interface Checkpoint {
  /** null is the single unnamed session. */
  readonly owner: string | null
  readonly version: typeof checkpointVersion
  readonly revision: string
  readonly modifiedAt: number
  readonly snapshot: WorkingSnapshot
}

export interface LibrarySummary extends Omit<LocalScenario, 'scenario'> {
  readonly showerId: string
  readonly landscapeId: Scenario['sky']['landscapeId']
  readonly openingUtcMs: number
}

export interface LibraryListing {
  readonly items: readonly LibrarySummary[]
  readonly problems: readonly (Failure & { readonly id: string })[]
}

export interface Failure {
  readonly ok: false
  readonly reason:
    | 'unavailable'
    | 'blocked'
    | 'quota'
    | 'missing'
    | 'invalid'
    | 'incompatible'
    | 'conflict'
    | 'interrupted'
  readonly message: string
  readonly issues?: readonly ScenarioIssue[]
}
export type Result<T> = { readonly ok: true; readonly value: T } | Failure

export function success<T>(value: T): Result<T> {
  return { ok: true, value }
}

export function failure(reason: Failure['reason'], message: string): Failure {
  return { ok: false, reason, message }
}

export function scenarioName(value: unknown): Result<string> {
  return typeof value === 'string' && value.trim()
    ? success(value.trim())
    : failure('invalid', 'Enter a scenario name.')
}

export function suggestCopyName(name: string, existing: readonly string[]) {
  const taken = new Set(existing.map((s) => s.trim()))
  const base = name.trim() + ' copy'
  let candidate = base
  for (let n = 2; taken.has(candidate); n++) candidate = base + ' ' + n
  return candidate
}

// An absent revision means insert only. A missing record must never turn an
// update from a stale tab into a new record.
export function checkRevision(current: string | null, expected: string | null): Result<void> {
  if (current === expected) return success(undefined)
  if (current === null) return failure('missing', 'The saved record is no longer available.')
  return failure('conflict', 'A newer version is already saved in this browser.')
}

// Read closed, plain local envelopes without executing accessors or silently
// dropping unsupported fields. The scenario reader owns the nested sky.
function fields<K extends string>(value: unknown, keys: readonly K[]): value is Record<K, unknown> {
  if (!value || typeof value !== 'object') return false
  const proto = Object.getPrototypeOf(value)
  if (proto !== Object.prototype && proto !== null) return false
  if (Reflect.ownKeys(value).length !== keys.length) return false
  return keys.every((key) => {
    const field = Object.getOwnPropertyDescriptor(value, key)
    return field?.enumerable && 'value' in field
  })
}

function identifier(value: unknown): value is string {
  return typeof value === 'string' && value.trim().length > 0
}

function timestamp(value: unknown): value is number {
  return typeof value === 'number' && Number.isSafeInteger(value) && value >= 0
}

export function validateSky(value: unknown): Result<Scenario> {
  const result = resolveScenario(value)
  if (result.ok) return success(result.scenario)
  const incompatible = result.issues.some(
    ({ code }) =>
      code === 'unsupported-format' ||
      code === 'unknown-resource' ||
      code === 'unsupported-choice' ||
      code === 'incompatible-revision',
  )
  return {
    ...failure(
      incompatible ? 'incompatible' : 'invalid',
      result.issues[0]?.message ?? 'Invalid sky.',
    ),
    issues: result.issues,
  }
}

export function validateScenarioRecord(value: unknown, id: string): Result<LocalScenario> {
  if (
    !fields(value, ['id', 'name', 'revision', 'createdAt', 'modifiedAt', 'scenario']) ||
    !identifier(id) ||
    value.id !== id ||
    !identifier(value.revision) ||
    !timestamp(value.createdAt) ||
    !timestamp(value.modifiedAt) ||
    value.modifiedAt < value.createdAt
  )
    return failure('invalid', 'Invalid saved scenario record.')
  const name = scenarioName(value.name)
  if (!name.ok) return name
  const sky = validateSky(value.scenario)
  if (!sky.ok) return sky
  return success(
    Object.freeze({
      id,
      name: name.value,
      revision: value.revision,
      createdAt: value.createdAt,
      modifiedAt: value.modifiedAt,
      scenario: sky.value,
    }),
  )
}

export function validateSnapshot(value: unknown): Result<WorkingSnapshot> {
  if (!fields(value, ['scenario', 'utcMs', 'view', 'rate']) || typeof value.utcMs !== 'number')
    return failure('invalid', 'Invalid working observation.')
  const sky = validateSky(value.scenario)
  if (!sky.ok) return sky
  // Validate a separate paused target with the same UTC margins, field of
  // view, azimuth and speed limits that activation enforces. Keep the real
  // opening (including any relative rule) on the saved snapshot.
  const target = validateSky({
    ...sky.value,
    opening: {
      time: { kind: 'absolute', utcMs: value.utcMs },
      view: value.view,
      rate: value.rate,
      autoplay: false,
    },
  })
  if (!target.ok) return target
  const { view, rate } = target.value.opening
  return success(Object.freeze({ scenario: sky.value, utcMs: value.utcMs, view, rate }))
}

export function validateCheckpoint(value: unknown, owner: string | null): Result<Checkpoint> {
  if (
    !fields(value, ['owner', 'version', 'revision', 'modifiedAt', 'snapshot']) ||
    (owner !== null && !identifier(owner)) ||
    value.owner !== owner ||
    !identifier(value.revision) ||
    !timestamp(value.modifiedAt)
  )
    return failure('invalid', 'Invalid local checkpoint.')
  if (value.version !== checkpointVersion)
    return failure('incompatible', 'This checkpoint version is unsupported.')
  const snapshot = validateSnapshot(value.snapshot)
  if (!snapshot.ok) return snapshot
  return success(
    Object.freeze({
      owner,
      version: checkpointVersion,
      revision: value.revision,
      modifiedAt: value.modifiedAt,
      snapshot: snapshot.value,
    }),
  )
}
