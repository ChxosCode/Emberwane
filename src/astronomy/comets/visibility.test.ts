import { expect, it } from 'vitest'
import { terrainFromAlpha } from '../../landscapes/obstruction'
import { band } from '../../landscapes/projection'
import { cloudField, defaultClouds } from '../../simulation/clouds/config'
import { cloudDirection, createCloudOptics } from '../../simulation/clouds/direct'
import { editRegion, placeRegion } from '../../simulation/clouds/weather'
import { defaultConditions, environment, luminance } from '../../simulation/visibility/environment'
import { horizontalToEnu } from '../frames'
import { lunarAt } from '../lunar'
import { observeAt } from '../observation'
import { cometCatalog } from './catalog'
import { assessComet, type CometVisibilityInput } from './visibility'

const duluth = { latitudeDeg: 46.78, longitudeDeg: -92.1, elevationM: 200 }
const n4: CometVisibilityInput = {
  id: 'neowise',
  site: duluth,
  skyUtcMs: Date.parse('2020-07-15T03:30Z'),
  appearanceUtcMs: Date.parse('2020-07-15T03:30Z'),
  conditions: defaultConditions,
  probe: { azimuthDeg: 10, altitudeDeg: 45 },
}
const m2: CometVisibilityInput = {
  id: 'mcnaught',
  site: { latitudeDeg: -33.34, longitudeDeg: 151.5, elevationM: 10 },
  skyUtcMs: Date.parse('2007-01-19T10:20Z'),
  appearanceUtcMs: Date.parse('2007-01-19T10:20Z'),
  conditions: defaultConditions,
  probe: { azimuthDeg: 231.6, altitudeDeg: 11.7 },
}

it('allows a dimmer received coma to stand out more against a much darker sky', () => {
  const t = Date.parse('2020-07-15T02:45Z')
  const early = assessComet({ ...n4, skyUtcMs: t, appearanceUtcMs: t })!
  const late = assessComet(n4)!
  expect(early.head.airTransmission).toBeCloseTo(0.48824, 4)
  expect(late.head.airTransmission).toBeCloseTo(0.38154, 4)
  expect(late.receivedMagnitude!).toBeGreaterThan(early.receivedMagnitude!)
  expect(luminance(early.head.skyMag!) / luminance(late.head.skyMag!)).toBeGreaterThan(110)
  expect(early.contrast).toBe('difficult')
  expect(late.contrast).toBe('prominent')
  const haze = assessComet({ ...n4, conditions: { ...defaultConditions, extinction: 0.45 } })!
  expect(haze.contrast).toBe('faint')
  expect(haze.magnitude).toBe(late.magnitude)
})

it('keeps air, sky background and probe direction independent of the artistic appearance', () => {
  const a = assessComet(m2)!
  expect(a.head.totalTransmission).toBeCloseTo(0.0296, 4)
  expect(a.probe.totalTransmission).toBeGreaterThan(0.4)
  const b = assessComet({ ...m2, appearanceUtcMs: Date.parse('2007-02-10') })!
  expect(b.magnitude).not.toBe(a.magnitude)
  expect(b.comaDiameterDeg).not.toBe(a.comaDiameterDeg)
  expect(b.head).toEqual(a.head)
  expect(b.probe).toEqual(a.probe)
  const c = assessComet({ ...m2, skyUtcMs: m2.skyUtcMs - 3600000 })!
  expect(c.magnitude).toBe(a.magnitude)
  expect(c.head.altitudeDeg).not.toBe(a.head.altitudeDeg)
  const d = assessComet({ ...m2, probe: { azimuthDeg: 0, altitudeDeg: 90 } })!
  expect(d.probe.airTransmission).toBeCloseTo(10 ** -0.08, 10)
  expect(d.receivedMagnitude).toEqual(a.receivedMagnitude)
})

it('keeps a tail sightline available when McNaught sets at Paranal', () => {
  const t = Date.parse('2007-01-18T00:40Z')
  const reading = assessComet({
    ...m2,
    site: { latitudeDeg: -24.63, longitudeDeg: -70.4, elevationM: 2635 },
    skyUtcMs: t,
    appearanceUtcMs: t,
    probe: { azimuthDeg: 242.8, altitudeDeg: 4.66 },
  })!
  expect(reading.head).toMatchObject({
    obstruction: 'horizon',
    skyMag: null,
    airTransmission: null,
    cloudTransmission: null,
    totalTransmission: 0,
  })
  expect(reading).toMatchObject({
    comaTransmission: 0,
    receivedMagnitude: null,
    contrast: 'obscured',
  })
  expect(reading.probe.obstruction).toBe('none')
  expect(reading.probe.totalTransmission).toBeCloseTo(0.141, 2)
})

it('weights partial terrain occultation by coma light, even when the center is hidden', () => {
  const clear = assessComet(n4)!
  // The mask is split across the vertical great circle through the head.
  const terrain = terrainFromAlpha(2, 1, Uint8Array.of(0, 255), band(-1, 25), clear.head.azimuthDeg)
  const half = assessComet({ ...n4, terrain })!
  expect(half.head.obstruction).toBe('terrain')
  expect(half.comaTransmission / clear.comaTransmission).toBeCloseTo(0.5, 3)
  expect(half.receivedMagnitude! - clear.receivedMagnitude!).toBeCloseTo(2.5 * Math.log10(2), 3)
  expect(half.probe).toEqual(clear.probe)
})

it('applies a cloud once at the fractional sky UTC and preserves a clear probe', () => {
  const skyUtcMs = n4.skyUtcMs + 125.75
  const input = { ...n4, skyUtcMs }
  const clear = assessComet(input)!
  const ray = cloudDirection(horizontalToEnu(clear.head))
  const field = cloudField(defaultClouds('clear'), n4.skyUtcMs, duluth.elevationM)
  const weather = placeRegion(field, 'low', 'cloud', ray, n4.skyUtcMs)
  const cloud = assessComet({ ...input, weather })!
  const direct = createCloudOptics(weather).ray(ray, skyUtcMs)
  expect(direct).toBeGreaterThan(0)
  expect(direct).toBeLessThan(0.5)
  expect(cloud.head.cloudTransmission).toBe(direct)
  expect(cloud.head.totalTransmission).toBeCloseTo(clear.head.totalTransmission * direct, 12)
  expect(cloud.probe.cloudTransmission).toBe(1)
  expect(cloud.contrast).toBe('difficult')
  const sky = observeAt({ site: duluth, epochUtcMs: skyUtcMs }, 0)
  expect(cloud.head.skyMag).toBe(
    environment(sky, { ...defaultConditions, weather }).sample(clear.head).skyMag,
  )
  expect(assessComet({ ...input, weather: field })).toEqual(clear)
})

it('distinguishes a clear central ray from a partially covered coma through a narrow gap', () => {
  const clear = assessComet(n4)!
  const ray = cloudDirection(horizontalToEnu(clear.head))
  const field = cloudField(defaultClouds('heavy'), n4.skyUtcMs, duluth.elevationM)
  const opened = placeRegion(field, 'low', 'clearing', ray, n4.skyUtcMs)
  const weather = editRegion(opened, 1, { radius: 0.03, softness: 0.15 }, n4.skyUtcMs)
  const through = assessComet({ ...n4, weather })!
  expect(through.head.cloudTransmission).toBe(1)
  // A separate 45-ring, 36-angle calculation yields 0.5491 here.
  expect(through.comaTransmission / clear.comaTransmission).toBeCloseTo(0.55, 1)
  expect(through.receivedMagnitude).toBeCloseTo(
    through.magnitude - 2.5 * Math.log10(through.comaTransmission),
    10,
  )
  expect(assessComet({ ...n4, weather })).toEqual(through)
})

it('occludes the direction of each active disk and keeps source switches independent', () => {
  for (const [source, utc] of [
    ['sun', '2020-07-15T18:00Z'],
    ['moon', '2020-07-07T09:00Z'],
  ] as const) {
    const skyUtcMs = Date.parse(utc)
    const s = observeAt({ site: duluth, epochUtcMs: skyUtcMs }, 0)
    const probe = source === 'sun' ? s.sun : lunarAt(s)
    const input = { ...n4, skyUtcMs, probe }
    const active = assessComet(input)!
    expect(active.probe.obstruction).toBe(source)
    expect(active.probe.totalTransmission).toBe(0)
    const disabled = assessComet({
      ...input,
      conditions: { ...defaultConditions, [source + 'light']: false },
    })!
    expect(disabled.probe.obstruction).toBe('none')
    expect(disabled.probe.totalTransmission).toBeGreaterThan(0)
    expect(disabled.magnitude).toBe(active.magnitude)
  }
})

it('uses a fixed extended-source reference, independent of the observer’s stellar threshold', () => {
  const plain = assessComet(n4)!
  const altered = assessComet({
    ...n4,
    conditions: { ...defaultConditions, limit: 0, observerSeed: 9, sensitivity: -2 },
  })!
  expect(altered).toEqual(plain)
  const city = assessComet({ ...n4, conditions: { ...defaultConditions, skyMag: 17 } })!
  expect(city.head.skyMag!).toBeLessThan(plain.head.skyMag!)
  expect(city.receivedMagnitude).toBe(plain.receivedMagnitude)
})

it.each(cometCatalog)('never uses padded $name data for either clock', (a) => {
  const valid = { ...n4, id: a.id, skyUtcMs: a.startUtcMs, appearanceUtcMs: a.untilUtcMs - 1 }
  expect(assessComet(valid)).not.toBeNull()
  expect(assessComet({ ...valid, skyUtcMs: a.startUtcMs - 1 })).toBeNull()
  expect(assessComet({ ...valid, appearanceUtcMs: a.untilUtcMs })).toBeNull()
})
