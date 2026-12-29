import { tracks } from './data/tracks'

export type CometId = keyof typeof tracks
export interface Apparition {
  readonly id: CometId
  readonly name: string
  readonly designation: string
  readonly aliases: readonly string[]
  readonly apparitionId: string
  readonly startUtcMs: number
  /** First unsupported millisecond. Padding samples never expand the catalog. */
  readonly untilUtcMs: number
  readonly perihelionUtcMs: number
  readonly closestUtcMs: number
  readonly solution: string
  readonly record: number
  readonly revision: number
}

function entry(
  id: CometId,
  name: string,
  designation: string,
  record: number,
  start: string,
  until: string,
): Apparition {
  const { solution, perihelionUtcMs, closestUtcMs } = tracks[id]
  const designationKey = designation.replace(/[^a-z0-9]/gi, '').toLowerCase()
  return Object.freeze({
    id,
    name,
    designation,
    record,
    solution,
    revision: 1,
    aliases: Object.freeze([designation.slice(2), designation + ' (' + name + ')']),
    apparitionId: designationKey + '-' + new Date(perihelionUtcMs).getUTCFullYear(),
    startUtcMs: Date.parse(start + 'T00:00Z'),
    untilUtcMs: Date.parse(until + 'T00:00Z'),
    perihelionUtcMs,
    closestUtcMs,
  })
}

// A supported interval is a data boundary, independent of local visibility.
export const cometCatalog: readonly Apparition[] = Object.freeze([
  entry('hale-bopp', 'Hale-Bopp', 'C/1995 O1', 90002260, '1997-01-01', '1997-07-01'),
  entry('mcnaught', 'McNaught', 'C/2006 P1', 90003693, '2006-12-01', '2007-04-01'),
  entry('neowise', 'NEOWISE', 'C/2020 F3', 90004603, '2020-06-01', '2020-10-01'),
])
export function covers(a: Apparition, utcMs: number) {
  return utcMs >= a.startUtcMs && utcMs < a.untilUtcMs
}

export function cometName(id: CometId | undefined) {
  return id ? cometCatalog.find((a) => a.id === id)?.name : undefined
}
