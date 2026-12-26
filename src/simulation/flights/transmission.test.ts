import { expect, it } from 'vitest'
import { defaultAppearance, exposurePresets } from '../appearance'
import { createArrivals, entryRegion } from '../arrivals'
import { empiricalSolution, motionSolution, solveMotion } from '../solutions'
import { createFlight } from './model'
import { flightObserver } from './observer'
import { integrateFrame, type FlightExposure, type LightSample } from './exposure'
import type { DirectBeam } from './transmission'

const site = { latitudeDeg: 41.8781, longitudeDeg: -87.6298, elevationM: 180 }
const observer = flightObserver(site)
const epoch = Date.UTC(2026, 11, 14, 8, 1, 26, 533)
const entry = createArrivals(837294).between(epoch, epoch + 1, entryRegion(site, 150))[0]!
const flight = createFlight(entry)!
const selected = empiricalSolution(entry)!
const standard = {
  observer,
  utcMs: flight.peakMs,
  flights: [flight],
  appearance: defaultAppearance,
}
function sample(input: FlightExposure, directBeam?: DirectBeam) {
  const signals: Parameters<LightSample>[] = []
  integrateFrame({ ...input, directBeam }, (...args) => signals.push(args), 0.2)
  return signals
}

it('applies direct transmission once to the head, instantaneous light and wake on every path', () => {
  const numerical = motionSolution(solveMotion(entry, 'thermal'))
  const inputs: FlightExposure[] = [
    standard,
    { ...standard, appearance: undefined },
    { ...standard, selected },
    { ...standard, flights: [], selected },
    { ...standard, flights: [numerical], utcMs: numerical.peakMs },
  ]
  for (const input of inputs) {
    const clear = sample(input)
    expect(clear.length).toBeGreaterThan(0)
    expect(sample(input, () => 1)).toEqual(clear)
    expect(sample(input, () => 0)).toEqual([])
    expect(sample(input, () => 0.25)).toEqual(
      clear.map(([enu, h, w, s, ...rest]) => [enu, h / 4, w / 4, s / 4, ...rest]),
    )
  }
  expect(sample(standard, () => 0.5)).toEqual(sample({ ...standard, selected }, () => 0.5))
})

it('integrates a submillisecond opening at fractional UTC, independently of optical tracking', () => {
  const p = selected.sampleMotion(flight.peakMs)!
  const stationary = { ...selected, sampleMotion: () => p }
  const frame = {
    ...standard,
    selected: stationary,
    appearance: { ...defaultAppearance, exposure: exposurePresets.video },
  }
  const t = frame.utcMs
  const gap: DirectBeam = (_, at) => (at >= t - 0.7 && at < t - 0.3 ? 1 : 0)
  const head = (list: Parameters<LightSample>[]) => list.reduce((sum, a) => sum + a[1], 0)
  const openings = sample(frame, gap)
  expect(head(openings) / head(sample(frame))).toBeCloseTo(0.4 / exposurePresets.video.shutterMs, 4)
  // No single refined sweep should extend the bright interval over a full shutter slice.
  expect(openings.length).toBeGreaterThan(1)
  const tracking = {
    ...defaultAppearance,
    exposure: { ...exposurePresets.observation, tracking: true },
  }
  const physical: DirectBeam = (enu, at) =>
    enu.z > observer.direction(selected.sampleMotion(t - 4)!.position).enu.z && at > t - 18
      ? 0.75
      : 0.1
  const fixed = sample({ ...standard, selected }, physical)
  const tracked = sample({ ...standard, selected, appearance: tracking }, physical)
  expect(tracked.map((a) => a[7])).toEqual(fixed.map((a) => a[0]))
  expect(tracked.map((a) => a.slice(1, 4))).toEqual(fixed.map((a) => a.slice(1, 4)))
  expect(tracked.map((a) => a[0])).not.toEqual(fixed.map((a) => a[0]))
})

it('preserves binary terrain clipping and rejects invalid beam fractions', () => {
  const blocked = { ...standard, blocked: () => true }
  expect(
    sample(blocked, () => {
      throw Error('Blocked path reached a cloud sampler')
    }),
  ).toEqual([])
  for (const fraction of [NaN, Infinity, -0.1, 1.01]) {
    expect(() => sample(standard, () => fraction)).toThrow(RangeError)
  }
})
