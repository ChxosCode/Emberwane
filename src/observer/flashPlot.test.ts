import { describe, expect, it } from 'vitest'
import { reactive } from 'vue'
import { createArrivals, entryRegion } from '../simulation/arrivals'
import { flightObserver } from '../simulation/flights/observer'
import { numericalSolution, solveTrace } from '../simulation/solutions'
import { breakupDefaults } from '../simulation/fragmentation'
import { defaultFlash, sampleFlash } from '../simulation/illumination'
import { luminance } from '../simulation/visibility/environment'
import { createFlashGraph, viewDirection, separation, skyIncrease } from './flashPlot'
import { useAppearance } from './useAppearance'

const site = { latitudeDeg: 41.8781, longitudeDeg: -87.6298, elevationM: 180 }
const observer = flightObserver(site)
const start = Date.UTC(2026, 11, 14, 8, 1, 26, 533)
const entry = createArrivals(837294).between(start, start + 1, entryRegion(site, 150))[0]!
const solution = numericalSolution(solveTrace(entry, 'thermal'))
const mask = { width: 1, height: 1, alpha: Uint8Array.of(0) }
const probe = { azimuthDeg: 170, altitudeDeg: 40 }

describe('Illumination inspector', () => {
  it('shares one sky direction across A/B while keeping atmospheric controls local to the entry', () => {
    const ui = reactive(useAppearance())
    ui.pinnedProbe = probe
    ui.editFlash({ mode: 'physical', scaleHeightKm: 1.5 })
    ui.copyAppearance()
    ui.appearanceSlot = 'B'
    ui.editFlash({ mode: 'inspect', gain: 1000 })
    expect(ui.appearance.illumination.scaleHeightKm).toBe(1.5)
    ui.appearanceSlot = 'A'
    expect(ui.appearance.illumination.mode).toBe('physical')
    expect(ui.flashProbe).toBe(probe)
    ui.editExposure({ shutterMs: 1 })
    ui.clearFlash()
    expect(ui.appearance.illumination).toBe(defaultFlash)
    expect(ui.appearance.exposure.shutterMs).toBe(1)
    expect(ui.flashProbe).toBeNull()
    ui.appearanceSlot = 'B'
    expect(ui.appearance.illumination).toBe(defaultFlash)
  })
  it('combines absolute luminance before conversion and separates sky position from zoom', () => {
    const a = viewDirection({ azimuth: -10, altitude: 40, fov: 30 })
    expect(a).toEqual({ azimuthDeg: 350, altitudeDeg: 40 })
    expect(separation(a, probe)).toBeCloseTo(100, 8)
    expect(skyIncrease(21.7, 0)).toEqual({ totalMag: 21.7, percent: 0 })
    const bright = skyIncrease(21.7, luminance(21.7))
    expect(bright.totalMag).toBeCloseTo(20.947425, 5)
    expect(bright.percent).toBe(100)
    expect(skyIncrease(17, luminance(21.7)).percent).toBeLessThan(2)
  })
  it('finds the received peak independently of intrinsic peak and includes it even at low graph resolution', () => {
    const g = createFlashGraph(solution, observer, mask, defaultFlash, 0.2, 180, 'normalLux', null)
    expect(g.peak!.utcMs - solution.peakMs).toBeCloseTo(5.7, 0)
    expect(g.peak!.value).toBeGreaterThan(g.value(solution.peakMs)!)
    expect(g.series(start, solution.endMs, 10).points).toContainEqual(g.peak)
    expect(g.series(start, start + 10, 10).points).not.toContainEqual(g.peak)
    expect(g.value(solution.endMs + 1)).toBeNull()
    const h = createFlashGraph(
      solution,
      observer,
      mask,
      defaultFlash,
      0.2,
      180,
      'horizontalLux',
      null,
    )
    expect(h.value(solution.peakMs)).toBeCloseTo(1.2319, 4)
  })
  it('graphs all branches at a fixed direction, respecting the terrain at the probe', () => {
    const s = numericalSolution(
      solveTrace(entry, 'thermal', undefined, { breakup: breakupDefaults('combined') }),
    )
    const sample = sampleFlash(s, s.peakMs, observer, defaultFlash, 0.2)
    const g = createFlashGraph(s, observer, mask, defaultFlash, 0.2, 180, 'scattered', probe)
    const c = createFlashGraph(
      s,
      observer,
      mask,
      { ...defaultFlash, mode: 'inspect', gain: 1000 },
      0.2,
      180,
      'scattered',
      probe,
    )
    expect(c.peak).toEqual(g.peak)
    expect(g.value(s.peakMs)).toBeGreaterThan(0)
    const wall = { ...mask, alpha: Uint8Array.of(255) }
    const low = { azimuthDeg: 0, altitudeDeg: 1 }
    const hidden = createFlashGraph(s, observer, wall, defaultFlash, 0.2, 180, 'scattered', low)
    expect(hidden.peak).toBeNull()
    expect(hidden.value(s.peakMs)).toBeNull()
    expect(
      createFlashGraph(s, observer, mask, defaultFlash, 0.2, 180, 'normalLux', null).value(
        s.peakMs,
      ),
    ).toBeCloseTo(sample.normalLux * 1e6, 10)
  })
})
