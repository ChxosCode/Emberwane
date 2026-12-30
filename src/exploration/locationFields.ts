import type { ObserverSite } from '../astronomy/earth'
import { problem, range, record, type Reader } from '../scenarios/fields'
import { validZone } from './civil'
import type { Place } from './places'

// A local preference must be safe to use in a new, shareable observation.
// Use the same site and civil-time constraints when reading either source.
export const readSite = record<ObserverSite>({
  latitudeDeg: range(-90, 90),
  longitudeDeg: range(-180, 180),
  elevationM: range(-500, 10000),
})
export const placeFields = {
  name: (value, p, issues) =>
    typeof value === 'string' &&
    value.length <= 100 &&
    value.trim() &&
    !/[\p{Cc}\u202a-\u202e\u2066-\u2069]/u.test(value)
      ? value
      : problem(issues, p, 'Expected a place name.'),
  zone: (value, p, issues) =>
    typeof value === 'string' && validZone(value)
      ? value
      : problem(issues, p, 'This time zone is unavailable.', 'unknown-resource'),
} satisfies Record<keyof Place, Reader<string>>
