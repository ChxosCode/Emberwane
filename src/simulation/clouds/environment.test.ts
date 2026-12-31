import { expect, it } from 'vitest'
import { observeAt } from '../../astronomy/observation'
import { shadowFor } from '../../astronomy/lunarEclipse'
import { magnitude } from '../../astronomy/vector'
import { horizontalToEnu } from '../../astronomy/frames'
import { referenceAurora, auroraScience } from '../aurora/config'
import { createSurfaceModel, surfaceDisks } from '../surfaces/lighting'
import { environment, defaultConditions, luminance, stellarLimit } from '../visibility/environment'
import { cloudEnvironment, createCloudLighting } from './environment'
import { cloudDirection } from './direct'
import { defaultStructure } from './morphology'
import { editRegion, placeRegion, shell, weather, type Pattern, type Weather } from './weather'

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

it('weights opposite cloud edges by the remaining lunar light without changing weather readings', () => {
  const epochUtcMs = Date.parse('2025-03-14T05:45:00Z')
  const snapshot = observeAt({ site: chicago, epochUtcMs }, 0)
  const reference = environment(snapshot)
  const partial = environment(snapshot, { ...defaultConditions, lunarEclipses: 1 })
  expect(partial.eclipse?.coverage).toBeCloseTo(0.462, 3)
  expect(partial.eclipseLight).toBeCloseTo(0.095, 3)
  const normalLux = (env: typeof partial) => surfaceDisks(env)[0]!.normalLux
  expect(normalLux(partial)).toBeCloseTo(normalLux(reference) * partial.eclipseLight, 12)

  // Center the edge of a clearing on the physical Moon. Move the opening
  // toward and away from Earth's shadow axis to expose opposite halves.
  const { offset } = shadowFor(snapshot, partial.eclipse!)
  const ray = cloudDirection(horizontalToEnu(partial.moon))
  const field = weather('overcast', 3, epochUtcMs, { radius: 6371.18 })
  const rt = createCloudLighting()
  function opening(sign: number) {
    const shift = (sign * 0.025) / magnitude(offset)
    const d = {
      x: ray.x + shift * offset.x,
      y: ray.y + shift * offset.y,
      z: ray.z + shift * offset.z,
    }
    const length = magnitude(d)
    const aim = { x: d.x / length, y: d.y / length, z: d.z / length }
    const middle = field.low.base + field.low.thickness / 2
    const a = shell(field.radius, middle, ray.y),
      b = shell(field.radius, middle, aim.y)
    // The far side of this finite-thickness layer moves the effective cloud
    // edge outward relative to its midpoint. Both openings transmit ~50%.
    const radius = 1.18 * Math.hypot(a * ray.x - b * aim.x, a * ray.z - b * aim.z)
    const w = editRegion(
      placeRegion(field, 'low', 'clearing', aim, epochUtcMs),
      1,
      { radius, softness: 0.05 },
      epochUtcMs,
    )
    const ordinary = cloudEnvironment(reference, w)
    const during = cloudEnvironment(partial, w)
    const { moon, moonBeam } = during.clouds!
    expect(moon).toBeCloseTo(0.5, 2)
    expect(moon).toBe(ordinary.clouds!.moon)
    expect(ordinary.clouds!.moonBeam).toBe(moon)
    expect(normalLux(during)).toBeCloseTo(normalLux(partial) * moonBeam, 12)
    const rendered = rt(partial, w, epochUtcMs)
    expect(rendered.moonBeam).toBeCloseTo(moonBeam, 1)
    expect(rendered.moonLoss).toBe(1 - rendered.moonBeam)
    expect(rendered.directLux).toBeCloseTo(normalLux(partial) * ray.y * rendered.moonBeam, 12)
    return moonBeam
  }
  expect(opening(1)).toBeGreaterThan(0.94)
  expect(opening(-1)).toBeLessThan(0.06)
})

it('keeps totality finite at a grazing altitude, through a clear opening and with Moonlight off', () => {
  const epochUtcMs = Date.parse('2026-03-03T12:02:00Z')
  const snapshot = observeAt({ site: chicago, epochUtcMs }, 0)
  const base = environment(snapshot, { ...defaultConditions, lunarEclipses: 1 })
  expect(base.eclipse?.phase).toBe('total')
  expect(base.moon.altitudeDeg).toBeGreaterThan(0)
  expect(base.moon.altitudeDeg).toBeLessThan(4)
  const field = evolved('overcast', 12, epochUtcMs)
  const ray = cloudDirection(horizontalToEnu(base.moon))
  const gap = editRegion(
    placeRegion(field, 'low', 'clearing', ray, epochUtcMs),
    1,
    { radius: 12 },
    epochUtcMs,
  )
  const rt = createCloudLighting()
  const clearBeam = surfaceDisks(base)[0]!.normalLux
  expect(clearBeam).toBeGreaterThan(0)
  expect(surfaceDisks(cloudEnvironment(base, gap))[0]!.normalLux).toBeCloseTo(clearBeam, 15)
  const obscured = rt(base, field, epochUtcMs)
  expect(obscured.moonBeam).toBeGreaterThanOrEqual(0)
  expect(obscured.moonBeam).toBeLessThan(0.01)
  const off = environment(snapshot, { ...defaultConditions, lunarEclipses: 1, moonlight: false })
  expect(surfaceDisks(cloudEnvironment(off, gap))).toHaveLength(0)
  expect(rt(off, gap, epochUtcMs).directLux).toBe(0)
  expect(rt(base, field, epochUtcMs)).toEqual(obscured)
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
