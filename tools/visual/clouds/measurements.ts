import { horizontalToEnu, type Horizontal } from '../../../src/astronomy/frames'
import { examples } from '../../../src/observer/examples'
import { terrainBlocks, type Terrain } from '../../../src/landscapes/obstruction'
import { flightObserver, type FlightObserver } from '../../../src/simulation/flights/observer'
import type { Flight } from '../../../src/simulation/flights/model'
import { createFlightQuery } from '../../../src/simulation/flights/region'
import { extinctionMag } from '../../../src/simulation/visibility/atmosphere'
import { cloudExtinctionMag, createCloudOptics } from '../../../src/simulation/clouds/direct'
import { cloudFrame, cloudTransmission } from '../../../src/simulation/clouds/field'
import type { Ray, Weather } from '../../../src/simulation/clouds/weather'

export function rayAt(dir: Horizontal): Ray {
  const { x, y, z } = horizontalToEnu(dir)
  return { x, y: z, z: -y }
}
export const skySamples = 1536
export const coverageTau = 0.1
// Uniform solid angle, independent of FOV. Mask the landscape before
// counting clouds. Two layers on one ray still contribute just one sample.
export function skyReading(w: Weather, utc: number, dir: Horizontal, terrain: Terrain | null) {
  const frame = cloudFrame(w, utc)
  let open = 0,
    covered = 0
  for (let i = 0; i < skySamples; i++) {
    const p = {
      altitudeDeg: (Math.asin((i + 0.5) / skySamples) * 180) / Math.PI,
      azimuthDeg: (i * 137.50776405) % 360,
    }
    if (terrain && terrainBlocks(terrain, p)) continue
    open++
    if (cloudTransmission(frame, rayAt(p), Infinity, 32) < Math.exp(-coverageTau)) covered++
  }
  return {
    utc,
    dir,
    open,
    coverage: open ? covered / open : null,
    blocked: !!terrain && terrainBlocks(terrain, dir),
    direct: cloudTransmission(frame, rayAt(dir)),
  }
}

const { target, observation, seed } = examples.moonlit
const observer = flightObserver(observation.site)
export const moonlitKey = observation.epochUtcMs + 7991
function crossing() {
  const flight = createFlightQuery(observation.site, seed)(
    moonlitKey - 1000,
    moonlitKey + 1000,
  ).find((f) => f.entry.id === target.id)
  if (!flight) throw Error('The Moonlit Geminid could not be resolved.')
  return flight
}
let cached: ReturnType<typeof crossing> | undefined
type Beam = (ray: Ray, utc: number, distance: number) => number
export interface Peak {
  utc: number
  magnitude: number
  fraction: number
}
export function measureCrossing(beam: Beam, stepMs = 0.5, terrain?: Terrain | null) {
  return measureFlightCrossing((cached ??= crossing()), observer, beam, stepMs, terrain)
}

// Keep the same full-pulse search for the interactive Moonlit Geminid and
// qualification flights from other dates and showers.
export function measureFlightCrossing(
  flight: Flight,
  observer: FlightObserver,
  beam: Beam | { depth: Beam; extinction: number },
  stepMs = 0.5,
  terrain?: Terrain | null,
) {
  let clear: Peak | null = null,
    cloudy: Peak | null = null
  function sample(utc: number) {
    const p = observer.measure(flight, utc)
    if (!Number.isFinite(p.apparentMag) || p.occluded || (terrain && terrainBlocks(terrain, p)))
      return
    const column = typeof beam !== 'function'
    const magnitude = p.apparentMag + extinctionMag(p.altitudeDeg, column ? beam.extinction : 0.2)
    const value = (column ? beam.depth : beam)(rayAt(p), utc, p.rangeKm)
    const fraction = column ? Math.exp(-value) : value
    if (!clear || magnitude < clear.magnitude) clear = { utc, magnitude, fraction }
    // Preserve the legacy diagnostic floor. D.1 keeps finite optical
    // depths in magnitude space, including when the fraction underflows.
    if (!column && fraction < 1e-8) return
    const dimmed = magnitude + (column ? cloudExtinctionMag(value) : -2.5 * Math.log10(fraction))
    if (!cloudy || dimmed < cloudy.magnitude) cloudy = { utc, magnitude: dimmed, fraction }
  }
  if (!Number.isFinite(stepMs) || stepMs <= 0) throw RangeError('Invalid time step')
  // Traverse the full pulse even between opaque endpoints, then resolve
  // the maxima independently. UTC differences can be sub-millisecond.
  for (let i = 0; i * stepMs < flight.endMs - flight.onsetMs; i++)
    sample(flight.onsetMs + i * stepMs)
  sample(flight.peakMs)
  function refine(peak: Peak | null) {
    if (!peak) return
    for (let j = -16; j <= 16; j++) {
      const t = peak.utc + (stepMs * j) / 16
      if (t >= flight.onsetMs && t < flight.endMs) sample(t)
    }
  }
  refine(clear)
  refine(cloudy)
  return {
    clear: clear as Peak | null,
    cloudy: cloudy as Peak | null,
    id: flight.entry.id,
    emittedMs: flight.peakMs,
  }
}
export function compareCrossing(w: Weather, terrain?: Terrain | null, step = 0.5, steps = 320) {
  return measureCrossing(
    (ray, utc, distance) => cloudTransmission(cloudFrame(w, utc), ray, distance, steps),
    step,
    terrain,
  )
}

export function directCrossing(w: Weather, extinction: number, terrain?: Terrain | null) {
  const { depth } = createCloudOptics(w)
  return measureFlightCrossing(
    (cached ??= crossing()),
    observer,
    { depth, extinction },
    0.5,
    terrain,
  )
}
