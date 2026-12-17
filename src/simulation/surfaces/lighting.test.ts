import { describe, expect, it } from 'vitest'
import { observeAt } from '../../astronomy/observation'
import { exposurePresets } from '../appearance'
import { createArrivals, entryRegion } from '../arrivals'
import { compileEmission, emissionProfiles } from '../emission'
import { flightObserver } from '../flights/observer'
import { breakupDefaults } from '../fragmentation'
import { createFlashField, defaultFlash, sampleFlash } from '../illumination'
import { numericalSolution, solveTrace } from '../solutions'
import { defaultConditions, environment } from '../visibility/environment'
import {
  createSurfaceModel,
  defaultSurface,
  directLight,
  materials,
  measureSurface,
  surfaceNormal,
  type SurfaceBeam,
} from './index'

const site = { latitudeDeg: 41.8781, longitudeDeg: -87.6298, elevationM: 180 }
const observer = flightObserver(site)
const epoch = Date.UTC(2026, 11, 14, 8, 1, 26, 533)
const entry = createArrivals(837294).between(epoch, epoch + 1, entryRegion(site, 150))[0]!
const intact = numericalSolution(solveTrace(entry, 'thermal'))
const fragmented = numericalSolution(
  solveTrace(entry, 'thermal', undefined, { breakup: breakupDefaults('combined') }),
)
const flash = { ...defaultFlash, mode: 'physical' as const }
const env = environment(observeAt({ epochUtcMs: epoch, site }, 0))
const up = { x: 0, y: 0, z: 1 }
const north = { x: 0, y: 1, z: 0 }
const beam: SurfaceBeam = { normalLux: 1, direction: north, blocked: false, color: [1, 1, 1] }
const wall = { ...defaultSurface, tiltDeg: 90 }
const createSky = createFlashField()
const model = createSurfaceModel()

describe('Local direct light at the observer', () => {
  it('projects individual beams onto front, tangent and rear surfaces', () => {
    const light = model.lighting([beam], null, env)
    const flat = measureSurface(light, defaultSurface)
    expect(flat.directLux).toBe(0)
    expect(flat.incidenceDeg).toBe(90)
    const front = measureSurface(light, wall)
    expect(front.directLux).toBe(1)
    expect(front.incidenceDeg).toBe(0)
    const rear = measureSurface(light, { ...wall, azimuthDeg: 180 })
    expect(rear.directLux).toBe(0)
    expect(rear.incidenceDeg).toBe(180)
    const opposing = { ...beam, direction: { x: 0, y: -1, z: 0 } }
    expect(directLight([beam, opposing], north)).toEqual([1, 1, 1, 1])
    const half = { ...beam, normalLux: 0.5 }
    expect(directLight([half, half], north)).toEqual(directLight([beam], north))
    expect(directLight([{ ...beam, blocked: true }], north)).toEqual([0, 0, 0, 0])
  })
  it('keeps unattenuated direct light in a transparent atmosphere, even with zero sky exposure', () => {
    const beams: SurfaceBeam[] = []
    const dark = sampleFlash(
      intact,
      intact.peakMs,
      observer,
      flash,
      0,
      undefined,
      null,
      undefined,
      (s) => beams.push(s),
    )
    expect(createSky(dark.sources, flash, 0, 180)).toBeNull()
    const light = model.lighting(beams, null, env)
    const ground = measureSurface(light, { ...defaultSurface, skyExposure: 0 })
    expect(ground.directLux).toBe(dark.horizontalLux)
    expect(ground.scatteredLux).toBe(0)
    expect(ground.baselineLux).toBe(0)
    expect(ground.addedCdM2).toBeGreaterThan(0)
    expect(ground.addedCdM2).toBe(ground.reflectedCdM2)
    expect(beams[0]!.color).toEqual([1, 1, 1])
  })
  it('retains the terrain flag separately from Earth occultation and allows indirect light', () => {
    const beams: SurfaceBeam[] = []
    const masked = sampleFlash(
      intact,
      intact.peakMs,
      observer,
      flash,
      0.2,
      undefined,
      null,
      () => true,
      (s) => beams.push(s),
    )
    expect(masked.normalLux).toBe(0)
    expect(beams[0]!.blocked).toBe(true)
    const field = createSky(masked.sources, flash, 0.2, 180)
    const ground = measureSurface(model.lighting(beams, field, env), defaultSurface)
    expect(ground.directLux).toBe(0)
    expect(ground.incidenceDeg).toBeNull()
    expect(ground.scatteredLux * 1e6).toBeCloseTo(0.197, 2)
    const far = flightObserver({
      latitudeDeg: -site.latitudeDeg,
      longitudeDeg: site.longitudeDeg + 180,
      elevationM: 0,
    })
    const hidden: SurfaceBeam[] = []
    sampleFlash(intact, intact.peakMs, far, flash, 0.2, undefined, null, undefined, (s) =>
      hidden.push(s),
    )
    expect(hidden).toHaveLength(0)
  })
  it('matches 4E shutter and branch weights for the whole flight and preserves chromatic light', () => {
    const beams: SurfaceBeam[] = []
    const t = fragmented.peakMs
    const exposure = exposurePresets.observation
    const spectra = compileEmission({ ...emissionProfiles.depleted, lines: 1 })
    const run = () =>
      sampleFlash(fragmented, t, observer, flash, 0.2, exposure, spectra, undefined, (s) =>
        beams.push(s),
      )
    const sampled = run()
    expect(beams.length).toBeGreaterThan(1)
    expect(beams.reduce((a, b) => a + b.normalLux, 0)).toBeCloseTo(sampled.normalLux, 15)
    expect(directLight(beams, up)[3]).toBeCloseTo(sampled.horizontalLux, 15)
    expect(beams[0]!.color).not.toEqual([1, 1, 1])
    const original = beams.splice(0)
    run()
    expect(beams).toEqual(original)
    const ground = measureSurface(model.lighting(beams, null, env), defaultSurface)
    const [r, g, b, y] = ground.addedColor
    expect(0.21263900587151027 * r + 0.715168678767756 * g + 0.07219231536073371 * b).toBeCloseTo(
      y,
      15,
    )
    expect(y).toBe(ground.addedCdM2)
  })
})

describe('Reference-plane measurements', () => {
  it('adds lux before reflection, scales openness only on diffuse light and ignores visualization settings', () => {
    const rgba = new Float32Array(4 * 144 * 73).fill(1)
    const field = { width: 144, height: 73, rgba, gain: 1 }
    const light = model.lighting([beam], field, env)
    const face = measureSurface(light, wall)
    const half = measureSurface(light, { ...wall, skyExposure: 0.5 })
    expect(half.directLux).toBe(1)
    expect(half.scatteredLux).toBe(face.scatteredLux / 2)
    expect(half.baselineLux).toBe(face.baselineLux / 2)
    expect(half.totalLux).toBe(half.baselineLux + half.directLux + half.scatteredLux)
    expect(face.addedLux).toBeCloseTo(1 + Math.PI / 2, 3)
    expect(face.addedCdM2).toBeCloseTo((0.18 * face.addedLux) / Math.PI, 10)
    const twice = measureSurface(light, { ...wall, reflectance: 0.36 })
    expect(twice.reflectedCdM2).toBe(2 * face.reflectedCdM2)
    expect(twice.totalLux).toBe(face.totalLux)
    expect(
      measureSurface(model.lighting([beam], { ...field, gain: 1e4 }, env), {
        ...wall,
        mode: 'direct',
      }),
    ).toEqual(face)
    for (const [id, m] of Object.entries(materials)) {
      const s = measureSurface(light, {
        ...wall,
        material: id as keyof typeof materials,
        reflectance: m.reflectance,
      })
      expect(s.directLux).toBe(face.directLux)
      expect(s.reflectedCdM2).toBeCloseTo((face.totalLux * m.reflectance) / Math.PI, 10)
    }
  })
  it('reuses the ambient sky, includes the visible disks and honors solar, lunar and terrain overrides', () => {
    const baseline = model.lighting([], null, env)
    expect(baseline.ambient).toBe(model.lighting([beam], null, env).ambient)
    expect(baseline.daylight).toHaveLength(0)
    expect(baseline.baselineLux * 1e6).toBeCloseTo(995, -1)
    const ground = measureSurface(baseline, defaultSurface)
    expect(ground.totalLux).toBe(baseline.baselineLux)
    expect(ground.addedCdM2).toBe(0)
    const moon = observeAt({ site, epochUtcMs: Date.UTC(2024, 11, 14, 8) }, 0)
    const night = environment(moon)
    const moonlight = model.lighting([], null, night)
    const obscured = model.lighting([], null, night, () => true)
    const unlit = model.lighting(
      [],
      null,
      environment(moon, { ...defaultConditions, moonlight: false }),
    )
    expect(moonlight.daylight).toHaveLength(1)
    expect(moonlight.baselineLux).toBeGreaterThan(obscured.baselineLux)
    expect(obscured.baselineLux).toBeGreaterThan(unlit.baselineLux)
    expect(unlit.baselineLux).toBe(baseline.baselineLux)
    const day = observeAt({ site, epochUtcMs: Date.UTC(2026, 11, 14, 17) }, 0)
    expect(model.lighting([], null, environment(day)).baselineLux).toBeGreaterThan(1e4)
    const noonOff = environment(day, { ...defaultConditions, sunlight: false, moonlight: false })
    expect(model.lighting([], null, noonOff).baselineLux).toBe(baseline.baselineLux)
  })
  it('respects the ENU azimuth convention and rejects invalid settings', () => {
    expect(surfaceNormal(wall)).toEqual(north)
    expect(surfaceNormal({ ...wall, azimuthDeg: 90 }).x).toBeCloseTo(1, 9)
    expect(surfaceNormal({ ...wall, azimuthDeg: 451 })).toEqual(
      surfaceNormal({ ...wall, azimuthDeg: 91 }),
    )
    const light = model.lighting([], null, env)
    for (const overrides of [
      { tiltDeg: -1 },
      { tiltDeg: 91 },
      { azimuthDeg: NaN },
      { reflectance: 1.1 },
      { skyExposure: -1 },
    ]) {
      expect(() => measureSurface(light, { ...wall, ...overrides })).toThrow(RangeError)
    }
  })
})
