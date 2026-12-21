// Only compare immutable configuration records, never computed histories or views.
export function sameSettings(a: unknown, b: unknown): boolean {
  if (a === b) return true
  if (!a || !b || typeof a !== 'object' || typeof b !== 'object') return false
  return (
    Object.keys(a).length === Object.keys(b).length &&
    Object.entries(a).every(
      ([key, value]) => Object.hasOwn(b, key) && sameSettings(value, Reflect.get(b, key)),
    )
  )
}
