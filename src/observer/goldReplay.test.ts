import { expect, it } from 'vitest'
import { guidedObservations } from '../../docs/gold/pre-gold/manifest.json'
import { maskFixture } from '../landscapes/maskFixture'
import { obstructionFor } from '../landscapes/obstruction'
import { compileComposition, compositionProfiles } from '../simulation/composition'
import { integrateFrame, LIGHT_HISTORY_MS, type SkyFlight } from '../simulation/flights/exposure'
import { createNumericalSky } from '../simulation/flights/numericalSky'
import { flightObserver } from '../simulation/flights/observer'
import { createFlightQuery } from '../simulation/flights/region'
import { defaultFlash, sampleFlash } from '../simulation/illumination'
import { compilePerception, defaultPerception } from '../simulation/perception'
import { showerKey } from '../simulation/showers'
import {
  motionSolution,
  numericalSolution,
  solveTrace,
  traceTransfers,
  type FlightSolution,
} from '../simulation/solutions'
import { validateDiagnosticTrace, validateMotionTrace } from '../simulation/solutions/validation'
import { compileTrain, defaultTrain, sampleTrain } from '../simulation/trains'
import { defaultConditions, type Environment } from '../simulation/visibility/environment'
import { assessSolution, environmentAtPeak } from '../simulation/visibility/sightings'
import { createEntryView } from './entries'
import { examples, exampleEntry } from './examples'

const { site, seed, events } = guidedObservations
const observer = flightObserver(site)
const blocked = obstructionFor(maskFixture('open-prairie'))
const { extinction } = defaultConditions
const lighting = { ...defaultFlash, mode: 'physical' as const }

function consequences(f: FlightSolution, env: Environment) {
  const { peakMs, endMs } = f
  const flash = sampleFlash(f, peakMs, observer, lighting, extinction, undefined, null, blocked)
  const record = compileTrain(compileComposition(f, compositionProfiles.ci))
  const train = sampleTrain(record, endMs + 60_000, defaultTrain, observer, extinction, blocked)
  const settings = { ...defaultPerception, gaze: flash.direction! }
  const history = compilePerception(f, observer, env, lighting, settings, blocked)
  return { flash: flash.normalLux, train: train.flux, recovery: history.sample(endMs + 5000) }
}

function shot(flights: readonly SkyFlight[], utcMs: number) {
  let light = 0
  integrateFrame(
    { observer, flights, utcMs, blocked },
    (_, head, wake) => {
      light += head + wake
    },
    extinction,
  )
  return { ids: flights.map((f) => f.entry.id), light }
}

function finish<T>(task: Generator<number, T>) {
  let step = task.next()
  while (!step.done) step = task.next()
  return step.value
}

it.each(['watch', 'watchPerseids'] as const)(
  'reproduces the pre-Gold %s event across eviction, interruption and replay',
  (guide) => {
    const { shower, observation, target } = examples[guide]
    const reference = events.find((e) => e.shower === showerKey(shower))!
    const { minimumMg, peakUtc } = reference
    expect(observation).toEqual({ site, epochUtcMs: Date.parse(reference.watchStartUtc) })
    expect(examples[guide].seed).toBe(seed)
    expect(shower.defaults.minimumMg).toBe(minimumMg)
    const local = createEntryView(site, observation.epochUtcMs, seed, true, shower)
    const timeline = local(target.utcMs, 0, minimumMg)
    const entry = exampleEntry(timeline.timeline, guide)!
    expect(entry.id).toBe(reference.id)
    expect(entry.utcMs).toBe(Date.parse(reference.crossingUtc))
    expect(entry.massMg).toBe(reference.massMg)
    expect(entry.relativeKmS).toBe(reference.airRelativeKmS)

    const query = createFlightQuery(site, seed, shower)
    function empirical() {
      const peak = Date.parse(peakUtc.empirical)
      const flights = query(peak - LIGHT_HISTORY_MS, peak)
      const selected = flights.find((f) => f.entry.id === entry.id)!
      expect(new Date(selected.peakMs).toISOString()).toBe(peakUtc.empirical)
      return shot(flights, selected.peakMs)
    }
    const first = empirical()
    expect(first.light).toBeGreaterThan(0)
    const later = entry.utcMs + 3_600_000
    query(later, later + 60_000)
    expect(empirical()).toEqual(first)

    for (const model of ['classical', 'thermal'] as const) {
      const diagnostic = solveTrace(entry, model)
      const detail = numericalSolution(diagnostic)
      expect(new Date(detail.peakMs).toISOString()).toBe(peakUtc[model])
      const env = environmentAtPeak(detail, site, defaultConditions, shower)
      const limits = { startMs: detail.peakMs, endMs: detail.peakMs, minimumMg }
      const sky = (bytes?: number) =>
        createNumericalSky(site, seed, model, bytes, 'reference', 0, 'intact', shower)
      function exposure(engine: ReturnType<typeof sky>) {
        const page = structuredClone(finish(engine.exposure(limits)))
        const flights = page.traces.map((t) => {
          validateMotionTrace(t)
          return motionSolution(t)
        })
        const selected = flights.find((f) => f.entry.id === entry.id)!
        expect(selected.peakMs).toBe(detail.peakMs)
        expect(selected.termination).toBe(detail.termination)
        expect(selected.sampleMotion(detail.peakMs)).toEqual(detail.sampleMotion(detail.peakMs))
        expect(assessSolution(selected, observer, env, blocked)).toEqual(
          assessSolution(detail, observer, env, blocked),
        )
        return shot(flights, detail.peakMs)
      }
      const cached = sky(),
        evicted = sky(1)
      const cold = exposure(cached)
      expect(cold.light).toBeGreaterThan(0)
      expect(exposure(cached)).toEqual(cold)
      expect(cached.stats().hits).toBeGreaterThan(0)
      // Discard a request after one solve, exactly as the worker does.
      // The one-byte test budget forces all trajectories out of the cache.
      for (const progress of evicted.exposure(limits)) {
        if (progress > 0) break
      }
      expect(evicted.stats().solves).toBe(1)
      expect(exposure(evicted)).toEqual(cold)
      expect(evicted.stats().evictions).toBeGreaterThan(0)
      expect(exposure(evicted)).toEqual(cold)

      if (model === 'thermal') {
        const before = consequences(detail, env)
        expect(before.flash).toBeGreaterThan(0)
        expect(before.train).toBeGreaterThan(0)
        expect(before.recovery.exposureLuxS).toBeGreaterThan(0)
        const transferred = structuredClone(diagnostic, { transfer: traceTransfers(diagnostic) })
        validateDiagnosticTrace(transferred)
        expect(consequences(numericalSolution(transferred), env)).toEqual(before)
      }
    }
  },
  20000,
)
