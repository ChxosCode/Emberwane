import type { ObserverSite } from '../astronomy/earth'
import { destination } from '../scenarios/meteors/placement'
import { definitionVersion } from '../scenarios/meteors/names'
import {
  type AuthoredMeteor,
  type EntryLocation,
  type ResolvedMeteor,
} from '../scenarios/meteors/types'
import { isScenarioStart, type ScenarioTime } from '../scenarios/time'
import type { AppliedMeteor, AuthoredSky } from './authoredSky'
import { sameSettings } from './workProtection'

export type PlacementMode = 'original' | 'above' | 'direction' | 'coordinates'
export function timeFields(instant: number, epoch: number) {
  const iso = new Date(instant).toISOString()
  return {
    date: iso.split('T')[0]!,
    clock: iso.slice(-13, -1),
    seconds: ((instant - epoch) / 1000).toFixed(3),
  }
}
export function offsetText(offsetMs: number) {
  return (offsetMs > 0 ? '+' : '') + (offsetMs / 1000).toFixed(3) + ' s'
}
// Compass moves near the equator can yield tiny nonzero coordinates.
function coordinate(value: number) {
  const text = String(value)
  return text.includes('e')
    ? value.toLocaleString('en-US', { useGrouping: false, maximumSignificantDigits: 17 })
    : text
}
export function placementDraft(event: ResolvedMeteor, epoch: number, duplicate: boolean) {
  return {
    rule: event.definition.time.kind,
    ...timeFields(event.entry.utcMs + (duplicate ? 5000 : 0), epoch),
    mode: (event.definition.placement ? 'coordinates' : 'original') as PlacementMode,
    latitude: coordinate(event.entry.latitudeDeg),
    longitude: coordinate(event.entry.longitudeDeg),
    bearing: '315',
    distance: '75',
  }
}
type Draft = ReturnType<typeof placementDraft>
type Errors = Partial<Record<keyof Draft, string>>

/** The editor retains field text across workspace switches, including invalid
 * values. Solver output and the calculated preview are never parked. */
export interface PlacementForm {
  fields: Draft
  tab: 'timing' | 'location'
  expanded: boolean
  scrollTop: number
}

function decimal(raw: string) {
  return /^[+-]?(?:\d+(?:\.\d*)?|\.\d+)$/.test(raw.trim()) ? Number(raw) : NaN
}

/** Parse date and clock independently of the host timezone. The scenario
 * opening may have sub-millisecond precision, but a crossing never can. */
export function readPlacement(draft: Draft, epoch: number, site: ObserverSite) {
  const errors: Errors = {}
  let utcMs: number
  let time: ScenarioTime
  if (draft.rule === 'relative') {
    const text = draft.seconds.trim()
    const offsetMs = Math.round(decimal(text) * 1000)
    if (!Number.isSafeInteger(offsetMs) || /\.\d{4}/.test(text))
      errors.seconds = 'Enter signed seconds with up to three decimal places.'
    utcMs = epoch + offsetMs
    time = { kind: 'relative', offsetMs }
  } else {
    const date = draft.date.trim()
    const clock = draft.clock.trim()
    const day = Date.parse(date + 'T00:00:00.000Z')
    if (
      !/^\d{4}-\d\d-\d\d$/.test(date) ||
      !Number.isFinite(day) ||
      new Date(day).toISOString().slice(0, 10) !== date
    )
      errors.date = 'Enter a valid UTC date.'
    const parts = /^([01]\d|2[0-3]):([0-5]\d)(?::([0-5]\d)(?:\.(\d{1,3}))?)?$/.exec(clock)
    if (!parts) errors.clock = 'Use HH:MM:SS.sss in UTC, from 00:00:00 to 23:59:59.999.'
    utcMs = parts
      ? day +
        Number(parts[1]) * 3600000 +
        Number(parts[2]) * 60000 +
        Number(parts[3] ?? 0) * 1000 +
        Number((parts[4] ?? '').padEnd(3, '0'))
      : NaN
    time = { kind: 'absolute', utcMs }
  }
  if (!Object.keys(errors).length && !isScenarioStart(utcMs)) {
    errors[draft.rule === 'relative' ? 'seconds' : 'date'] =
      'Choose an entry between 1900 and 2100 UTC.'
  }
  function number(
    field: 'latitude' | 'longitude' | 'bearing' | 'distance',
    low: number,
    high: number,
  ) {
    const value = decimal(draft[field])
    if (!(value >= low && value <= high))
      errors[field] = 'Enter a value from ' + low + ' to ' + high + '.'
    return value
  }
  let placement: EntryLocation | undefined
  switch (draft.mode) {
    case 'above':
      placement = { latitudeDeg: site.latitudeDeg, longitudeDeg: site.longitudeDeg }
      break
    case 'coordinates':
      placement = {
        latitudeDeg: number('latitude', -90, 90),
        longitudeDeg: number('longitude', -180, 180),
      }
      break
    case 'direction': {
      const bearing = number('bearing', 0, 360)
      const distance = number('distance', 0, 20015)
      if (!errors.bearing && !errors.distance) placement = destination(site, bearing, distance)
    }
  }
  return { errors, valid: !Object.keys(errors).length, time, utcMs, placement }
}

// Keep the recorded science revisions. Resolving the collection will verify
// them before the preview or the committed sky can use a changed definition.
export function reschedule(
  event: AuthoredMeteor,
  input: ReturnType<typeof readPlacement>,
): AuthoredMeteor {
  if (!input.valid) throw new RangeError('Check the time and location.')
  const { placement: _old, ...base } = event
  const { placement, time } = input
  const values = { ...base, time, ...(placement && { placement }) }
  return { ...values, version: definitionVersion(values) }
}

export function overlaps(event: AppliedMeteor, sky: AuthoredSky, sourcePresent: boolean) {
  if (!event.solution.light.peak) return false
  const samePoint = (point: EntryLocation) =>
    Math.abs(point.latitudeDeg - event.entry.latitudeDeg) < 1e-7 &&
    Math.abs(point.longitudeDeg - event.entry.longitudeDeg) < 1e-7
  if (
    sourcePresent &&
    !sky.excluded.includes(event.original.id) &&
    event.entry.utcMs === event.original.utcMs &&
    samePoint(event.original)
  )
    return true
  return sky.events.some(
    (other) =>
      other !== event &&
      !!other.solution.light.peak &&
      other.original.id === event.original.id &&
      (sameSettings(event.definition.placement, other.definition.placement) ||
        samePoint(other.entry)) &&
      event.solution.light.intervals.some((a) =>
        other.solution.light.intervals.some(
          (b) =>
            event.entry.utcMs + a.startS * 1000 < other.entry.utcMs + b.endS * 1000 &&
            other.entry.utcMs + b.startS * 1000 < event.entry.utcMs + a.endS * 1000,
        ),
      ),
  )
}
