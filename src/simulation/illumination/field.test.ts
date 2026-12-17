import { describe, expect, it } from 'vitest'
import { horizontalToEnu } from '../../astronomy/frames'
import { scale } from '../physics/path'
import { defaultFlash, type FlashSource, type FlashSettings } from './types'
import { fastScatter, referenceScatter } from './scattering'
import { createFlashField, fieldAt } from './field'

const settings: FlashSettings = { ...defaultFlash, mode: 'physical' }
function make(rangeKm: number, altitudeDeg: number, azimuthDeg: number): FlashSource {
  const enu = scale(horizontalToEnu({ altitudeDeg, azimuthDeg }), rangeKm)
  return { enu, lux100: 0.00053, color: [1, 1, 1] }
}
const source = make(111.826, 37.47, 323.69)
const forward = { azimuthDeg: 323.69, altitudeDeg: 37.47 }
const backward = { azimuthDeg: 143.69, altitudeDeg: 37.47 }

describe('World-space flash grid', () => {
  it('agrees with independent optical-depth quadrature across elevation, azimuth and haze', () => {
    const render = createFlashField()
    const cases = [
      [settings, 0.2],
      [{ ...settings, aerosolShare: 0 }, 0.45],
      [{ ...settings, aerosolShare: 1, directionality: 0.85, scaleHeightKm: 0.5 }, 0.45],
      [{ ...settings, aerosolShare: 1, directionality: 0.85, scaleHeightKm: 3 }, 0.45],
    ] as const
    for (const [s, k] of cases) {
      for (const [range, az, h] of [
        [111.826, 323.69, 37.47],
        [600, 115, 3],
        [60, 45, 80],
      ] as const) {
        const sources = [make(range, h, az)]
        const field = render(sources, s, k, 180)!
        for (const altitudeDeg of [0, 0.2, 1.8, 3, 7, 15, 30, h, 50, 70, 89.5, 90]) {
          for (const delta of [0, 1, 5, 10, 30, 75, 125, 180]) {
            const view = { azimuthDeg: az + delta, altitudeDeg }
            const reference = referenceScatter(sources, view, s, k, 180)
            expect(reference).toBeGreaterThan(0)
            expect(Math.abs(fastScatter(sources, view, s, k, 180) / reference - 1)).toBeLessThan(
              0.01,
            )
            expect(Math.abs(fieldAt(field, view) / reference - 1)).toBeLessThan(0.05)
          }
        }
      }
    }
  })
  it('illuminates the facing and opposite sky and wraps north through the zenith', () => {
    const field = createFlashField()([source], settings, 0.2, 180)!
    expect(fieldAt(field, forward)).toBeGreaterThan(fieldAt(field, backward))
    expect(fieldAt(field, backward)).toBeGreaterThan(0)
    const at = (azimuthDeg: number, altitudeDeg = 36) => fieldAt(field, { azimuthDeg, altitudeDeg })
    expect(at(-10)).toBe(at(350))
    expect(at(359.99999) / at(0.00001)).toBeCloseTo(1, 5)
    expect(at(6, 90)).toBe(at(190, 90))
    expect(at(100, -1)).toBe(0)
  })
  it('preserves the color and luminous weight of coincident emitters without double counting', () => {
    const render = createFlashField()
    const single = render([source], settings, 0.2, 180)!.rgba.slice()
    const field = render(
      [
        { ...source, color: [-0.1, 0.6, 1] },
        { ...source, color: [0.2, 0.4, 0] },
      ],
      settings,
      0.2,
      180,
    )!
    for (let p = 0; p < single.length; p += 1600) {
      expect(field.rgba[p]! / single[p]!).toBeCloseTo(0.1, 5)
      expect(field.rgba[p + 1]! / single[p + 1]!).toBeCloseTo(1, 5)
      expect(field.rgba[p + 2]! / single[p + 2]!).toBeCloseTo(1, 5)
      expect(field.rgba[p + 3]! / single[p + 3]!).toBeCloseTo(2, 5)
    }
  })
  it('clusters short shutter histories with bounded error and keeps separated sources distinct', () => {
    const render = createFlashField()
    const sources = Array.from({ length: 33 }, (_, i) =>
      make(111 + i * 0.02, 37 + i * 0.02, 323.69 + i * 0.04),
    )
    sources.push(make(95, 25, 134))
    const field = render(sources, settings, 0.2, 180)!
    for (const view of [forward, backward, { azimuthDeg: 134, altitudeDeg: 25 }]) {
      const expected = referenceScatter(sources, view, settings, 0.2, 180)
      expect(Math.abs(fieldAt(field, view) / expected - 1)).toBeLessThan(0.01)
    }
  })
  it('replays identically after optical edits, background changes and intervening disabled frames', () => {
    const render = createFlashField()
    const baseline = render([source], settings, 0.2, 180)!.rgba.slice()
    expect(render([source], defaultFlash, 0.2, 180)).toBeNull()
    expect(render([], settings, 0.2, 180)).toBeNull()
    expect(render([source], settings, 0, 180)).toBeNull()
    expect(render([{ ...source, lux100: 0 }], settings, 0.2, 180)).toBeNull()
    expect(render([source], { ...settings, scaleHeightKm: 0.7 }, 0.45, 2000)!.rgba[3]).not.toBe(
      baseline[3],
    )
    const enhanced = render([source], { ...settings, mode: 'inspect' }, 0.2, 180)!
    expect(enhanced.gain).toBe(defaultFlash.gain)
    expect(enhanced.rgba.every((value, i) => baseline[i] === value)).toBe(true)
  })
})
