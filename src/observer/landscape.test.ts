import { describe, expect, it } from 'vitest'
import { reactive } from 'vue'
import { observeAt } from '../astronomy/observation'
import { defaultConditions, environment } from '../simulation/visibility/environment'
import { defaultFlash } from '../simulation/illumination/types'
import { exposurePresets } from '../simulation/appearance'
import { defaultSurface, measureSurface } from '../simulation/surfaces'
import { flights, observer, site } from '../simulation/illumination/examples'
import { useAppearance } from './useAppearance'
import { createSceneLighting, landscapeView } from './landscape'
import { wrap } from './view'

const trial = flights.trial
const physical = { ...defaultFlash, mode: 'physical' } as const
const sky = observeAt({ site, epochUtcMs: trial.peakMs }, 0)
const env = environment(sky)
const open = () => false
describe('Landscape presentation and physical inputs', () => {
  it('faces directly away from the flash on both full-turn landscapes', () => {
    expect(landscapeView({ altitudeDeg: 34, azimuthDeg: 350 })).toEqual({
      azimuth: 170,
      altitude: 3,
      fov: 40,
    })
    for (let az = -360; az <= 360; az += 5) {
      const p = landscapeView({ altitudeDeg: 12, azimuthDeg: az })
      expect(wrap(p.azimuth - az)).toBe(180)
      expect(landscapeView({ altitudeDeg: 12, azimuthDeg: az }, 'mountain-valley').azimuth).toBe(
        p.azimuth,
      )
    }
  })
  it('preserves a direct terrestrial beam with no scattering or visible emitter on screen', () => {
    const sample = createSceneLighting()
    const transparent = environment(sky, { ...defaultConditions, extinction: 0 })
    const simulate = (landscape: boolean, settings = physical) =>
      sample(
        trial,
        trial.peakMs,
        observer,
        transparent,
        settings,
        exposurePresets.observation,
        null,
        open,
        landscape,
      )
    expect(simulate(false)).toBeNull()
    const result = simulate(true)!
    expect(result.field).toBeNull()
    const r = measureSurface(result.light!, defaultSurface)
    expect(r.directLux).toBeGreaterThan(0.008)
    expect(r.scatteredLux).toBe(0)
    expect(
      sample(
        trial,
        trial.peakMs,
        observer,
        env,
        defaultFlash,
        exposurePresets.instant,
        null,
        open,
        true,
      ),
    ).toBeNull()
  })
  it('retains terrain flags without erasing sky contributions and clears after the shutter', () => {
    const sample = createSceneLighting()
    const capture = (at: number, blocked = open, terrain = true) =>
      sample(
        trial,
        at,
        observer,
        env,
        physical,
        exposurePresets.observation,
        null,
        blocked,
        terrain,
      )
    const t = trial.peakMs
    const original = capture(t)!
    const image = original.field!.rgba.slice()
    const obscured = capture(t, () => true)!
    const r = measureSurface(obscured.light!, defaultSurface)
    expect(r.directLux).toBe(0)
    expect(r.scatteredLux).toBeGreaterThan(0)
    expect(obscured.field!.rgba).toEqual(image)
    expect(capture(t, open, false)!.light).toBeNull()
    expect(capture(trial.endMs + 51)).toBeNull()
    expect(capture(t)!.light).toEqual(original.light)
  })
  it('isolates reference parameters and landscape mode between slots and across entry changes', () => {
    const ui = reactive(useAppearance())
    ui.illuminationTab = 'surface'
    ui.editSurface({ mode: 'both', material: 'snow', reflectance: 0.75, skyExposure: 0 })
    ui.copyAppearance()
    ui.appearanceSlot = 'B'
    ui.editSurface({ mode: 'scattered', tiltDeg: 34 })
    ui.appearanceSlot = 'A'
    expect(ui.appearance.surface.mode).toBe('both')
    expect(ui.appearance.surface.tiltDeg).toBe(0)
    ui.editExposure({ shutterMs: 110 })
    ui.clearFlash()
    expect(ui.appearance.surface).toBe(defaultSurface)
    expect(ui.appearance.exposure.shutterMs).toBe(110)
    expect(ui.illuminationTab).toBe('sky')
    ui.appearanceSlot = 'B'
    expect(ui.appearance.surface).toBe(defaultSurface)
  })
})
