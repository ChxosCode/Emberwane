import { describe, expect, it } from 'vitest'
import { observeAt } from '../astronomy/observation'
import { createArrivals, entryRegion } from '../simulation/arrivals'
import { compileEmission, emissionProfiles } from '../simulation/emission'
import { flightObserver } from '../simulation/flights/observer'
import { breakupDefaults } from '../simulation/fragmentation'
import { createFlashField, defaultFlash, sampleFlash } from '../simulation/illumination'
import { numericalSolution, previousUtc, solveTrace } from '../simulation/solutions'
import {
  createSurfaceModel,
  defaultSurface,
  measureSurface,
  type SurfaceBeam,
  type SurfaceSettings,
} from '../simulation/surfaces'
import { environment } from '../simulation/visibility/environment'
import { createFlashGraph, type SurfaceMetric } from './flashPlot'
import { createSurfaceProbe } from './surfacePlot'

const site = { latitudeDeg: 41.8781, longitudeDeg: -87.6298, elevationM: 180 }
const observer = flightObserver(site)
const start = Date.UTC(2026, 11, 14, 8, 6, 6, 654)
const entry = createArrivals(837294).between(start, start + 1, entryRegion(site, 150))[0]!
const flight = numericalSolution(solveTrace(entry, 'thermal'))
const split = numericalSolution(
  solveTrace(entry, 'thermal', undefined, { breakup: breakupDefaults('combined') }),
)
const mask = { width: 1, height: 1, alpha: Uint8Array.of(0) }
const env = environment(observeAt({ site, epochUtcMs: start }, 0))
const toward = { ...defaultSurface, tiltDeg: 45, azimuthDeg: 324 }
const away = { ...toward, azimuthDeg: 144 }
const graph = (metric: SurfaceMetric, settings: SurfaceSettings = toward) =>
  createFlashGraph(flight, observer, mask, defaultFlash, 0.2, 180, metric, null, { settings, env })

describe('Instantaneous reference surface graph', () => {
  it('keeps all five curves in physical units and includes the full-flight peak through zoom', () => {
    const direct = graph('surfaceDirect'),
      sky = graph('surfaceSky'),
      added = graph('surfaceAdded')
    const total = graph('surfaceTotal'),
      reflected = graph('surfaceReflected')
    const t = flight.peakMs
    expect(direct.value(t)).toBeGreaterThan(310)
    expect(sky.value(t)).toBeGreaterThan(50)
    expect(added.value(t)).toBeCloseTo(direct.value(t)! + sky.value(t)!, 10)
    expect(total.value(t)! - added.value(t)!).toBeCloseTo(
      total.value(start)! - added.value(start)!,
      10,
    )
    expect(reflected.value(t)).toBeCloseTo((added.value(t)! * toward.reflectance) / Math.PI, 10)
    expect(added.peak!.utcMs).toBeGreaterThan(t)
    expect(added.series(start, flight.endMs, 8).points).toContainEqual(added.peak)
    expect(added.series(start, t, 8).points).not.toContainEqual(added.peak)
    expect(added.value(flight.endMs + 1)).toBeNull()
    expect(graph('surfaceReflected', { ...toward, reflectance: 0 }).peak).toBeNull()
  })
  it('does not find a spurious peak in uniform background or change readings with display gain', () => {
    const dark = numericalSolution(
      solveTrace(entry, 'experiment', {
        massMg: entry.massMg,
        speedKmS: entry.relativeKmS,
        densityKgM3: 2000,
        heatMJkg: 6,
        efficiencyPercent: 0,
      }),
    )
    const ref = { settings: toward, env }
    const total = createFlashGraph(
      dark,
      observer,
      mask,
      defaultFlash,
      0.2,
      180,
      'surfaceTotal',
      null,
      ref,
    )
    expect(total.value(start)).toBeGreaterThan(0)
    expect(total.peak).toBeNull()
    const sample = createSurfaceProbe(flight, observer, mask, defaultFlash, 0.2, 180, ref)
    const first = sample(flight.peakMs)
    const inspect = createSurfaceProbe(
      flight,
      observer,
      mask,
      { ...defaultFlash, mode: 'inspect', gain: 10000 },
      0.2,
      180,
      ref,
    )
    expect(inspect(flight.peakMs)).toEqual(first)
    const rear = createSurfaceProbe(flight, observer, mask, defaultFlash, 0.2, 180, {
      settings: away,
      env,
    })
    const other = rear(flight.peakMs)
    expect(other.directLux).toEqual(0)
    expect(other.scatteredLux).toBeGreaterThan(0)
    expect(other.scatteredLux).toBeLessThan(first.scatteredLux)
    expect(sample(flight.endMs + 1).addedLux).toBe(0)
    expect(sample(flight.peakMs)).toEqual(first)
  })
  it('interpolates angular transport only, preserving transfer timing, tint and direct light', () => {
    const build = createFlashField(),
      model = createSurfaceModel()
    const emission = compileEmission(emissionProfiles.geminid)
    const t = split.system!.branches[0]!.endMs
    for (const settings of [
      defaultFlash,
      { ...defaultFlash, aerosolShare: 1, directionality: 0.85, scaleHeightKm: 3 },
    ]) {
      const at = createSurfaceProbe(split, observer, mask, settings, 0.45, 180, {
        settings: toward,
        env,
        emission,
      })
      for (const utcMs of [previousUtc(t), t, t + 10, split.peakMs, split.peakMs + 125]) {
        const beams: SurfaceBeam[] = []
        const all = sampleFlash(
          split,
          utcMs,
          observer,
          settings,
          0.45,
          undefined,
          emission,
          undefined,
          (b) => beams.push(b),
        )
        const field = build(all.sources, { ...settings, mode: 'physical' }, 0.45, 180)
        const expected = measureSurface(model.lighting(beams, field, env), toward)
        const v = at(utcMs)
        expect(v.directLux).toBe(expected.directLux)
        expect(v.incidenceDeg).toBe(expected.incidenceDeg)
        expect(expected.scatteredLux).toBeGreaterThan(0)
        expect(Math.abs(v.scatteredLux / expected.scatteredLux - 1)).toBeLessThan(0.005)
        for (const [channel, color] of v.addedColor.entries())
          expect(Math.abs(color - expected.addedColor[channel]!)).toBeLessThan(
            0.005 * expected.addedCdM2,
          )
      }
    }
  })
  it('keeps direct light at zero extinction and sky fill with a masked source near the horizon', () => {
    const far = flightObserver({ ...site, latitudeDeg: 35 })
    const wall = { ...mask, alpha: Uint8Array.of(255) }
    const ref = { settings: defaultSurface, env }
    const at = (terrain: typeof mask, k: number) =>
      createSurfaceProbe(flight, far, terrain, defaultFlash, k, 180, ref)(flight.peakMs)
    const transparent = at(mask, 0)
    expect(transparent.directLux).toBeGreaterThan(0)
    expect(transparent.scatteredLux).toBe(0)
    const visible = at(mask, 0.2),
      hidden = at(wall, 0.2)
    expect(visible.directLux).toBeGreaterThan(0)
    expect(hidden.directLux).toBe(0)
    expect(hidden.scatteredLux).toBeGreaterThan(0)
    expect(hidden.scatteredLux).toBe(visible.scatteredLux)
    const sources = sampleFlash(flight, flight.peakMs, far, defaultFlash, 0.2).sources
    const field = createFlashField()(sources, { ...defaultFlash, mode: 'physical' }, 0.2, 180)
    const baseline = createSurfaceModel().lighting([], field, env)
    const expected = measureSurface(baseline, defaultSurface)
    expect(Math.abs(hidden.scatteredLux / expected.scatteredLux - 1)).toBeLessThan(0.01)
  })
})
