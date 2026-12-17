import { WGS84 } from '../../astronomy/earth'
import { eciToEcef, ephemerisAt } from '../../astronomy/ephemeris'
import { DEG } from '../../astronomy/frames'
import { BLOCK_MS, type createArrivals, type Entry } from '../arrivals'
import { meanStream, SPEED_SIGMA_LIMIT, type Kinematics } from '../arrivals/kinematics'

export const STRETCH = WGS84.equatorialRadiusKm / WGS84.polarRadiusKm
export type PopulationArrivals = Pick<ReturnType<typeof createArrivals>, 'flux' | 'between'>

// At 120 km gravity gives even a zero-geocentric-speed crossing over 11 km/s.
// Subtracting the co-rotating atmosphere costs less than 0.5 km/s. The
// floor keeps a steep seasonal drift from implying an unbounded lookback.
export function lowerSpeed(stream: Kinematics, meanKmS: number) {
  return Math.max(10, meanKmS - SPEED_SIGMA_LIMIT * stream.speedSigmaKmS - 0.5)
}

export function blockMotion(startMs: number, stream: Kinematics, arrivals: PopulationArrivals) {
  const sky = ephemerisAt(startMs)
  // Mirror both endpoint rates in generateBlock, including a rising first
  // block. Out-of-season drift may be undefined for a seasonal fit.
  if (
    !arrivals.flux(sky.solarLongitudeJ2000Deg) &&
    !arrivals.flux(ephemerisAt(startMs + BLOCK_MS).solarLongitudeJ2000Deg)
  )
    return null
  const mean = meanStream(stream, sky.solarLongitudeJ2000Deg)
  const source = eciToEcef(mean.radiant, sky)
  const minSpeed = lowerSpeed(stream, mean.geocentricKmS)
  // Dispersion, Earth spin within a block, co-rotating air and axis stretch.
  const turn =
    2 * Math.sin((stream.maxOffsetDeg * DEG) / 2) + 0.001 + 1 / minSpeed + 2 * (STRETCH - 1)
  return { source, minSpeed, turn }
}

// Each resolved population enumerates its own disjoint set of cell IDs.
// Use the generator's tie break even for simultaneous millisecond crossings.
export function entryOrder(a: Entry, b: Entry) {
  return a.utcMs - b.utcMs || (a.id < b.id ? -1 : a.id > b.id ? 1 : 0)
}
