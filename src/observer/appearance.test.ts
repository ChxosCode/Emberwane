import { describe, expect, it } from 'vitest'
import { reactive } from 'vue'
import { defaultAppearance, exposurePresets } from '../simulation/appearance'
import { angleLabel, focalLengthPx, profileSlice } from './appearanceProfile'
import { useAppearance } from './useAppearance'
import { initialView, minInspectionFov, wideFov, zoom, stepZoom, projectionHeight } from './view'

describe('Inspecting appearance at fixed camera and UTC', () => {
  it('keeps A and B independent across copies, edits and session resets', () => {
    const ui = reactive(useAppearance())
    ui.skyOptics = 'reference'
    ui.beginAppearance()
    expect(ui.appearance.optics).toBe('reference')
    expect(ui.appearance.exposure).toBe(exposurePresets.observation)
    ui.editExposure({ shutterMs: 7.5, decayMs: 80 })
    ui.appearanceSlot = 'B'
    expect(ui.appearance.exposure).toBe(exposurePresets.instant)
    ui.appearanceSlot = 'A'
    ui.copyAppearance()
    ui.appearanceSlot = 'B'
    expect(ui.appearance.exposure.shutterMs).toBe(7.5)
    ui.editExposure({ shutterMs: 2, tracking: true })
    ui.editAppearance({ optics: 'refined', corePx: 1.25 })
    expect(ui.skyAppearance.exposure).toEqual(exposurePresets.observation)
    ui.appearanceSlot = 'A'
    expect(ui.appearance.exposure).toMatchObject({ shutterMs: 7.5, tracking: false })
    expect(ui.appearance.optics).toBe('reference')
    ui.appearanceSlot = 'B'
    ui.resetAppearance()
    expect(ui.appearance.exposure).toBe(exposurePresets.instant)
    ui.beginAppearance()
    expect(ui.appearanceSlot).toBe('A')
    expect(ui.appearance).toEqual(ui.skyAppearance)
  })
  it('zooms proportionally through inspection fields and preserves the demo limit', () => {
    const v = { ...initialView }
    stepZoom(v, -1000, wideFov)
    expect(v.fov).toEqual(30)
    stepZoom(v, -3, minInspectionFov)
    expect(v.fov).toBeCloseTo(27.145, 3)
    stepZoom(v, 3, minInspectionFov)
    expect(v.fov).toBeCloseTo(30)
    zoom(v, 0.05, minInspectionFov)
    expect(v.fov).toBe(1)
    stepZoom(v, 3, minInspectionFov)
    expect(v.fov).toBeCloseTo(1.105, 3)
    zoom(v, 1000, minInspectionFov)
    expect(v.fov).toBe(108)
    expect(projectionHeight(900, 301)).toBe(541)
    expect(projectionHeight(900, 0)).toBe(900)
    expect(projectionHeight(320, 152)).toBeCloseTo(168 * 0.83)
    expect((focalLengthPx(541, 2) * 14.223 * Math.PI) / 180000).toBeCloseTo(3.847, 3)
  })
})
describe('Longitudinal image estimate', () => {
  const point = { startDeg: 0, endDeg: 0, angleDeg: 0, weight: 0.002 }
  const line = { startDeg: 0.1, endDeg: 0, angleDeg: 0.05, weight: 0.002 }
  const sight = (sample = point, dpr = 1, gain = false) =>
    profileSlice([sample], defaultAppearance, 10000, dpr, gain, 21.7)!
  it('measures the same peak from coincident fragments with a shared display response', () => {
    const p = sight()
    const fragments = profileSlice(
      Array.from({ length: 8 }, () => ({ ...point, weight: point.weight / 8 })),
      defaultAppearance,
      10000,
      1,
      false,
      21.7,
    )!
    expect(fragments.peak).toBeCloseTo(p.peak, 11)
    expect(p.brightestDeg).toBeCloseTo(0, 8)
    expect(sight(point, 2).peak).toBeCloseTo(p.peak, 1)
    expect(sight(point, 1, true).peak).toBeGreaterThan(p.peak)
    expect(sight(line).peak).toBeLessThan(p.peak)
    expect(sight(line).brightestDeg).toBeCloseTo(0.05, 2)
    expect(profileSlice([point], defaultAppearance, 10000, 1, false, 12)!.peak).toBeLessThan(p.peak)
  })
  it('bounds curve size and omits missing or inapplicable readings', () => {
    expect(sight({ ...line, startDeg: 7 }).coarse).toBe(false)
    const s = sight({ ...line, startDeg: 12 })
    expect(s.levels.length).toBeLessThanOrEqual(2049)
    expect(s.coarse).toBe(true)
    expect(profileSlice([], defaultAppearance, 1, 1, false, 22)).toBeNull()
    expect(
      profileSlice([point], { ...defaultAppearance, optics: 'reference' }, 1, 1, false, 22),
    ).toBeNull()
    expect(angleLabel(null)).toBe('—')
    expect(angleLabel(0.001)).toBe('3.60″')
    expect(angleLabel(0.05)).toBe('3.00′')
    expect(angleLabel(1.25)).toBe('1.250°')
  })
})
