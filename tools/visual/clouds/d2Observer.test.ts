import { afterAll, beforeAll, expect, it, vi } from 'vitest'
import { defaultFlash } from '../../../src/simulation/illumination'
import { flights, observer, site } from '../../../src/simulation/illumination/examples'
import {
  compilePerception,
  createStarStudy,
  defaultPerception,
  starDirection,
} from '../../../src/simulation/perception'
import { assessSolution } from '../../../src/simulation/visibility/sightings'
import { weather, placeRegion, editRegion } from '../../../src/simulation/clouds/weather'
import { apertureFlux, visibleSources } from '../../../src/simulation/flights/observer'
import { magnitudeFromIntensity } from '../../../src/simulation/flights/model'
import { perceptionProbability } from '../../../src/simulation/visibility/perception'
import { examples } from '../../../src/observer/examples'
import { createFlightQuery } from '../../../src/simulation/flights/region'
import { cloudEnvironment } from '../../../src/simulation/clouds/environment'
import { environment } from '../../../src/simulation/visibility/environment'
import { observeAt } from '../../../src/astronomy/observation'

import { assessMeteor, recoveryStudy, type ObserverInputs } from './d2Observer'
import { directCrossing, rayAt, moonlitKey } from './measurements'

const star = { hip: 98583, raDeg: 20.024594 * 15, decDeg: 64.820974, magnitude: 5.22 }
let shots: typeof import('./scenes')
let fields: typeof import('./interaction')
beforeAll(async () => {
  vi.stubGlobal('location', { search: '?phase=d2' })
  vi.resetModules()
  shots = await import('./scenes')
  fields = await import('./interaction')
})
afterAll(() => {
  vi.unstubAllGlobals()
  vi.resetModules()
})

function input(sceneId: string): ObserverInputs {
  const scene = shots.scenes.find((s) => s.id === sceneId)!
  const conditions = shots.scenario(scene).sky.conditions
  return {
    sceneId,
    conditions,
    terrain: null,
    star,
    treatment: 'integrated',
    field: fields.interactionField(shots.initialSettings(scene)),
  }
}

it('compares sighting peaks against the direct beam and preserves one draw across treatments', () => {
  for (const scene of ['CL50', 'CL06', 'CL43']) {
    const cfg = input(scene)
    const visible = assessMeteor(cfg)
    const light = directCrossing(cfg.field!, cfg.conditions.extinction)
    const dimmed = assessMeteor({ ...cfg, treatment: 'direct' })
    const clear = assessMeteor({ ...cfg, treatment: 'clear' })
    expect(Math.abs(visible.receivedMs - light.cloudy!.utc)).toBeLessThan(0.5)
    expect(visible.receivedMag).toBeCloseTo(light.cloudy!.magnitude, 3)
    expect(visible.receivedMag).toEqual(dimmed.receivedMag)
    if (scene === 'CL50') expect(Math.abs(visible.bestMs - visible.receivedMs)).toBeGreaterThan(0.1)
    expect(clear.draw).toBe(visible.draw)
    expect(clear.draw).toBe(dimmed.draw)
    expect(visible.seen).toBe(visible.draw < visible.referenceProbability)
    expect(visible.referenceProbability).toBeLessThanOrEqual(visible.probability)
    expect(visible.receivedMag).toBeGreaterThanOrEqual(clear.receivedMag - 0.00001)
  }
})
it('keeps cloud extinction when the manual threshold replaces background estimation', () => {
  const cfg = input('CL06')
  cfg.conditions = { ...cfg.conditions, limit: 6.5 }
  const observed = assessMeteor(cfg)
  const clear = assessMeteor({ ...cfg, treatment: 'clear' })
  expect(observed).toEqual(assessMeteor({ ...cfg, treatment: 'direct' }))
  expect(observed.probability).toBeLessThan(clear.probability)
  expect(observed.receivedMag).toBeGreaterThan(clear.receivedMag)
  expect(assessMeteor({ ...cfg, field: null })).toEqual(clear)
})
it('resolves a narrow, displaced opening between the ordinary sighting probes', () => {
  const cfg = input('CL50')
  const guide = examples.moonlit
  const flight = createFlightQuery(site, guide.seed)(moonlitKey - 1000, moonlitKey + 1000).find(
    (f) => f.entry.id === guide.target.id,
  )!
  const at = flight.peakMs - 93.7
  const w = cfg.field!
  const gap = placeRegion(
    { ...w, regions: [] },
    'low',
    'clearing',
    rayAt(observer.measure(flight, at)),
    at,
  )
  cfg.field = editRegion(gap, w.nextId, { radius: 0.01, softness: 0.07 }, at)
  const observed = assessMeteor(cfg)
  const ref = directCrossing(cfg.field, cfg.conditions.extinction)
  expect(Math.abs(observed.receivedMs - ref.cloudy!.utc)).toBeLessThan(0.5)
  expect(Math.abs(observed.receivedMag - ref.cloudy!.magnitude)).toBeLessThan(0.01)
  expect(observed.receivedMs).toBeLessThan(flight.peakMs - 50)
})
it('accepts generated Thermal and maintains the same physical emission peak', () => {
  const cfg = input('CL52')
  const observed = assessMeteor(cfg)
  const clear = assessMeteor({ ...cfg, treatment: 'clear' })
  expect(observed.emissionMs).toBe(clear.emissionMs)
  expect(observed.receivedMag).toBeGreaterThanOrEqual(clear.receivedMag - 0.0001)
})
it('separates the star crossing and the weather-only baseline from sensitivity loss in both observers', () => {
  const cfg = input('CL51')
  const sample = recoveryStudy(cfg)
  const flash = sample(1797235288297.2683)
  const concealed = sample(flash.peak + 20000)
  const clear = sample(flash.peak + 60000)
  expect(flash.directLux).toBeGreaterThan(0)
  expect(flash.glareLoss).toBeGreaterThan(0)
  expect(concealed.pass!).toBeLessThan(0.2)
  expect(clear.pass!).toBeGreaterThan(0.9)
  expect(concealed.weatherMargin!).toBeLessThan(0)
  expect(clear.weatherMargin!).toBeGreaterThan(0)
  expect(flash.observers[0]!.status).toBe('Flash contrast')
  expect(concealed.observers[0]!.status).toBe('Below baseline')
  expect(clear.observers[0]!.status).toBe('Visible')
  expect(clear.observers[0]!.recovered).toBe(concealed.observers[0]!.recovered)
  expect(concealed.observers[0]!.recovered!).toBeLessThan(concealed.utc)
  expect(concealed.observers[1]!.recovered!).toBeGreaterThan(concealed.utc)
  expect(concealed.observers[1]!.loss).toBeGreaterThan(concealed.observers[0]!.loss)
  expect(sample(flash.peak + 20000)).toEqual(concealed)
}, 15000)
it('retains scattered illumination when the sky blocks the direct flash', () => {
  const cfg = input('CL46')
  const sample = recoveryStudy(cfg)
  const at = sample(1797235288297.2683)
  expect(at.diffuseLux).toBeGreaterThan(0)
  expect(at.directLux).toBeLessThan(at.diffuseLux)
}, 15000)

it('updates the star margin at each weather instant without retaining a stale catalog projection', () => {
  const cfg = input('CL51')
  const t = 1797235288297.2683
  const env = cloudEnvironment(
    environment(observeAt({ site, epochUtcMs: t }, 0), cfg.conditions),
    cfg.field,
    t,
  )
  const gaze = starDirection(star, env)
  const settings = { ...defaultPerception, gaze }
  const h = compilePerception(flights.trial, observer, env, defaultFlash, settings)
  const study = createStarStudy([star])
  const sample = (ms: number) => study(env, settings, h.sample(ms), null, [], star)
  const visible = sample(t)
  const covered = sample(t + 20000)
  expect(visible.baselineCount).toBe(1)
  expect(covered.baselineCount).toBe(0)
  expect(covered.target!.blocked).toBe(false)
  expect(covered.target!.marginMag).toBeCloseTo(covered.margins[0]!, 4)
  expect(sample(t)).toEqual(visible)
})

it('attenuates separated groups before summing source flux and aperture contrasts', () => {
  const flight = flights.combined
  const cfg = input('CL52')
  const env = cloudEnvironment(
    environment(observeAt({ site, epochUtcMs: flight.peakMs }, 0), {
      ...cfg.conditions,
      limit: 5.5,
    }),
    weather('broken', 61, flight.entry.utcMs, { radius: 6371.18 }),
    flight.peakMs,
  )
  const sighting = assessSolution(flight, observer, env)
  const at = (utc: number) =>
    visibleSources(observer, flight.system!, utc, env.conditions.extinction).map((source) => ({
      ...source,
      flux: source.flux * env.clouds!.optics.beam(source.enu, utc),
    }))
  const total = at(sighting.receivedMs).reduce((n, x) => n + x.flux, 0)
  expect(sighting.receivedMag).toBeCloseTo(magnitudeFromIntensity(total), 6)
  const groups = at(sighting.bestMs)
  const best = Math.max(...groups.map((x) => apertureFlux(x, groups)))
  expect(sighting.probability).toBeCloseTo(
    perceptionProbability(5.5 + env.conditions.extinction - magnitudeFromIntensity(best)),
    6,
  )
}, 15000)
