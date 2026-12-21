import { expect, it } from 'vitest'
import { ecefToGeodetic, enuToEcef, type ObserverSite } from '../../astronomy/earth'
import { magnitude, subtract } from '../../astronomy/vector'
import { J2000_NOON_UTC_MS } from '../../astronomy/time'
import { buildAurora } from './curtains'
import { auroraUtc, evolution } from './evolution'
import { magneticPosition } from './magnetic'
import type { AuroraFrame, AuroraSettings } from './types'

const settings: AuroraSettings = {
  revision: 1,
  seed: 222,
  form: 'curtain',
  kp: 3,
  activity: 1,
  motion: 1,
  brightness: 1,
  quality: 'standard',
  placement: { kind: 'oval' },
}
const site = { latitudeDeg: 61, longitudeDeg: -148, elevationM: 100 }
const at = Date.UTC(2026, 11, 14, 10) + 8000.375
const creative: AuroraSettings = {
  ...settings,
  placement: { kind: 'creative', anchor: site, bearingDeg: 20, distanceKm: 231 },
}

function sample(frame: AuroraFrame) {
  return frame.strips.map((strip) => strip.filter((_, index) => index % 47 === 0))
}

it.each([settings, creative])(
  'recovers $placement.kind at fractional UTC after unrelated seeks, quality and epoch changes',
  (config) => {
    const original = buildAurora(config, site, at)
    expect(original.strips).toHaveLength(3)
    const snapshot = sample(original)
    for (const instant of [
      Date.UTC(2100, 11),
      Date.UTC(1900, 0),
      J2000_NOON_UTC_MS,
      at - 21000,
      at + 1e9,
    ]) {
      expect(sample(buildAurora(config, site, instant))).not.toEqual(snapshot)
    }
    expect(
      sample(buildAurora({ ...config, quality: 'low', motionOriginUtcMs: at - 1e7 }, site, at)),
    ).toEqual(snapshot)
    expect(sample(buildAurora({ ...config, seed: config.seed + 1 }, site, at))).not.toEqual(
      snapshot,
    )
    expect(sample(buildAurora(config, site, at + 0.125))).not.toEqual(snapshot)
    expect(sample(buildAurora(config, site, at))).toEqual(snapshot)
  },
)

it.each([settings, creative])(
  'keeps $placement.kind sheets fixed in Earth coordinates when the observer moves',
  (config) => {
    const secondSite = { ...site, latitudeDeg: 61.6, longitudeDeg: -147.2 }
    function primary(location: ObserverSite) {
      return buildAurora(config, location, at).strips[0]!
    }
    const a = primary(site)
    const b = primary(secondSite)
    const bright = a.reduce((best, current) => (best.green > current.green ? best : current))
    const moved = b.find((c) => c.along === bright.along)!
    for (const end of ['bottom', 'top'] as const) {
      expect(magnitude(subtract(bright[end], moved[end]))).toBeGreaterThan(50)
      const first = enuToEcef(bright[end], site)
      const second = enuToEcef(moved[end], secondSite)
      expect(magnitude(subtract(first, second))).toBeLessThan(1e-8)
    }
  },
)

it('retains continuity across negative time, a growth boundary and the magnetic seam', () => {
  for (const t of [-943, 0, 139, 257, 943]) {
    const before = evolution(settings, t - 1e-5).sheet(0)(0)
    const after = evolution(settings, t + 1e-5).sheet(0)(2 * Math.PI)
    for (const key of ['depth', 'twist', 'green', 'red', 'violet'] as const) {
      expect(before[key]).toBeCloseTo(after[key], 4)
    }
    expect(after.along - before.along).toBeCloseTo(64, 9)
  }
})

it('preserves the motion anchor and freezes the whole display at rate zero', () => {
  expect(auroraUtc(at, 2, at)).toBe(at)
  expect(auroraUtc(at + 12000, 0.5, at)).toBe(at + 6000)
  expect(auroraUtc(at, 1, 0)).toBe(at)
  const frozen = { ...settings, motion: 0, motionOriginUtcMs: at }
  expect(sample(buildAurora(frozen, site, at + 86400000))).toEqual(
    sample(buildAurora(settings, site, at)),
  )
})

it('rejects invalid revisions, skips zero power and leaves a tropical site clear until a creative placement is selected', () => {
  const tropics = ecefToGeodetic(magneticPosition(0, 30, 0))
  expect(buildAurora({ ...settings, kp: 9 }, tropics, at).strips).toHaveLength(0)
  expect(buildAurora({ ...settings, brightness: 0 }, site, at).strips).toHaveLength(0)
  const placement = { kind: 'creative', anchor: tropics, bearingDeg: 270, distanceKm: 230 } as const
  const result = buildAurora({ ...settings, placement }, tropics, at)
  expect(result.strips.some((s) => s.some((c) => c.green > 0))).toBe(true)
  expect(() => buildAurora({ ...settings, revision: 2 as 1 }, site, at)).toThrow(RangeError)
  expect(() => buildAurora(settings, site, NaN)).toThrow(RangeError)
})

it('keeps extreme folds finite and nonnegative near either magnetic pole', () => {
  for (const sign of [-1, 1]) {
    const polar = ecefToGeodetic(magneticPosition(sign * 77, 0, 0))
    const frame = buildAurora({ ...settings, form: 'storm', kp: 0, activity: 2 }, polar, at)
    expect(frame.strips.length).toBeGreaterThan(0)
    for (const strip of frame.strips) {
      expect(
        strip.every((c) => [c.green, c.red, c.violet].every((n) => Number.isFinite(n) && n >= 0)),
      ).toBe(true)
      const first = strip[0]!,
        last = strip[strip.length - 1]!
      expect(magnitude(subtract(first.bottom, last.bottom))).toBeLessThan(1e-8)
      expect(first.green).toBeCloseTo(last.green, 9)
    }
  }
})
