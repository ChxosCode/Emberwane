import { assert, expect, it } from 'vitest'
import csv from '../assets/catalog-hyg41.csv?raw'
import { createIdentities } from '../astronomy/identities'
import { observeAt } from '../astronomy/observation'
import { parseCatalog } from '../renderer/catalog'
import { auroraScience, referenceAurora } from '../simulation/aurora/config'
import { defaultClouds, resolveClouds } from '../simulation/clouds/config'
import { cloudEnvironment } from '../simulation/clouds/environment'
import { createFlight } from '../simulation/flights/model'
import { geometricIntensity, receivedMagnitude } from '../simulation/flights/observer'
import { flights, small, site, observer } from '../simulation/illumination/examples'
import { exposurePresets } from '../simulation/appearance'
import { appearanceReading } from '../simulation/appearance/diagnostics'
import {
  defaultConditions,
  environment,
  observingConditions,
} from '../simulation/visibility/environment'
import {
  assessSolution,
  createSightings,
  environmentAtPeak,
  weatherReportFilter,
} from '../simulation/visibility/sightings'
import { clearHorizon } from './terrain'
import { viewedFlights } from './inspectionView'
import { metricValue } from './plot'
import { createSkyTasks } from './skyTasks'
import { reportSource, skyStamp } from './skyProtocol'
import { summarize } from './skyReport'
import { validateSkyResponse } from './skyValidation'
import { locateAurora } from './useAurora'
import { skyTargets } from './celestialTargets'

const seed = 837294
const start = Date.UTC(2026, 11, 14, 8)
const field = resolveClouds({ ...defaultClouds(), enabled: true }, start, site.elevationM)!
const controls = { conditions: defaultConditions, atmosphere: 2 } as const
const clear = observingConditions(controls)
const cloudy = observingConditions(controls, null, field)
const opaque = { ...field, low: { ...field.low, coverage: 100, depth: 100 } }

it('keeps an obscured star identifiable and separates a hidden aurora from an absent one', () => {
  const ids = createIdentities(parseCatalog(csv))
  const sky = observeAt({ site, epochUtcMs: start }, 0)
  const castor = skyTargets({
    ids,
    env: environment(sky, observingConditions(controls, null, opaque)),
    display: { planets: true, milkyWay: true, appearance: 'natural', twinkling: false },
    active: true,
    blocked: () => false,
    view: { azimuth: 0, altitude: 40, fov: 65 },
    aspect: 1.6,
  }).resolve('star:36850')
  expect(castor).toMatchObject({
    name: 'Castor',
    status: 'Hidden by clouds',
    visible: false,
    canCenter: true,
  })
  const alaska = observeAt(
    {
      site: { latitudeDeg: 61, longitudeDeg: -148, elevationM: 100 },
      epochUtcMs: start + 7200000,
    },
    0,
  )
  const aurora = auroraScience({ ...referenceAurora(), enabled: true })
  const env = environment(alaska, observingConditions(controls, aurora, opaque))
  expect(locateAurora(env.clouds!.base, alaska.utcMs, () => false).target).toBeTruthy()
  expect(locateAurora(env, alaska.utcMs, () => false)).toMatchObject({
    target: null,
    status: 'Clouds hide the display.',
  })
  expect(locateAurora(env, alaska.utcMs, () => true).status).toBe(
    'The landscape hides the display.',
  )
})

it('reuses the scientific field at each requested time without stacking weather on the clear base', () => {
  const sky = observeAt({ site, epochUtcMs: start }, 0)
  const t = start + 750.125
  const parameter = environment(sky, cloudy, t)
  const reference = cloudEnvironment(environment(sky, clear), field, t)
  expect(parameter.clouds?.utcMs).toBe(t)
  expect(parameter.clouds?.base.conditions.weather).toBeUndefined()
  expect(parameter.conditions.weather).toBe(field)
  for (const dt of [0, 20000, -0.25, 0]) {
    const d = { azimuthDeg: 23, altitudeDeg: 24 }
    expect(parameter.sample(d, t + dt)).toEqual(reference.sample(d, t + dt))
    expect(cloudEnvironment(parameter, field, t + dt).sample(d)).toEqual(
      reference.sample(d, t + dt),
    )
  }
  expect(cloudEnvironment(parameter, null).sample(sky.sun)).toEqual(
    environment(sky, clear).sample(sky.sun),
  )
})

it('blocks a hidden meteor for hit testing and the shutter without changing the geometric flight', () => {
  const flight = createFlight(small)!
  const t = flight.peakMs
  const conditions = observingConditions(
    { ...controls, conditions: { ...defaultConditions, limit: 7 } },
    null,
    opaque,
  )
  const env = environmentAtPeak(flight, site, conditions)
  const plain = env.clouds!.base
  const project = () => ({ x: 20, y: 30 })
  expect(viewedFlights([flight], observer, project, clearHorizon, plain, t)).not.toHaveLength(0)
  expect(viewedFlights([flight], observer, project, clearHorizon, env, t)).toHaveLength(0)
  const hidden = assessSolution(flight, observer, env)
  expect(hidden.cloudObscured).toBe(true)
  expect(hidden.probability).toBe(0)
  expect(Number.isFinite(hidden.receivedMag)).toBe(true)
  const heat = flights.reference
  const instant = heat.peakMs
  const power = geometricIntensity(observer, heat, instant)
  const received = appearanceReading(
    heat,
    observer,
    instant,
    0.2,
    exposurePresets.instant,
    undefined,
    undefined,
    env.clouds!.optics.beam,
  )
  expect(received.flux).toBeLessThan(power * 1e-8)
  expect(geometricIntensity(observer, heat, instant)).toBe(power)
})

it('keeps cursor and graph readings aligned for independently attenuated fragments', () => {
  const flight = flights.combined
  const env = environmentAtPeak(flight, site, cloudy)
  const optics = env.clouds!.optics
  const times = [flight.peakMs, flight.peakMs + 0.125, flight.peakMs]
  for (const utcMs of times) {
    const sample = flight.sample(utcMs)!
    const mag = receivedMagnitude(observer, flight, utcMs, 0.2, undefined, optics)
    expect(
      metricValue('received', sample, observer, 0.2, clearHorizon, { optics, utcMs }),
    ).toBeCloseTo(mag, 8)
  }
})

it('stamps weather only on reports and matches an exhaustive search after cancellation and a clear replay', () => {
  const config = {
    site,
    seed,
    model: 'empirical',
    profile: 'reference',
    structure: 'intact',
    terrain: clearHorizon,
  } as const
  const startMs = start - 8000,
    earliestUtcMs = start + 51000
  const params = { ...config, startMs, earliestUtcMs, minimumMg: 0.2 }
  const task = createSkyTasks(config)
  const job = { kind: 'report', request: { ...params, conditions: cloudy } } as const
  const previous = { kind: 'report', request: { ...params, conditions: clear } } as const
  expect(skyStamp(config, job, 0, 0)).not.toEqual(skyStamp(config, previous, 0, 0))
  const interrupted = task(job)
  expect(interrupted.next().done).toBe(false)
  const run = task(job)
  let step = run.next()
  while (!step.done) step = run.next()
  assert(step.value.kind === 'report')
  validateSkyResponse(config, job, step.value)
  const matches = createSightings(site, seed)(earliestUtcMs, startMs + 60000, cloudy, 0.2)
  expect(step.value.report).toEqual({
    ...summarize(startMs, matches),
    source: reportSource(job.request, 0),
  })
  expect(task(previous).next().value).not.toEqual(step.value)
  expect(task(job).next().value).toEqual(step.value)
}, 15000)

it('never rejects a possible brightness winner or a detectable path for a manual clouded sky', () => {
  const conditions = { ...cloudy, limit: 6.5 }
  const filter = weatherReportFilter(observer, conditions)
  const samples = createSightings(site, seed)(start, start + 2000, { ...clear, limit: 6.5 })
  filter.record(3)
  let rejected = 0
  for (const sample of samples) {
    if (filter.include(sample.flight)) continue
    rejected++
    expect(sample.receivedMag).toBeGreaterThan(3)
    expect(sample.probability).toBe(0)
  }
  expect(rejected).toBeGreaterThan(0)
})
