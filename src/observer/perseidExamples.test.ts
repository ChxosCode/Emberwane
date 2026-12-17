import { expect, it } from 'vitest'
import { observeAt } from '../astronomy/observation'
import { maskFixture } from '../landscapes/maskFixture'
import { obstructionFor } from '../landscapes/obstruction'
import { createFlight } from '../simulation/flights/model'
import { flightObserver } from '../simulation/flights/observer'
import { perseidShower } from '../simulation/showers'
import { solveMotion } from '../simulation/solutions'
import { environment } from '../simulation/visibility/environment'
import { assessFlight } from '../simulation/visibility/sightings'
import { regionAt } from './celestialTargets'
import { skyProjection } from './celestialGeometry'
import { createEntryView, streamSky } from './entries'
import { exampleEntry, exampleHomeView, initialObservation } from './examples'

it('opens the same Pegasus crossing for both Perseid guides and derives each peak from the model', () => {
  const watch = initialObservation('watchPerseids')
  expect(watch.shower).toBe(perseidShower)
  expect(watch).toMatchObject({
    landscapeId: 'open-prairie',
    seed: 837294,
    model: 'empirical',
    view: { azimuth: 180, altitude: 60, fov: 72 },
    rate: 1,
    playing: true,
    enhanced: false,
    spectral: false,
    minimumMg: 0.022,
  })
  expect(exampleHomeView('watchPerseids')).toEqual(watch.view)
  expect(initialObservation('inspectPerseid')).toEqual({ ...watch, playing: false })
  const observation = watch.observation!
  const { site, epochUtcMs } = observation
  expect(epochUtcMs).toBe(Date.UTC(2026, 7, 13, 8, 18, 15))
  const sky = streamSky(observeAt(observation, 7, watch.shower))
  const { timeline } = createEntryView(
    site,
    epochUtcMs,
    watch.seed,
    true,
    watch.shower,
  )(epochUtcMs, sky.solarLongitudeJ2000Deg, watch.minimumMg)
  const entry = exampleEntry(timeline, 'watchPerseids')!
  expect(entry.id).toBe('PER.1.v1.837294.stream.2ydbn2.-38.-4.1')
  expect(entry.utcMs).toBe(epochUtcMs + 6488)
  expect(exampleEntry(timeline, 'inspectPerseid')).toBe(entry)
  expect(exampleEntry(timeline, 'watch')).toBeUndefined()
  expect(exampleEntry([{ ...entry, utcMs: entry.utcMs + 1 }], 'inspectPerseid')).toBeUndefined()
  const flight = createFlight(entry, watch.shower)!
  expect(Math.round(flight.peakMs - epochUtcMs)).toBe(7000)
  for (const [model, offsetMs] of [
    ['classical', 7357],
    ['thermal', 7207],
  ] as const) {
    const peak = solveMotion(entry, model).light.peak!
    // Like the UTC clock, Date clips fractional milliseconds.
    expect(new Date(entry.utcMs + 1000 * peak.elapsedS).getTime() - epochUtcMs).toBe(offsetMs)
  }

  const observer = flightObserver(site)
  const env = environment(sky, watch.conditions)
  const blocked = obstructionFor(maskFixture(watch.landscapeId))
  const event = assessFlight(flight, observer, env, blocked)
  expect(event.seen).toBe(true)
  expect(event.receivedMag).toBeCloseTo(-1.24, 2)
  expect(regionAt(env, observer.measure(flight, flight.peakMs)).name).toBe('Pegasus')
  // The extrema of the projected straight path occur at its ends.
  for (const time of [flight.onsetMs, flight.peakMs, flight.endMs]) {
    const direction = observer.measure(flight, time)
    expect(blocked(direction)).toBe(false)
    for (const aspect of [1280 / 800, 390 / 844, 844 / 390]) {
      const point = skyProjection(watch.view, direction, aspect)!
      expect(Math.abs(point.x)).toBeLessThan(0.5)
      expect(Math.abs(point.y)).toBeLessThan(0.6)
    }
  }
})
