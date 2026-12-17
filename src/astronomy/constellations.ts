import { Constellation } from 'astronomy-engine'
import data from '../assets/constellation-figures.json'
import { eciToEquatorial } from './frames'
import type { Equatorial } from './radiant'
import type { Vec3 } from './vector'

export interface ConstellationRegion {
  readonly code: string
  readonly name: string
}

// Use the IAU code as the join key. Some Astronomy Engine display names
// differ in spelling from the standard Latin names on our charts.
const regions = new Map(data.figures.map(({ code, name }) => [code, { code, name }]))

/** Region of a J2000 direction, independent of the line artwork. Astronomy
 * Engine takes hours, then performs the historical B1875 conversion itself. */
export function constellationOf({ raDeg, decDeg }: Equatorial): ConstellationRegion {
  if (!Number.isFinite(raDeg) || !Number.isFinite(decDeg) || Math.abs(decDeg) > 90)
    throw new RangeError('Invalid equatorial coordinates')
  const region = regions.get(Constellation(raDeg / 15, decDeg).symbol)
  if (!region) throw new Error('Unknown constellation code')
  return region
}

export function constellationAt(direction: Vec3): ConstellationRegion {
  return constellationOf(eciToEquatorial(direction))
}
