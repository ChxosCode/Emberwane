import { expect, it } from 'vitest'
import { horizontalToEnu } from '../../astronomy/frames'
import { createFlightQuery } from '../flights/region'
import { flightObserver } from '../flights/observer'
import { assessFlight, environmentAtPeak } from '../visibility/sightings'
import { defaultConditions } from '../visibility/environment'
import { extinctionMag, transmission } from '../visibility/atmosphere'
import { buildAurora } from './curtains'
import { referenceAurora, auroraScience } from './config'
import { sampleAurora } from './sampling'
import { auroraPair, auroralLuminance, projectAurora } from './field'

const alaska = { latitudeDeg: 61, longitudeDeg: -148, elevationM: 100 }
const chicago = { latitudeDeg: 41.8781, longitudeDeg: -87.6298, elevationM: 180 }
const instant = Date.UTC(2026, 11, 14, 10) + 8000
const config = auroraScience({ ...referenceAurora(), enabled: true })!

it.each([alaska, { latitudeDeg: -54.5, longitudeDeg: 158.95, elevationM: 20 }])(
  'matches independent ray intersections on grid nodes, including north, overlaps and the zenith ($latitudeDeg)',
  (site) => {
    const frame = buildAurora(config, site, instant)
    const field = projectAurora(frame, 0.2)
    expect(field.ambient[0]).toBeGreaterThan(0)
    let count = 0
    for (let a = 0; a < 360; a += 10) {
      for (let h = 0; h <= 90; h += 4.5) {
        const dir = { azimuthDeg: a, altitudeDeg: h }
        const { green, red, violet } = sampleAurora(frame, horizontalToEnu(dir))
        const expected =
          transmission(extinctionMag(h, 0.2)) * (green * 0.002 + red * 0.00055 + violet * 0.00032)
        const value = auroralLuminance({ before: field, after: field, mix: 0 }, dir)
        expect(value).toBeCloseTo(expected, 8)
        if (value > 1e-6) count++
      }
    }
    expect(count).toBeGreaterThan(10)
  },
)

it('shares adjacent fields, interpolates at fractional UTC and reproduces after eviction', () => {
  const pair = auroraPair(config, alaska, instant + 250.125, 0.2)!
  const next = auroraPair(config, alaska, instant + 500, 0.2)!
  expect(next.before).toBe(pair.after)
  expect(pair.mix).toBeCloseTo(0.50025, 10)
  const at = (azimuthDeg: number) => auroralLuminance(pair, { azimuthDeg, altitudeDeg: 29 })
  expect(at(-0.025)).toBeCloseTo(at(359.975), 12)
  for (let i = 0; i < 10; i++) auroraPair(config, alaska, instant + i * 1e6, 0.2)
  const replay = auroraPair(config, alaska, instant + 250.125, 0.2)!
  expect(replay.before).not.toBe(pair.before)
  expect(replay.before.luminance).toEqual(pair.before.luminance)
  expect(replay.after.luminance).toEqual(pair.after.luminance)
  expect(auroraPair({ ...config, enabled: false }, alaska, instant, 0.2)).toBeNull()
  expect(auroraPair({ ...config, brightness: 0 }, alaska, instant, 0.2)).toBeNull()
})

it('changes only the contrast and detection of the same AF11 meteor, with one fixed observer draw', () => {
  const time = Date.UTC(2026, 11, 14, 8, 1) + 4196
  const f = createFlightQuery(chicago, 837294)(time - 1, time + 1).find((f) =>
    f.entry.id.endsWith('2z03k6.1.11.0'),
  )!
  const observer = flightObserver(chicago)
  function score(seed: number, limit: number | null = null) {
    const aurora = { ...config, seed, kp: 9 }
    const settings = { ...defaultConditions, observerSeed: 9, aurora, limit }
    return assessFlight(f, observer, environmentAtPeak(f, chicago, settings))
  }
  const bright = score(61),
    gap = score(311)
  expect(bright.receivedMag).toBe(gap.receivedMag)
  expect(bright.receivedMs).toBe(gap.receivedMs)
  expect(bright.receivedMag).toBeCloseTo(4.48535, 5)
  expect(bright.referenceProbability).toBeCloseTo(0.06459, 4)
  expect(gap.referenceProbability).toBeCloseTo(0.09876, 4)
  expect(bright.referenceMs).not.toBe(gap.referenceMs)
  expect(bright.seen).toBe(false)
  expect(gap.seen).toBe(true)
  expect(score(61, 6.5)).toEqual(score(311, 6.5))
  expect(score(61, 0)).toEqual(score(311, 0))
})

it('resolves a fixed oval independent of camera and device, with a stable zero-motion anchor', () => {
  const anchor = { ...config, motionOriginUtcMs: instant, phaseUtcMs: instant, motion: 0 }
  const stopped = auroraPair(anchor, alaska, instant + 1e6, 0.2)!
  expect(stopped.before).toBe(stopped.after)
  expect(stopped.before.luminance).toEqual(
    auroraPair(config, alaska, instant, 0.2)!.before.luminance,
  )
  const edited = auroraScience({
    ...referenceAurora(),
    enabled: true,
    palette: 'custom',
    glow: 0.2,
    rays: 2,
    primaryColor: '#808080',
  })
  expect(edited).toEqual(config)
})
