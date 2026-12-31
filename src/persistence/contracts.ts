import type { Scenario, ScenarioIssue } from '../scenarios'
import { skySettings } from '../exploration/seasons'
import { sameSettings } from '../observer/workProtection'
import { previousSessionOwner } from './databaseName'
import {
  legacySnapshot,
  previewSnapshot,
  validateSnapshot,
  type WorkingSnapshot,
} from './workspace'
import { read, scenarioValue } from './workspaceReader'
export { validateSnapshot }
export type { WorkingSnapshot }

export interface LocalScenario {
  readonly id: string
  readonly name: string
  readonly revision: string
  readonly createdAt: number
  readonly modifiedAt: number
  readonly scenario: Scenario
}

export const checkpointVersion = 2
export const authoredCheckpointVersion = 3
export const auroraCheckpointVersion = 4
export const atmosphereCheckpointVersion = 5
export const cloudCheckpointVersion = 6
export const explorationCheckpointVersion = 7
export const meteorCheckpointVersion = 8
export const eclipseCheckpointVersion = 9

/** The private envelope follows its own working sky, including parked clouds,
 * independently of the latest named opening and the current editor. */
export function checkpointVersionFor(scenario: Scenario) {
  if (scenario.sky.lunarEclipses) return eclipseCheckpointVersion
  if (scenario.sky.meteorControls) return meteorCheckpointVersion
  if (scenario.sky.exploration) return explorationCheckpointVersion
  if (scenario.clouds) return cloudCheckpointVersion
  if (scenario.sky.atmosphere) return atmosphereCheckpointVersion
  if (scenario.aurora) return auroraCheckpointVersion
  return scenario.meteors ? authoredCheckpointVersion : checkpointVersion
}

/** A session identifies one workspace incarnation. The last accepted revision
 * belongs to that session, never to the scenario or to the latest list read. */
export interface WorkspaceSession {
  readonly owner: string | null
  readonly workspaceId: string
  readonly revision: string
}

export interface Checkpoint extends WorkspaceSession {
  /** The source format on disk. The snapshot is always decoded for the current app. */
  readonly version: 1 | ReturnType<typeof checkpointVersionFor>
  readonly modifiedAt: number
  readonly snapshot: WorkingSnapshot
}

export interface OwnedCheckpoint {
  readonly checkpoint: Checkpoint
  readonly session: WorkspaceSession
}
export interface NamedWorkspace extends OwnedCheckpoint {
  readonly record: LocalScenario
}

export interface ResumedWorkspace extends OwnedCheckpoint {
  readonly record: LocalScenario | null
}

interface ScenarioContents {
  readonly lunarEclipses?: 1
  readonly seasonal?: boolean
  readonly atmosphere?: 2
  readonly authoredCount?: number
  readonly auroraMode?: 'off' | 'creative' | 'oval'
  readonly cloudsEnabled?: boolean
}

/** Neither saved nor autosaved list rows need the private location or anchor. */
export function summarizeContents({ meteors, aurora, clouds, sky }: Scenario): ScenarioContents {
  return {
    ...(sky.lunarEclipses && { lunarEclipses: sky.lunarEclipses }),
    ...(sky.exploration?.activity === 'seasonal' && { seasonal: true }),
    ...(sky.atmosphere && { atmosphere: sky.atmosphere }),
    ...(meteors && { authoredCount: meteors.length }),
    ...(aurora && { auroraMode: aurora.enabled ? aurora.placement.kind : 'off' }),
    ...(clouds && { cloudsEnabled: clouds.enabled }),
  }
}

/** A read-only projection for discovery. The session-shaped fields identify
 * the reviewed version. Listing never issues a live editing handle. */
export interface WorkspaceSummary extends WorkspaceSession, ScenarioContents {
  readonly name: string | null
  readonly scenarioRevision: string | null
  readonly modifiedAt: number
  readonly kind: WorkingSnapshot['kind']
  readonly showerId: string
  readonly landscapeId: Scenario['sky']['landscapeId']
  /** The private observation's UTC, distinct from the save date and opening. */
  readonly utcMs: number
  readonly placeName?: string
  readonly zone?: string
  readonly diverged: boolean
}

export interface WorkspaceListing {
  readonly items: readonly WorkspaceSummary[]
  readonly problems: readonly (Failure & {
    readonly owner: string | null
    readonly reviewable: boolean
  })[]
}

/** No private inputs and no reusable write authority. Only the connection
 * that issued this exact object can consume it for a single discard. */
export interface UnavailableReview {
  readonly owner: string | null
  readonly name: string | null
  readonly reason: 'invalid' | 'incompatible'
  readonly modifiedAt: number | null
}

export interface LibrarySummary extends Omit<LocalScenario, 'scenario'>, ScenarioContents {
  readonly showerId: string
  readonly landscapeId: Scenario['sky']['landscapeId']
  readonly openingUtcMs: number
  readonly openingRate?: number
  readonly openingPlaying?: boolean
  readonly placeName?: string
  readonly zone?: string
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

export function timestamp(value: unknown): value is number {
  return (
    typeof value === 'number' &&
    Number.isSafeInteger(value) &&
    value >= 0 &&
    Number.isFinite(new Date(value).getTime())
  )
}

export function validateSky(value: unknown): Result<Scenario> {
  return read(scenarioValue, value)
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
  if (!name.ok) return failure('invalid', 'This saved sky could not be read.')
  const sky = validateSky(value.scenario)
  // Validation diagnostics can contain unexpected stored keys or revision
  // strings. Neither belongs in the public list or a failed Open message.
  if (!sky.ok)
    return failure(
      sky.reason,
      sky.reason === 'incompatible'
        ? 'This saved sky requires another version of Emberwane.'
        : 'This saved sky could not be read.',
    )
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

function decodeCheckpoint(
  value: unknown,
  owner: string | null,
  parse: typeof validateSnapshot,
): Result<Checkpoint> {
  const version =
    value && typeof value === 'object'
      ? (Object.getOwnPropertyDescriptor(value, 'version')?.value as unknown)
      : undefined
  if (typeof version !== 'number' || !Number.isSafeInteger(version) || version < 1)
    return failure('invalid', 'Invalid checkpoint version.')
  if (
    version !== 1 &&
    version !== checkpointVersion &&
    version !== authoredCheckpointVersion &&
    version !== auroraCheckpointVersion &&
    version !== atmosphereCheckpointVersion &&
    version !== cloudCheckpointVersion &&
    version !== explorationCheckpointVersion &&
    version !== meteorCheckpointVersion &&
    version !== eclipseCheckpointVersion
  )
    return failure('incompatible', 'This checkpoint version is unsupported.')
  const common = ['owner', 'version', 'revision', 'modifiedAt', 'snapshot'] as const
  if (
    !fields(value, version === 1 ? common : [...common, 'workspaceId' as const]) ||
    (owner !== null && !identifier(owner)) ||
    value.owner !== owner ||
    !identifier(value.revision) ||
    !timestamp(value.modifiedAt)
  )
    return failure('invalid', 'Invalid local checkpoint.')
  // Stable for the lifetime of the v1 record. No ID is allocated by a read.
  const workspaceId = version === 1 ? 'legacy-' + value.revision : value.workspaceId
  if (!identifier(workspaceId)) return failure('invalid', 'Invalid working-session identity.')
  const snapshot = version === 1 ? legacySnapshot(value.snapshot) : parse(value.snapshot)
  if (!snapshot.ok)
    return failure(
      snapshot.reason,
      snapshot.reason === 'incompatible'
        ? 'This autosave requires another version of Emberwane.'
        : 'This autosave could not be read.',
    )
  if (
    (version === 1 ? checkpointVersion : version) !== checkpointVersionFor(snapshot.value.scenario)
  )
    return failure('incompatible', 'This checkpoint requires a different scenario version.')
  return success(
    Object.freeze({
      owner,
      version,
      workspaceId,
      revision: value.revision,
      modifiedAt: value.modifiedAt,
      snapshot: snapshot.value,
    }),
  )
}

export function validateCheckpoint(value: unknown, owner: string | null): Result<Checkpoint> {
  return decodeCheckpoint(value, owner, validateSnapshot)
}

function sameObservation(a: Scenario, b: Scenario) {
  if (a.sky.exploration?.activity !== 'seasonal' || b.sky.exploration?.activity !== 'seasonal')
    return sameSettings(a, b)
  return (
    sameSettings(skySettings(a), skySettings(b)) &&
    sameSettings(a.opening, b.opening) &&
    sameSettings(a.presentation, b.presentation) &&
    sameSettings(a.meteors, b.meteors) &&
    sameSettings(a.aurora, b.aurora) &&
    sameSettings(a.clouds, b.clouds)
  )
}

/** Compare the validated sky, opening and presentation by value. Storage
 * key order, private cursors and experimental inputs cannot cause divergence. */
export function summarizeCheckpoint(
  value: unknown,
  record: LocalScenario | null,
  previous = false,
): Result<WorkspaceSummary> {
  const owner = previous ? previousSessionOwner : (record?.id ?? null)
  const decoded = decodeCheckpoint(value, owner, previewSnapshot)
  if (!decoded.ok) return decoded
  const { workspaceId, revision, modifiedAt, snapshot } = decoded.value
  const { sky } = snapshot.scenario
  return success(
    Object.freeze({
      owner,
      workspaceId,
      revision,
      modifiedAt,
      name: record?.name ?? null,
      scenarioRevision: record?.revision ?? null,
      kind: snapshot.kind,
      showerId: sky.shower.id,
      landscapeId: snapshot.investigation?.flight.landscapeId ?? sky.landscapeId,
      utcMs: snapshot.observation.utcMs,
      ...(previous &&
        sky.exploration && {
          placeName: sky.exploration.name,
          zone: sky.exploration.zone,
        }),
      ...summarizeContents(snapshot.scenario),
      diverged: record !== null && !sameObservation(record.scenario, snapshot.scenario),
    }),
  )
}
