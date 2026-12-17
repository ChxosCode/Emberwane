import { describe, expect, it } from 'vitest'
import csv from '../../assets/catalog-hyg41.csv?raw'
import { eciToEquatorial, horizontalToEnu, unrotate, type Horizontal } from '../../astronomy/frames'
import { observeAt } from '../../astronomy/observation'
import { parseCatalog } from '../../renderer/catalog'
import {
  createFlashField,
  defaultFlash,
  fieldAt,
  sampleFlash,
  type SurfaceBeam,
} from '../illumination'
import { flights, observer, site } from '../illumination/examples'
import { extinctionMag } from '../visibility/atmosphere'
import { defaultConditions, environment, type Environment } from '../visibility/environment'
import { environmentAtPeak } from '../visibility/sightings'
import { createStarStudy, readStar, starDirection, type Star } from './catalog'
import { defaultPerception, type PerceptionState } from './types'

const trial = flights.trial
const at = trial.peakMs
const env = environmentAtPeak(trial, site, defaultConditions)
const physical = { ...defaultFlash, mode: 'physical' as const }
const settings = { ...defaultPerception, glare: false }
const catalog = parseCatalog(csv)
const faint = { hip: 104756, magnitude: 0 }
const selected = catalog.find((s) => s.hip === faint.hip)!
const gaze = starDirection(selected, env)
const beams: SurfaceBeam[] = []
const flash = sampleFlash(trial, at, observer, physical, 0.2, undefined, null, undefined, (b) =>
  beams.push(b),
)
const field = createFlashField()(flash.sources, physical, 0.2, site.elevationM)!
const state: PerceptionState = {
  utcMs: at,
  ambientLux: 0,
  directLux: 0,
  scatteredLux: 0,
  accumulatedDirectLuxS: 0,
  accumulatedSkyLuxS: 0,
  exposureLuxS: 0,
  glareCdM2: 0,
  scatterCdM2: fieldAt(field, gaze),
  baselineLimitMag: 0,
  contrastLimitMag: 0,
  effectiveLimitMag: 0,
  fastMag: 0,
  slowMag: 0,
  deficitMag: 0,
  separationDeg: null,
}
function source(hip: number, direction: Horizontal, sky: Environment = env): Star {
  const coords = eciToEquatorial(unrotate(horizontalToEnu(direction), sky.sky.eciToEnu))
  return { hip, ...coords, magnitude: 4 }
}

describe('Fixed-gaze star thresholds', () => {
  it('matches the three Chicago targets and isolates sky contrast, glare and delayed deficit', () => {
    const study = createStarStudy(catalog)
    const base = study(env, settings, state, null, [], faint)
    expect(base.target!.magnitude).toBe(6.12)
    expect(base.target!.baselineLimitMag).toBeCloseTo(6.18428, 5)
    expect(base.target!.marginMag).toBeCloseTo(0.06428, 5)
    expect(base.visibleCount).toBe(base.baselineCount)
    expect(base.lostCount).toBe(0)
    const peak = study(env, settings, state, field, beams, faint)
    expect(peak.target!.contrastLimitMag).toBeCloseTo(5.2509, 4)
    expect(peak.margins[catalog.indexOf(selected)]).toBeCloseTo(peak.target!.marginMag, 6)
    expect(peak.lostCount).toBeGreaterThan(0)
    expect(peak.visibleCount).toBe(peak.contrastCount)
    const glare = study(env, defaultPerception, state, field, beams, faint)
    expect(glare.target!.contrastLimitMag).toBeCloseTo(4.90775, 5)
    const remaining = study(env, settings, { ...state, deficitMag: 0.18 }, null, [], faint)
    expect(remaining.target!.marginMag).toBeLessThan(0)
    expect(remaining.baselineCount).toBe(remaining.contrastCount)
    expect(remaining.visibleCount).toBeLessThan(remaining.contrastCount)
    for (const hip of [760, 112519]) {
      const star = study(env, settings, { ...state, deficitMag: 0.18 }, null, [], {
        hip,
        magnitude: 0,
      })
      expect(star.target!.marginMag).toBeGreaterThan(0)
      expect(star.target!.baselineLimitMag).toBeCloseTo(hip === 760 ? 6.23616 : 6.233, 5)
    }
    expect(peak.margins).toEqual(study(env, settings, state, field, beams, faint).margins)
  })
  it('changes membership without camera clipping, handles missing targets and excludes hidden directions', () => {
    const gaze = { azimuthDeg: 359, altitudeDeg: 0 }
    const points = [1, 50, 55, 189].map((az, i) =>
      source(i + 1, { azimuthDeg: az, altitudeDeg: 20 }),
    )
    points.push(source(5, { azimuthDeg: 3, altitudeDeg: -10 }))
    const study = createStarStudy(points)
    const first = study(env, { ...settings, gaze }, state, null, [], { hip: 4, magnitude: 0 })
    expect(first.inFieldCount).toBe(1)
    expect(first.target!.inField).toBe(false)
    expect(first.target!.blocked).toBe(false)
    expect(first.margins[3]).toBeGreaterThan(0)
    expect(first.margins[4]).toBe(-Infinity)
    const hidden = study(
      env,
      { ...settings, gaze },
      state,
      null,
      [],
      { hip: 1, magnitude: 0 },
      () => true,
    )
    expect(hidden.inFieldCount).toBe(0)
    expect(hidden.target!.marginMag).toBe(-Infinity)
    expect(hidden.target!.blocked).toBe(true)
    const moved = study(
      env,
      { ...settings, gaze: { ...gaze, azimuthDeg: 44 } },
      state,
      null,
      [],
      faint,
    )
    expect(moved.inFieldCount).toBe(3)
    expect(moved.target).toBeNull()
    expect(moved.margins).toEqual(first.margins)
  })
  it('accounts for the disks and their enable switches', () => {
    for (const [year, hour, body, enable] of [
      [2024, 8, 'moon', 'moonlight'],
      [2026, 17, 'sun', 'sunlight'],
    ] as const) {
      const sky = observeAt({ site, epochUtcMs: Date.UTC(year, 11, 14, hour) }, 0)
      const active = environment(sky)
      const p = body === 'sun' ? sky.sun : active.moon
      expect(p.altitudeDeg).toBeGreaterThan(0)
      const study = createStarStudy([source(1, p, active)])
      const t = { hip: 1, magnitude: 4 }
      expect(study(active, settings, state, null, [], t).target!.blocked).toBe(true)
      const inactive = environment(sky, { ...defaultConditions, [enable]: false })
      expect(study(inactive, settings, state, null, [], t).target!.blocked).toBe(false)
    }
  })
  it('applies differential extinction once under a manual limit and never counts a synthetic star', () => {
    const manual = environment(env.sky, { ...defaultConditions, limit: 6.8 })
    const study = createStarStudy([])
    const fake = { hip: null, magnitude: 6.0 }
    const frame = study(manual, { ...settings, gaze }, state, field, beams, fake)
    const t = frame.target!
    expect(t.magnitude).toBe(6)
    expect(t.separationDeg).toBe(0)
    expect(t.baselineLimitMag).toBeCloseTo(7 - extinctionMag(gaze.altitudeDeg, 0.2), 10)
    expect(t.contrastLimitMag).toBeLessThan(t.baselineLimitMag)
    expect(frame.visibleCount).toBe(0)
    expect(frame.margins).toHaveLength(0)
    expect(t).toEqual(
      readStar(null, fake, manual, { ...settings, gaze }, state, state.scatterCdM2, beams),
    )
  })
  it('reprojects with the new astronomical snapshot and keeps all display gains out of the thresholds', () => {
    const study = createStarStudy([selected])
    const nominal = study(env, settings, state, field, beams, faint)
    const boosted = study(
      env,
      { ...settings, mode: 'diagnostic' },
      state,
      { ...field, gain: 1e4 },
      beams,
      faint,
    )
    expect(boosted).toEqual(nominal)
    const next = environment(observeAt({ site, epochUtcMs: env.sky.utcMs }, 600))
    const changed = study(next, settings, state, null, [], faint)
    expect(changed.target!.direction.azimuthDeg).not.toBe(nominal.target!.direction.azimuthDeg)
    expect(study(env, settings, state, field, beams, faint)).toEqual(nominal)
  })
})
