import { expect, it } from 'vitest'
import { createIdentities } from '../astronomy/identities'
import { observeAt } from '../astronomy/observation'
import { exampleEntry, initialObservation } from './examples'
import { parseCatalog } from '../renderer/catalog'
import stars from '../assets/catalog-hyg41.csv?raw'
import { maskFixture } from '../landscapes/maskFixture'
import { obstructionFor } from '../landscapes/obstruction'
import { environment } from '../simulation/visibility/environment'
import { flightObserver } from '../simulation/flights/observer'
import { createEntryView, streamSky } from './entries'
import { appearanceMargin, regionAt, skyTargets } from './celestialTargets'
import { fitSky, skyTurn, skyProjection, separation, flightTrace } from './celestialGeometry'
import { empiricalSolution } from '../simulation/solutions'
import { testShower, testSite, testEpoch } from '../simulation/showers/fixture'

const ids = createIdentities(parseCatalog(stars))
const context = initialObservation('watch')
const blocked = obstructionFor(maskFixture('mountain-valley'))
const sky = observeAt(context.observation!, 7.462)
const env = environment(streamSky(sky))
const options = {
  ids,
  env,
  display: { planets: true, milkyWay: true, appearance: 'natural', twinkling: true } as const,
  active: true,
  blocked,
  view: context.view,
  aspect: 1.6,
}

it('uses the active definition for finder results, seasonal guides and stellar separation', () => {
  const calendar = observeAt({ site: testSite, epochUtcMs: testEpoch }, 0, testShower)
  const observation = streamSky(calendar)
  const sky = skyTargets({ ...options, env: environment(observation) })
  const guide = skyTargets({ ...options, env: environment(calendar), active: false })
  expect(
    sky
      .results('')
      .slice(0, 3)
      .map((t) => t.id),
  ).toEqual(['radiant', 'constellation:Cen', 'star:71683'])
  expect(sky.results('Southern Test')[0]).toMatchObject({
    name: 'Southern Test radiant',
    subtitle: 'Fixture · Mean stream',
  })
  expect(guide.resolve('radiant')?.subtitle).toBe('Test calendar · Calendar guide')
  expect(sky.resolve('star:71683')?.distanceDeg).toBeCloseTo(
    separation(sky.resolve('star:71683')!.position!, observation.radiant!),
    8,
  )
  expect(sky.results('Geminid')).toEqual([])
  expect(observation.geminids).toBeNull()
})

it('separates selection, active radiant source and the actual flight line', () => {
  const { resolve, results } = skyTargets(options)
  expect(results('Gem')[0]?.name).toBe('Gemini')
  expect(results('HIP 36850')[0]?.name).toBe('Castor')
  const castor = resolve('star:36850')!,
    mean = resolve('radiant')!
  expect(castor.distanceDeg).toBeCloseTo(0.472, 3)
  expect(mean.constellation).toBe('Gemini')
  expect(mean.subtitle).toContain('GMN')
  const calendar = skyTargets({ ...options, active: false, env: environment(sky) }).resolve(
    'radiant',
  )!
  expect(calendar.subtitle).toContain('IMO')
  expect(separation(mean.position!, calendar.position!)).toBeCloseTo(1.55, 2)
  const { site, epochUtcMs } = context.observation!
  const entries = createEntryView(site, epochUtcMs, context.seed)(
    sky.utcMs,
    sky.solarLongitudeJ2000Deg,
    0.2,
  )
  const f = empiricalSolution(exampleEntry(entries.timeline)!)!
  const observer = flightObserver(site)
  const p = observer.measureSolution(f, sky.utcMs)!
  const path = flightTrace(f, observer)!
  expect(regionAt(env, p).name).toBe('Cepheus')
  expect(separation(p, mean.position!)).toBeCloseTo(52.59, 2)
  expect(separation(path.direction, mean.position!)).toBeCloseTo(0.576, 3)
})

it('search is independent of a hidden layer, the horizon, terrain and observer settings', () => {
  const state = skyTargets({ ...options, display: { ...options.display, planets: false } })
  expect(state.resolve('planet:Jupiter')).toMatchObject({
    visible: false,
    canCenter: true,
    status: 'Planets hidden',
    constellation: 'Leo',
  })
  // Arcturus starts behind the eastern conifers in the full-turn valley.
  const opening = skyTargets({
    ...options,
    env: environment(streamSky(observeAt(context.observation!, 0))),
  })
  expect(opening.resolve('star:69673')).toMatchObject({
    visible: false,
    status: 'Behind landscape',
  })
  expect(state.resolve('star:69673')?.status).toBe('Behind landscape')
  const arcturusAt = (seconds: number) =>
    skyTargets({
      ...options,
      env: environment(streamSky(observeAt(context.observation!, seconds))),
    }).resolve('star:69673')?.status
  expect(arcturusAt(990)).toBe('Behind landscape')
  expect(arcturusAt(1050)).toBe('Above horizon')
  expect(state.resolve('moon')?.canCenter).toBe(false)
  const south = initialObservation('galaxy')
  const july = skyTargets({
    ...options,
    env: environment(observeAt(south.observation!, 0)),
    active: false,
  })
  expect(july.resolve('radiant')).toMatchObject({ canCenter: false, status: 'Out of season' })
  expect(july.resolve('galactic')?.constellation).toBe('Sagittarius')
  const v = state.resolve('star:36850')!.position!
  const altered = environment(env.sky, {
    ...env.conditions,
    sensitivity: -2,
    limit: 1,
    observerSeed: 83,
  })
  expect(appearanceMargin(env, v, 1.58, false)).toBe(appearanceMargin(altered, v, 1.58, false))
})

it('fits Gemini into landscape and portrait, crossing north without turning the long way', () => {
  const target = skyTargets(options).resolve('constellation:Gem')!
  expect(target.vertices.length).toBeGreaterThan(10)
  for (const [w, h] of [
    [1280, 800],
    [390, 844],
    [568, 320],
  ] as const) {
    const { partial, view } = fitSky(target.vertices, w, h, 0.21, 0.15)!
    expect(partial).toBe(false)
    for (const p of target.vertices) {
      const { x, y } = skyProjection(view, p, w / h)!
      expect(Math.abs(x)).toBeLessThan(0.821)
      expect(y).toBeLessThan(0.701)
      expect(y).toBeGreaterThan(-0.581)
    }
  }
  const origin = { azimuth: 359, altitude: 50, fov: 55 }
  const targetView = { azimuth: 1, altitude: 50, fov: 30 }
  const mid = skyTurn(origin, targetView, 0.5)
  expect(Math.min(mid.azimuth, 360 - mid.azimuth)).toBeLessThan(0.01)
  expect(skyTurn(origin, targetView, 1)).toEqual(targetView)
  const pole = skyTurn(origin, { ...origin, azimuth: 179 }, 0.5)
  expect(pole.altitude).toBeCloseTo(90, 6)
  expect(Number.isFinite(pole.azimuth)).toBe(true)
  expect(fitSky([{ azimuthDeg: 80, altitudeDeg: -1 }], 450, 800)).toBeNull()
})
