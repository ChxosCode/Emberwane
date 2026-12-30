import {
  failure,
  success,
  timestamp,
  validateCheckpoint,
  validateScenarioRecord,
  type Result,
  type UnavailableReview,
} from './contracts'
import { hasWorkspaceParent } from './databaseName'

// An invalid checkpoint may have no revision, or a revision that did not
// change when a nested input was damaged. Compare the whole stored record.
// JSON conversion would conflate null with NaN and omit undefined fields.
// Track shared inputs in both directions. An unfinished pair indicates a
// cycle. Decline these and unfamiliar structures rather than guessing.
export function sameStoredData(before: unknown, after: unknown) {
  const left = new Map<object, object | null>()
  const right = new Set<object>()
  function compare(a: unknown, b: unknown, depth: number): boolean {
    if (!a || typeof a !== 'object')
      return Object.is(a, b) && typeof a !== 'function' && typeof a !== 'symbol'
    if (!b || typeof b !== 'object' || depth > 64) return false
    if (left.has(a)) return left.get(a) === b
    if (right.has(b)) return false
    left.set(a, null)
    right.add(b)
    const proto = Object.getPrototypeOf(a)
    if (proto !== Object.getPrototypeOf(b)) return false
    if (proto !== Object.prototype && proto !== null && proto !== Array.prototype) return false
    const keys = Reflect.ownKeys(a)
    const other = Reflect.ownKeys(b)
    if (keys.length !== other.length) return false
    for (const [i, key] of keys.entries()) {
      if (typeof key !== 'string' || key !== other[i]) return false
      const one = Object.getOwnPropertyDescriptor(a, key)!
      const two = Object.getOwnPropertyDescriptor(b, key)!
      if (!('value' in one) || !('value' in two)) return false
      if (!compare(one.value, two.value, depth + 1)) return false
    }
    left.set(a, b)
    return true
  }
  return compare(before, after, 0)
}

export function identifiable(value: unknown, owner: string | null) {
  return (
    !!value &&
    typeof value === 'object' &&
    Object.getOwnPropertyDescriptor(value, 'owner')?.value === owner &&
    sameStoredData(value, value)
  )
}

export function describeUnavailable(
  owner: string | null,
  value: unknown,
  parent: unknown,
): Result<UnavailableReview> {
  let name = null
  if (hasWorkspaceParent(owner)) {
    const sky = validateScenarioRecord(parent, owner)
    if (!sky.ok)
      return failure('invalid', 'The saved sky could not be verified. Its work is protected.')
    name = sky.value.name
  }
  if (!identifiable(value, owner))
    return failure('invalid', 'This autosave cannot be safely identified. It is protected.')
  // Listing is deliberately shallow. A failed crossing lookup can first
  // reveal an invalid checkpoint during Resume, after a successful listing.
  const check = validateCheckpoint(value, owner)
  if (check.ok) return failure('conflict', 'This autosave is available. Review it again.')
  const { reason } = check
  if (reason !== 'invalid' && reason !== 'incompatible') return check
  const date = Object.getOwnPropertyDescriptor(value, 'modifiedAt')?.value
  return success(Object.freeze({ owner, name, reason, modifiedAt: timestamp(date) ? date : null }))
}
