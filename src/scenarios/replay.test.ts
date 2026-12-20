import { expect, it } from 'vitest'
import { guidedObservations } from '../../docs/gold/pre-gold/manifest.json'
import { observeAt } from '../astronomy/observation'
import { maskFixture } from '../landscapes/maskFixture'
import { obstructionFor } from '../landscapes/obstruction'
import { createEntryView } from '../observer/entries'
import { initialObservation } from '../observer/examples'
import { createFlight } from '../simulation/flights/model'
import { flightObserver } from '../simulation/flights/observer'
import { resolveDefaults, showerKey } from '../simulation/showers'
import { solveMotion } from '../simulation/solutions'
import { assessFlight, environmentAtPeak } from '../simulation/visibility/sightings'
import { createScenario, resolveScenario, type ScenarioValues } from './index'

function watch(id: 'watch' | 'watchPerseids'): ScenarioValues {
  const guide = initialObservation(id)
  const { epochUtcMs, site } = guide.observation!
  return {
    sky: {
      epochUtcMs,
      site,
      landscapeId: guide.landscapeId,
      shower: { id: guide.shower.id, version: guide.shower.version },
      seed: guide.seed,
      model: guide.model,
      profile: guide.profile,
      structure: guide.structure,
      minimumMg: guide.minimumMg,
      conditions: guide.conditions,
    },
    presentation: {
      entries: guide.entries,
      flights: guide.flights,
      paths: guide.paths,
      enhanced: guide.enhanced,
      spectral: guide.spectral,
      optics: guide.optics,
      appearance: 'natural',
      milkyWay: true,
      planets: true,
      twinkling: null,
      grassMotion: null,
    },
    opening: {
      time: { kind: 'absolute', utcMs: epochUtcMs },
      view: guide.view,
      rate: guide.rate,
      autoplay: guide.playing,
    },
  }
}

function roundTrip(input: ScenarioValues) {
  const created = createScenario(input)
  if (!created.ok) throw new Error(JSON.stringify(created.issues))
  const replay = resolveScenario(JSON.parse(JSON.stringify(created.scenario)))
  if (!replay.ok) throw new Error(JSON.stringify(replay.issues))
  expect(replay.scenario).toStrictEqual(created.scenario)
  expect(replay.scenario).toMatchObject(input)
  return replay
}

it.each(['watch', 'watchPerseids'] as const)(
  'recovers the %s crossing and all three configured peaks from plain values',
  (id) => {
    const original = watch(id)
    const { scenario, resolved } = roundTrip(original)
    const { sky } = scenario
    const { shower, landscape, openingUtcMs } = resolved
    const reference = guidedObservations.events.find((event) => event.shower === showerKey(shower))!
    expect(openingUtcMs).toBe(Date.parse(reference.watchStartUtc))
    expect(landscape.id).toBe('open-prairie')
    const observation = observeAt(sky, 0, shower)
    const entries = createEntryView(sky.site, sky.epochUtcMs, sky.seed, true, shower)
    const { timeline } = entries(openingUtcMs, observation.solarLongitudeJ2000Deg, sky.minimumMg)
    const entry = timeline.find((event) => event.id === reference.id)!
    expect(entry).toMatchObject({
      utcMs: Date.parse(reference.crossingUtc),
      massMg: reference.massMg,
      relativeKmS: reference.airRelativeKmS,
    })
    const flight = createFlight(entry, shower)!
    expect(new Date(flight.peakMs).toISOString()).toBe(reference.peakUtc.empirical)

    // Use the guide's observing field, which faces south for the Perseids.
    const observer = flightObserver(sky.site)
    const env = environmentAtPeak(flight, sky.site, sky.conditions, shower)
    const blocked = obstructionFor(maskFixture(landscape.id))
    expect(assessFlight(flight, observer, env, blocked).seen).toBe(true)

    // Each variant is a newly configured sky, not a modification of a saved
    // version stamp. Changing the solver preserves the physical crossing.
    for (const model of ['classical', 'thermal'] as const) {
      const replay = roundTrip({ ...original, sky: { ...original.sky, model } })
      const config = replay.scenario.sky
      const stream = replay.resolved.shower
      const view = createEntryView(config.site, config.epochUtcMs, config.seed, false, stream)
      const events = view(openingUtcMs, observation.solarLongitudeJ2000Deg, config.minimumMg)
      const match = events.timeline.find((event) => event.id === reference.id)!
      expect(match).toEqual(entry)
      const defaults = resolveDefaults(stream, match.populationId, config.profile, config.structure)
      expect(defaults.structure).toBe('intact')
      const peak = solveMotion(match, model, defaults.profile).light.peak!
      expect(new Date(match.utcMs + 1000 * peak.elapsedS).toISOString()).toBe(
        reference.peakUtc[model],
      )
    }
  },
)

it('preserves the modeled observer when the creator turns away and opens at the Perseid peak', () => {
  const guide = watch('watchPerseids')
  const { scenario, resolved } = roundTrip({
    ...guide,
    opening: {
      ...guide.opening,
      time: { kind: 'relative', offsetMs: 7000 },
      view: { ...guide.opening.view, azimuth: 0 },
      autoplay: false,
    },
  })
  expect(resolved.openingUtcMs).toBe(Date.UTC(2026, 7, 13, 8, 18, 22))
  expect(scenario.opening.view.azimuth).toBe(0)
  expect(scenario.sky.conditions.azimuthDeg).toBe(180)
})
