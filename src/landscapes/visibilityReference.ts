import type { Flight } from '../simulation/flights/model'
import type { FlightObserver } from '../simulation/flights/observer'
import type { Environment } from '../simulation/visibility/environment'
import { extinctionMag } from '../simulation/visibility/atmosphere'
import { perceptionProbability } from '../simulation/visibility/perception'
import type { Obstruction } from '../simulation/visibility/sightings'

/** Slow independent reference for the tests and benchmark only. Sample every
 * time in the interval without relying on the angular boundary search. */
export function denseReading(
  flight: Flight,
  observer: FlightObserver,
  env: Environment,
  blocked: Obstruction,
  stepMs: number,
) {
  const { extinction, limit } = env.conditions
  let receivedMag = Infinity,
    bestMs = NaN,
    contrast = -Infinity
  for (let i = Math.ceil(flight.onsetMs / stepMs); i * stepMs < flight.endMs; i++) {
    const t = i * stepMs
    const r = observer.measure(flight, t)
    if (r.occluded || r.altitudeDeg < 0 || blocked(r)) continue
    const mag = r.apparentMag + extinctionMag(r.altitudeDeg, extinction)
    receivedMag = Math.min(mag, receivedMag)
    const delta = (limit ?? env.sample(r).limit) + extinction - mag
    if (delta > contrast) {
      contrast = delta
      bestMs = t
    }
  }
  return { receivedMag, bestMs, probability: perceptionProbability(contrast) }
}
