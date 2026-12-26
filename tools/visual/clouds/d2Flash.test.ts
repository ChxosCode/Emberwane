import { describe, expect, it } from 'vitest'
import { lightingReferences } from '../../../e2e/fixtures/lighting'
import { observeAt } from '../../../src/astronomy/observation'
import { flightObserver } from '../../../src/simulation/flights/observer'
import { motionSolution, solveMotion } from '../../../src/simulation/solutions'
import { defaultStructure } from '../../../src/simulation/clouds/morphology'
import {
  editRegion,
  placeRegion,
  weather,
  type Weather,
} from '../../../src/simulation/clouds/weather'
import { exposurePresets } from '../../../src/simulation/appearance'
import { createObservationLighting } from '../../../src/observer/landscape'
import { environment } from '../../../src/simulation/visibility/environment'
import { cloudFlashLux, cloudFlashScatter } from '../../../src/simulation/illumination/cloudFlash'
import { createCloudOptics } from '../../../src/simulation/clouds/direct'
import { defaultFlash, sampleFlash } from '../../../src/simulation/illumination'
import { createInteractionFlash, generatedFlight, twinEvents } from './d2Flash'

const scene = lightingReferences.D02()
const { site, epochUtcMs } = scene.sky
const observer = flightObserver(site)
const env = environment(observeAt({ site, epochUtcMs }, 0), scene.sky.conditions)
const events = twinEvents()
const flights = events.map((e) => e.solution)
const utcMs = flights[0]!.peakMs
const frame = { utcMs, observer, flights, enhanced: false }
const overcast = weather('overcast', 426, epochUtcMs, { radius: 6371.18 })
const bank: Weather = {
  ...overcast,
  low: { ...overcast.low, base: 1.6, thickness: 0.85, depth: 8, speed: 6 },
  morphology: {
    version: 1,
    generator: 'sculpted',
    low: defaultStructure(),
    high: defaultStructure(),
  },
  artistic: 'evolved',
}

describe('D.2 flash interaction', () => {
  it('restores existing clear-sky illumination with the same two authored entries', () => {
    const capture = createInteractionFlash()
    const historical = createObservationLighting()(events, utcMs, observer, env, () => false)!
    const clear = capture(frame, env, null)!
    expect(clear.field).toEqual(historical.field)
    expect(clear.landscape).toEqual(historical.landscape)
    expect(clear.cloud).toBeNull()
    expect(clear.stats).toMatchObject({ authored: 2, generated: 0, hidden: false, cloudLux: 0 })
    expect(capture(frame, env, weather('clear', 426, epochUtcMs, { radius: 6371.18 }))).toEqual(
      clear,
    )
    expect(capture({ ...frame, utcMs: utcMs + 2000 }, env, bank)).toBeNull()
  })
  it('lets hidden sources illuminate the deck and ground independently of display gain and terrain', () => {
    const capture = createInteractionFlash()
    const cloudy = capture(frame, env, bank, 0.008)!
    expect(cloudy.stats.hidden).toBe(true)
    expect(cloudy.stats.directLux).toBeLessThan(cloudy.stats.clearLux * 0.001)
    expect(cloudy.stats.cloudLux).toBeGreaterThan(0.0001)
    expect(cloudy.landscape.light.baselineLux).toBe(0.008)
    expect(cloudy.landscape.light.scattered[3]).toBeGreaterThan(0)
    const sky = cloudy.cloud!.rgba.slice()
    const shaded = capture({ ...frame, blocked: () => true }, env, bank)!
    expect(shaded.stats.directLux).toBe(0)
    expect(shaded.stats.cloudLux).toBe(cloudy.stats.cloudLux)
    expect(shaded.cloud!.rgba).toEqual(sky)
    capture({ ...frame, utcMs: utcMs - 50 }, env, bank)
    const back = capture({ ...frame, enhanced: true }, env, bank)!
    expect(back.stats).toEqual(cloudy.stats)
    expect(back.cloud!.rgba).toEqual(sky)
    expect(new Set(sky.filter((_, i) => i % 4 === 3)).size).toBeGreaterThan(100)
  })
  it('includes bright compact generated Thermal traces exactly once and excludes ineligible events', () => {
    const capture = createInteractionFlash()
    const model = generatedFlight()
    const generated = motionSolution(solveMotion(model.entry, 'thermal'))
    const view = { ...frame, utcMs: generated.peakMs, flights: [generated] }
    const bright = capture(view, env, bank)!
    expect(bright.stats).toMatchObject({ generated: 1, authored: 0 })
    expect(bright.stats.cloudLux).toBeGreaterThan(0)
    expect(bright.stats.clearLux).toBeCloseTo(
      capture({ ...view, selected: model }, env, bank)!.stats.clearLux,
      9,
    )
    expect(
      capture(
        { ...view, flights: [motionSolution(solveMotion(model.entry, 'classical'))] },
        env,
        bank,
      ),
    ).toBeNull()
    expect(
      capture({ ...view, flights: [{ ...generated, peakIntensity: 2 }] }, env, bank),
    ).toBeNull()
    expect(capture({ ...view, flights: [] }, env, bank)).toBeNull()
  })
  it('adds simultaneous generated and authored illumination before display mapping', () => {
    // Move the compact CL52 trace to the twin crossing for this fixture.
    const solution = generatedFlight()
    const entry = {
      ...solution.entry,
      utcMs: solution.entry.utcMs + Math.round(utcMs - solution.peakMs),
    }
    const generated = motionSolution(solveMotion(entry, 'thermal'))
    const capture = createInteractionFlash()
    const twins = capture(frame, env, bank)!.stats
    const single = capture({ ...frame, flights: [generated] }, env, bank)!.stats
    const together = capture({ ...frame, flights: [...flights, generated] }, env, bank)!
    expect(together.stats).toMatchObject({ authored: 2, generated: 1 })
    expect(together.stats.directLux).toBeCloseTo(twins.directLux + single.directLux, 14)
    expect(together.stats.cloudLux).toBeCloseTo(twins.cloudLux + single.cloudLux, 9)
  })
  it('evaluates the real shutter before integration and preserves the intrinsic light source', () => {
    const s = flights[0]!
    const input = [s, utcMs, observer, defaultFlash, 0.2, exposurePresets.observation] as const
    const original = sampleFlash(...input)
    const times = new Set<number>()
    const dim = sampleFlash(...input, null, undefined, undefined, (_, t) => {
      times.add(t)
      return 0.25
    })
    expect(times.size).toBeGreaterThan(4)
    expect(dim.sources).toEqual(original.sources)
    expect(dim.opticalW).toBe(original.opticalW)
    expect(dim.normalLux).toBeCloseTo(original.normalLux * 0.25, 14)
    expect(dim.horizontalLux).toBeCloseTo(original.horizontalLux * 0.25, 14)
    expect(() => sampleFlash(...input, null, undefined, undefined, () => 2)).toThrow(RangeError)
  })
  it('computes a local cloud response only where a column is present', () => {
    const north = sampleFlash(flights[1]!, utcMs, observer, defaultFlash, 0.2)
    const zenith = { altitudeDeg: 90, azimuthDeg: 0 }
    const ray = { x: 0, y: 1, z: 0 }
    const cut = editRegion(
      placeRegion(bank, 'low', 'clearing', ray, utcMs),
      bank.nextId,
      { radius: 1 },
      utcMs,
    )
    expect(createCloudOptics(cut).ray(ray, utcMs)).toBe(1)
    const through = cloudFlashScatter(north.sources, cut, utcMs, zenith, 0.2)
    expect(through).toEqual({ extraCdM2: 0, airPass: 1 })
    const covered = cloudFlashScatter(north.sources, bank, utcMs, zenith, 0.2)
    expect(covered.extraCdM2).toBeGreaterThan(0)
    expect(covered.airPass).toBeLessThan(1)
    const norm = { x: 0, y: 0, z: 1 }
    const first = cloudFlashLux(north.sources, bank, utcMs, norm, 0.2)
    const sum = cloudFlashLux([...north.sources, ...north.sources], bank, utcMs, norm, 0.2)
    expect(first.extraLux).toBeGreaterThan(0)
    expect(sum.extraLux).toBeCloseTo(2 * first.extraLux, 14)
    expect(sum.airPass).toEqual(first.airPass)
    expect(cloudFlashLux(north.sources, bank, utcMs, { ...norm, z: -1 }, 0.2).extraLux).toBe(0)
  })
})
