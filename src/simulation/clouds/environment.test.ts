import { expect, it } from 'vitest'
import { observeAt } from '../../astronomy/observation'
import { horizontalToEnu } from '../../astronomy/frames'
import { referenceAurora, auroraScience } from '../aurora/config'
import { createSurfaceModel, surfaceDisks } from '../surfaces/lighting'
import { environment, defaultConditions, luminance, stellarLimit } from '../visibility/environment'
import { cloudEnvironment, createCloudLighting } from './environment'
import { cloudDirection } from './direct'
import { defaultStructure } from './morphology'
import { editRegion, placeRegion, weather, type Pattern, type Weather } from './weather'

const chicago = { latitudeDeg: 41.8781, longitudeDeg: -87.6298, elevationM: 180 }
const utc = Date.UTC(2026, 11, 14, 8)
const sky = (year: number, hour: number, site = chicago) =>
  observeAt({ site, epochUtcMs: Date.UTC(year, 11, 14, hour) }, 0)
const night = sky(2026, 8)
const moon = sky(2024, 8)
const day = sky(2026, 17)
const clear = environment(night)
const evolved = (pattern: Pattern, seed = 153, at = utc): Weather => ({
  ...weather(pattern, seed, at, { radius: 6371.18 }),
  artistic: 'evolved',
  morphology: {
    version: 1,
    generator: 'sculpted',
    low: defaultStructure(),
    high: defaultStructure(),
  },
})
const overcast = evolved('overcast')
const zenith = { azimuthDeg: 0, altitudeDeg: 90 }

it('preserves exact open sky, strips old weather on reset, and leaves direct-only background unchanged', () => {
  const empty = evolved('clear')
  expect(cloudEnvironment(clear, null)).toBe(clear)
  expect(cloudEnvironment(clear, empty)).toBe(clear)
  const placed = placeRegion(empty, 'low', 'cloud', { x: 0, y: 1, z: 0 }, utc)
  const direct = cloudEnvironment(clear, placed, utc, 'direct')
  expect(direct.zenith).toEqual(clear.zenith)
  expect(direct.clouds!.optics.ray({ x: 0, y: 1, z: 0 }, utc)).toBeLessThan(0.9)
  expect(cloudEnvironment(direct, empty)).toBe(clear)
  const compute = createCloudLighting()
  const blank = compute(clear, null, utc)
  expect(compute(clear, empty, utc)).toEqual(blank)
  expect(blank).toMatchObject({
    sun: 1,
    moon: 1,
    aurora: 1,
    diffuse: 1,
    direct: 1,
    cityReturn: 0,
    diskFill: 0,
  })
  expect(blank.clearLux).toBe(blank.baselineLux)
  expect(() => compute(clear, empty, NaN)).toThrow()
  expect(() => cloudEnvironment(clear, overcast, NaN)).toThrow()
})

it('dims the remote night while returning bounded artificial light to an urban observer', () => {
  const rural = environment(night, { ...defaultConditions, skyMag: 22 })
  const urban = environment(night, { ...defaultConditions, skyMag: 17 })
  const dark = cloudEnvironment(rural, overcast)
  const lit = cloudEnvironment(urban, overcast)
  const high = cloudEnvironment(urban, { ...overcast, low: { ...overcast.low, base: 2.5 } })
  expect(dark.zenith.skyMag).toBeGreaterThan(rural.zenith.skyMag)
  expect(dark.zenith.limit).toBeGreaterThan(rural.zenith.limit)
  expect(lit.zenith.skyMag).toBeLessThan(high.zenith.skyMag)
  expect(lit.zenith.limit).toBeLessThan(urban.zenith.limit)
  expect(lit.zenith.limit).toBeCloseTo(stellarLimit(luminance(lit.zenith.skyMag)), 12)
  const sample = createCloudLighting()
  expect(sample(rural, overcast, utc).diffuse).toBeLessThan(1)
  const result = sample(urban, overcast, utc)
  expect(result.diffuse).toBeGreaterThan(1)
  expect(result.diffuse).toBeLessThan(1 + result.cityReturn)
  const manual = cloudEnvironment(
    environment(night, { ...defaultConditions, skyMag: 17, limit: 6.25 }),
    overcast,
  )
  expect(manual.zenith).toEqual({ ...lit.zenith, limit: 6.25 })
  expect(dark.clearSample(zenith)).toEqual(rural.zenith)
})

it.each([
  ['sun', day],
  ['moon', moon],
] as const)('reduces direct %s independently of diffuse ground illumination', (which, snapshot) => {
  const base = environment(snapshot, {
    ...defaultConditions,
    moonlight: which === 'moon',
    sunlight: which === 'sun',
  })
  const w = evolved('overcast', 12, snapshot.utcMs)
  const env = cloudEnvironment(base, w)
  const light = createSurfaceModel().lighting([], null, env)
  const disk = surfaceDisks(base)[0]!
  const direct = light.daylight[0]!.normalLux
  expect(direct).toBeCloseTo(disk.normalLux * env.clouds![which], 10)
  expect(direct).toBeLessThan(disk.normalLux * 0.1)
  expect(light.baselineLux).toBeGreaterThan(direct * disk.direction.z)
  const sample = createCloudLighting()
  const estimate = sample(base, w, snapshot.utcMs)
  expect(estimate.baselineLux).toBeLessThan(estimate.clearLux)
  expect(estimate.ambientLux).toBeGreaterThan(0)
  expect(Math.abs(estimate.baselineLux / light.baselineLux - 1)).toBeLessThan(0.1)
  expect(sample(base, w, snapshot.utcMs, () => true).baselineLux).toBe(0)
  expect(sample(base, w, snapshot.utcMs)).toEqual(estimate)
})

it('distinguishes a partly covered bright lunar face from its center ray', () => {
  const base = environment(moon)
  const ray = cloudDirection(horizontalToEnu(base.moon))
  // A moving feathered opening intercepts the lunar limb.
  const w = evolved('overcast', 13, moon.utcMs)
  const veil = editRegion(
    placeRegion(w, 'low', 'clearing', ray, moon.utcMs),
    1,
    { radius: 0.006, softness: 0.2 },
    moon.utcMs,
  )
  const exposed = cloudEnvironment(base, veil)
  const model = exposed.clouds!
  expect(model.optics.ray(ray, moon.utcMs)).toBeCloseTo(1)
  expect(model.moon).toBeGreaterThan(0)
  expect(model.moon).toBeLessThan(0.95)
  const estimate = createCloudLighting()(base, veil, moon.utcMs)
  expect(Math.abs(estimate.moon - model.moon)).toBeLessThan(0.08)
})

it('follows fractional UTC through a drifting opening, revisits the exact field and invalidates edits', () => {
  const w = editRegion(
    placeRegion(overcast, 'low', 'clearing', { x: 0, y: 1, z: 0 }, utc),
    1,
    { radius: 0.1 },
    utc,
  )
  const env = cloudEnvironment(clear, w)
  expect(env.zenith).toEqual(clear.zenith)
  expect(env.sample(zenith, utc + 60000)).not.toEqual(env.zenith)
  const sample = createCloudLighting()
  const another = evolved('fair', 32)
  const t = utc + 1590.25
  const before = sample(clear, another, t)
  expect(sample(clear, { ...another }, t)).toBe(before)
  const sky = env.sample(zenith, t)
  for (let i = 0; i < 10; i++) {
    env.sample(zenith, t + 10000 * i)
    sample(clear, another, t + 10000 * i)
  }
  expect(sample(clear, another, t)).toEqual(before)
  expect(env.sample(zenith, t)).toEqual(sky)
  expect(sample(clear, { ...another, seed: 33 }, t)).not.toEqual(before)
  expect(sample(clear, { ...another }, t)).toEqual(before)
})

it('keeps a weighted auroral contribution when the ribbon is hidden by the deck', () => {
  const aurora = auroraScience({ ...referenceAurora(), enabled: true })!
  const alaska = sky(2026, 10, { latitudeDeg: 61, longitudeDeg: -148, elevationM: 100 })
  const base = environment(alaska, { ...defaultConditions, aurora })
  const sample = createCloudLighting()
  const t = alaska.utcMs + 8000
  const full = sample(base, null, t)
  const result = sample(base, overcast, t)
  expect(full.auroraLux).toBeGreaterThan(0)
  expect(result.auroraLux).toBeGreaterThan(0)
  expect(result.aurora).toBeLessThan(1)
  expect(result.auroraLux).toBeCloseTo(result.aurora * full.auroraLux, 10)
  expect(result.ambientLux).toBeGreaterThan(result.auroraLux)
})
