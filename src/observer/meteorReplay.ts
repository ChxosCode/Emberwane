import { receivedMagnitude, type FlightObserver } from '../simulation/flights/observer'
import type { CloudOptics } from '../simulation/clouds/direct'
import type { FlightSolution } from '../simulation/solutions'
import type { Sighting } from '../simulation/visibility/sightings'
import type { ShowerDefinition } from '../simulation/showers'
import { terrainBlocks, type Terrain } from './terrain'

export type ReplayAssessment = Omit<Sighting, 'flight'>

export function replayMagnitude(
  flight: FlightSolution,
  observer: FlightObserver,
  terrain: Terrain,
  extinction: number,
  clouds?: CloudOptics,
) {
  return (utc: number) =>
    receivedMagnitude(observer, flight, utc, extinction, (d) => terrainBlocks(terrain, d), clouds)
}

/** Linear received flux relative to this crossing's own maximum. Subtract
 * magnitudes before converting so even very dense clouds remain finite. */
export function relativeLight(mag: number, peak: number) {
  return Number.isFinite(mag) && Number.isFinite(peak)
    ? Math.min(1, 10 ** (-0.4 * (mag - peak)))
    : 0
}

/** Keep the expensive atmospheric samples off the frame clock. Augment the
 * display grid with precise peaks and both sides of abrupt fragmentation. */
export function replayCurve(
  flight: FlightSolution,
  assessment: ReplayAssessment | null,
  read: (utc: number) => number,
) {
  const { onsetMs: start, endMs: end } = flight
  const span = end - start
  if (!(span > 0)) return null
  const times = new Set([start, end, flight.peakMs])
  if (assessment) times.add(assessment.receivedMs)
  for (const event of flight.system?.events ?? []) {
    const utc = flight.entry.utcMs + event.elapsedS * 1000
    times.add(utc - 0.001)
    times.add(utc)
  }
  const segments = flight.system ? 128 : 256
  for (let i = 1; i < segments; i++) times.add(start + span * (i / segments))
  const samples = [...times]
    .filter((t) => t >= start && t <= end)
    .sort((a, b) => a - b)
    .map((utc) => ({ utc, mag: read(utc) }))
  const peak = Math.min(...samples.map((p) => p.mag))
  const points = samples
    .map(
      ({ utc, mag }) =>
        (((utc - start) / span) * 1000).toFixed(2) +
        ',' +
        ((1 - relativeLight(mag, peak)) * 100).toFixed(2),
    )
    .join(' ')
  return { points, peak }
}

/** Keep the label, slider bounds and pointer position in the same time base.
 * The entry approach and wake can be visited without lengthening the chart. */
export function replayTiming(flight: Pick<FlightSolution, 'onsetMs' | 'endMs'>, utc: number) {
  const { onsetMs: start, endMs: end } = flight
  const duration = Math.max(1, Math.round(end - start))
  const elapsed = utc - start
  const before = utc < start
  const after = utc > end
  const cursor = Math.min(duration, Math.max(0, Math.round(elapsed)))
  const label = before
    ? Math.ceil(-elapsed) + ' ms before onset'
    : after
      ? Math.ceil(utc - end) + ' ms after end'
      : cursor + ' ms'
  return {
    duration,
    cursor,
    label,
    before,
    after,
    progress: end > start ? Math.max(0, Math.min(1, elapsed / (end - start))) : 0,
  }
}

export function replayNarrative(
  shower: ShowerDefinition,
  flight: FlightSolution,
  region: string | null,
  guidedFireball: boolean,
  authored: boolean,
) {
  if (guidedFireball)
    return 'This hypothetical fireball shows how a 1 kg meteor can briefly light its surroundings.'
  if (authored)
    return 'This meteor was placed in the saved sky. Its path or brightness may differ from the natural shower.'
  if (!flight.light.peak) return 'This particle produces no modeled light.'
  const source =
    shower.id === 'PER'
      ? 'Dust from comet Swift–Tuttle'
      : shower.id === 'GEM'
        ? 'Debris from asteroid Phaethon'
        : 'A particle from the ' + shower.name
  const spans = region ? ' across ' + region : ' through the atmosphere'
  const duration = flight.endMs - flight.onsetMs
  const speed = flight.model === 'empirical' && duration < 500 ? ' in under half a second' : ''
  return source + ' streaks' + spans + speed + '.'
}
