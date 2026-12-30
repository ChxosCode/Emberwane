import { ephemerisAt } from '../../astronomy/ephemeris'
import { meanStream } from '../arrivals/kinematics'
import { resolvePopulations } from '../arrivals/profile'
import { arrivalStreams } from '../arrivals/streams'
import { massFractionAbove } from '../arrivals/sampling'
import type { ShowerDefinition } from './types'
import { validateDefinition } from './validate'

function freeze<T>(value: T): T {
  if (value && typeof value === 'object') {
    for (const child of Object.values(value)) freeze(child)
    Object.freeze(value)
  }
  return value
}

function compile(definition: ShowerDefinition) {
  const streams = resolvePopulations(definition)
  validateDefinition(definition, streams)
  // The sum of piecewise linear fluxes reaches its peak at a knot of
  // one of the component curves, including across the longitude wrap.
  const fluxAt = (angle: number) => streams.reduce((sum, s) => sum + s.flux(angle), 0)
  const knots = streams.flatMap((s) =>
    s.profile.nodes.map(([longitude]) => ({ longitude, flux: fluxAt(longitude) })),
  )
  const peak = knots.reduce((max, k) => Math.max(max, k.flux), 0)
  if (!Number.isFinite(peak) || peak <= 0)
    throw new RangeError('Shower needs nonzero finite activity')
  return { streams: arrivalStreams(definition, streams), peak, knots, fluxAt }
}

const prepared = new WeakMap<ShowerDefinition, ReturnType<typeof compile>>()

/** Make an owned, immutable snapshot. Workers recreate derived data locally. */
export function prepareShower(input: ShowerDefinition): ShowerDefinition {
  if (prepared.has(input)) return input
  const definition = structuredClone(input)
  const runtime = compile(definition)
  prepared.set(definition, runtime)
  return freeze(definition)
}

export function streamMetrics(input: ShowerDefinition, longitudeDeg: number, minimumMg: number) {
  const { streams, peak } = prepared.get(prepareShower(input))!
  if (!Number.isFinite(minimumMg) || minimumMg < 0) throw new RangeError('Invalid mass threshold')
  let total = 0,
    flux = 0,
    weighted = 0
  for (const stream of streams) {
    const rate = stream.flux(longitudeDeg)
    // Calendar activity describes the natural season. Only the predicted
    // flux for this particular sky includes creative arrivals.
    if (!stream.suffix) total += rate
    const above = rate * stream.keep * massFractionAbove(stream.mass, minimumMg)
    if (!above) continue
    flux += above
    weighted += above * meanStream(stream.motion, longitudeDeg).geocentricKmS
  }
  return { activity: total / peak, flux, speed: flux > 0 ? weighted / flux : null }
}

const solarLongitude = (ms: number) => ephemerisAt(ms).solarLongitudeJ2000Deg

/** UTC date of the first maximum of the unfiltered physical flux in this year. */
export function peakDateUtc(input: ShowerDefinition, year: number): string {
  if (!Number.isInteger(year) || year < 1900 || year > 2100)
    throw new RangeError('Select a year from 1900 through 2100')
  const { knots, fluxAt } = prepared.get(prepareShower(input))!
  let lo = Date.UTC(year, 0, 1)
  let hi = Date.UTC(year + 1, 0, 1) - 1
  // January begins near 280°. Unwrap the increasing longitude across March.
  let start = solarLongitude(lo)
  let end = solarLongitude(hi) + 360
  // Consider the calendar edges too. A UTC year can span slightly less
  // than a full turn, or can include the same longitude twice.
  let target = start
  let maximum = fluxAt(start)
  for (const { longitude, flux } of knots) {
    const x = longitude + 360 * Math.ceil((start - longitude) / 360)
    if (x <= end && (flux > maximum || (flux === maximum && x < target))) {
      target = x
      maximum = flux
    }
  }
  if (fluxAt(end) > maximum) target = end
  while (lo < hi) {
    const mid = Math.floor((lo + hi) / 2)
    const angle = solarLongitude(mid)
    const x = angle + 360 * Math.round(((start + end) / 2 - angle) / 360)
    if (x < target) {
      lo = mid + 1
      start = x
    } else {
      hi = mid
      end = x
    }
  }
  return new Date(lo).toISOString().slice(0, 10)
}
