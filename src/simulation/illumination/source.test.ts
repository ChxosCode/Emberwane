import { describe, expect, it } from 'vitest'
import { DEG } from '../../astronomy/frames'
import { magnitude } from '../../astronomy/vector'
import { exposurePresets, type ExposureSettings } from '../appearance'
import { createArrivals, entryRegion } from '../arrivals'
import { compileComposition, compositionProfiles } from '../composition'
import { compileEmission, emissionProfiles, neutralColor } from '../emission'
import { compileMaterialEmission } from '../emission/composition'
import { flightObserver, receivedMagnitude } from '../flights/observer'
import { breakupDefaults } from '../fragmentation'
import { scale } from '../physics/path'
import {
  componentSolution,
  numericalSolution,
  previousUtc,
  solveTrace,
  type FlightSolution,
} from '../solutions'
import { ZERO_LUX } from '../visibility/environment'
import { sampleFlash } from './source'
import { defaultFlash } from './types'

const site = { latitudeDeg: 41.8781, longitudeDeg: -87.6298, elevationM: 180 }
const observer = flightObserver(site)
const epoch = Date.UTC(2026, 11, 14, 8, 1, 26, 533)
const entry = createArrivals(837294).between(epoch, epoch + 1, entryRegion(site, 150))[0]!
const intact = numericalSolution(solveTrace(entry, 'thermal'))
const camo = numericalSolution(solveTrace(entry, 'thermal', undefined, { camo: true }))
const breakup = { ...breakupDefaults('split'), trigger: 'time' as const, threshold: 1.15 }
const split = numericalSolution(solveTrace(entry, 'thermal', undefined, { breakup }))
const transfer = split.system!.branches[0]!.endMs
const dust = numericalSolution(
  solveTrace(entry, 'thermal', undefined, { breakup: breakupDefaults('dust') }),
)
const { instant, observation, video, speed } = exposurePresets

describe('Emitted and direct light', () => {
  it('uses the active camera zero point and projects onto the horizontal plane', () => {
    for (const f of [intact, camo, dust, split]) {
      const sample = sampleFlash(f, f.peakMs, observer, defaultFlash, 0.2)
      const magnitude = receivedMagnitude(observer, f, f.peakMs, 0.2)
      expect(sample.opticalW / f.light.peak!.opticalW).toBeCloseTo(1, 11)
      expect(sample.normalLux / (ZERO_LUX * 10 ** (-0.4 * magnitude))).toBeCloseTo(1, 12)
      expect(sample.sources.reduce((sum, p) => sum + p.lux100, 0) / ZERO_LUX).toBeCloseTo(
        f.peakIntensity,
        10,
      )
    }
    const sample = sampleFlash(intact, intact.peakMs, observer, defaultFlash, 0.2)
    expect(sample.normalLux * 1e6).toBeCloseTo(1.8003, 4)
    expect(sample.horizontalLux / sample.normalLux).toBeCloseTo(Math.sin(43.180406 * DEG), 7)
    expect(sample.sources[0]!.color).toEqual(neutralColor)
  })
  it('keeps atmospheric sources before masking, occultation, extinction and display gain', () => {
    const at = intact.peakMs
    const a = sampleFlash(intact, at, observer, defaultFlash, 0)
    const b = sampleFlash(intact, at, observer, { ...defaultFlash, mode: 'inspect', gain: 250 }, 0)
    expect(b).toEqual(a)
    const masked = sampleFlash(intact, at, observer, defaultFlash, 0.2, instant, null, () => true)
    expect(masked).toEqual({ ...a, normalLux: 0, horizontalLux: 0 })
    const far = flightObserver({
      latitudeDeg: -site.latitudeDeg,
      longitudeDeg: site.longitudeDeg + 180,
      elevationM: 0,
    })
    const hidden = sampleFlash(intact, at, far, defaultFlash, 0.2)
    expect(hidden.direction!.altitudeDeg).toBeLessThan(0)
    expect(hidden.sources).toHaveLength(1)
    expect(hidden.horizontalLux).toBe(0)
    expect(hidden.normalLux).toBe(0)
    const loss = sampleFlash(intact, at, observer, defaultFlash, 0.4)
    expect(loss.sources).toEqual(a.sources)
    expect(loss.normalLux).toBeLessThan(a.normalLux)
  })
  it('obeys inverse square, optical efficiency and the assumed camera-to-V offset', () => {
    const experiment = { massMg: 1e6, speedKmS: entry.relativeKmS, densityKgM3: 2000, heatMJkg: 6 }
    const trial = (efficiencyPercent: number) =>
      numericalSolution(solveTrace(entry, 'experiment', { ...experiment, efficiencyPercent }))
    const f = trial(0.7)
    const a = sampleFlash(f, f.peakMs, observer, defaultFlash, 0.2)
    const b = sampleFlash(trial(1.4), f.peakMs, observer, defaultFlash, 0.2)
    expect(b.normalLux / a.normalLux).toBeCloseTo(2, 12)
    expect(b.opticalW / a.opticalW).toBeCloseTo(2, 12)
    const twice = {
      ...observer,
      direction: (p: Parameters<typeof observer.direction>[0]) => {
        const d = observer.direction(p)
        return { ...d, enu: scale(d.enu, 2) }
      },
    }
    const distant = sampleFlash(f, f.peakMs, twice, defaultFlash, 0.2)
    expect(distant.normalLux / a.normalLux).toBeCloseTo(0.25, 12)
    const dim = sampleFlash(f, f.peakMs, observer, { ...defaultFlash, visualOffsetMag: 2.5 }, 0.2)
    expect(dim.horizontalLux / a.horizontalLux).toBeCloseTo(0.1, 12)
    expect(dim.opticalW).toBe(a.opticalW)
    const dark = sampleFlash(trial(0), f.peakMs, observer, defaultFlash, 0.2, observation)
    expect(dark).toEqual({
      sources: [],
      opticalW: 0,
      direction: null,
      normalLux: 0,
      horizontalLux: 0,
    })
  })
  it('preserves signed spectral tint and samples material at each emitting branch', () => {
    const spectral = compileEmission({ ...emissionProfiles.geminid, lines: 1, evolution: true })
    const at = intact.peakMs
    const fixed = sampleFlash(intact, at, observer, defaultFlash, 0.2, instant, spectral)
    expect(fixed.sources[0]!.color).toEqual(
      spectral.color(magnitude(intact.sampleMotion(at)!.velocity), entry.relativeKmS),
    )
    const light = compileMaterialEmission(dust, compileComposition(dust, compositionProfiles.ci), {
      lines: 1,
      evolution: true,
    })
    const t = dust.peakMs
    const flash = sampleFlash(dust, t, observer, defaultFlash, 0.2, instant, light)
    const live = dust.system!.branches.filter((b) => b.sampleMotion(t)?.intensity)
    expect(live.length).toBeGreaterThan(1)
    expect(flash.sources.map((s) => s.color)).toEqual(live.map((b) => light.colorAt(t, b.id)))
    expect(flash.normalLux).toBe(sampleFlash(dust, t, observer, defaultFlash, 0.2).normalLux)
  })
  it('rejects unsupported histories, invalid times, losses, calibration and exposure', () => {
    const bad = (f: FlightSolution) => sampleFlash(f, epoch, observer, defaultFlash, 0.2)
    expect(() => bad({ ...intact, model: 'classical' })).toThrow(RangeError)
    expect(() => bad(componentSolution(split, split.system!.branches[0]!.id)!)).toThrow(RangeError)
    expect(() => sampleFlash(intact, NaN, observer, defaultFlash, 0.2)).toThrow(RangeError)
    expect(() => sampleFlash(intact, epoch, observer, defaultFlash, -0.1)).toThrow(RangeError)
    expect(() =>
      sampleFlash(intact, epoch, observer, { ...defaultFlash, visualOffsetMag: Infinity }, 0.2),
    ).toThrow(RangeError)
    expect(() =>
      sampleFlash(intact, epoch, observer, defaultFlash, 0.2, { ...instant, shutterMs: 181 }),
    ).toThrow(RangeError)
  })
})

// Independent 5 µs midpoint sum of direct light with the observer's
// existing apparent-magnitude function, before display gain.
function directReference(f: FlightSolution, at: number, e: ExposureSettings) {
  const n = Math.ceil(e.shutterMs / 0.005)
  let sum = 0
  for (let i = 0; i < n; i++) {
    const u = (i + 0.5) / n
    const mag = receivedMagnitude(observer, f, at - u * e.shutterMs, 0.2)
    sum += 10 ** (-0.4 * mag) * (e.taper ? 2 * (1 - u) : 1)
  }
  return (ZERO_LUX * sum) / n
}

describe('Shutter support and transfers', () => {
  it('normalizes to the entire shutter, including intervals with no light', () => {
    const point = intact.sampleMotion(intact.peakMs)!
    const constant = { ...intact, sampleMotion: () => point }
    const read = (t: number, e: ExposureSettings) =>
      sampleFlash(constant, t, observer, defaultFlash, 0.2, e).normalLux
    const full = read(epoch, instant)
    expect(read(epoch - 1, instant)).toBe(0)
    expect(read(epoch + 16, video) / full).toBeCloseTo(1, 12)
    expect(read(epoch + 8, video) / full).toBeCloseTo(0.5, 12)
    expect(read(epoch + 25, observation) / full).toBeCloseTo(0.75, 12)
    expect(read(intact.endMs + 25, observation) / full).toBeCloseTo(0.25, 12)
    expect(read(intact.endMs + 50, observation)).toBe(0)
  })
  it('uses multiplicity once and keeps the parent open at the split', () => {
    const before = sampleFlash(split, previousUtc(transfer), observer, defaultFlash, 0.2)
    const after = sampleFlash(split, transfer, observer, defaultFlash, 0.2)
    expect(before.sources).toHaveLength(1)
    expect(after.sources).toHaveLength(1)
    expect(split.system!.branches[1]!.multiplicity).toBe(8)
    expect(after.opticalW).toBeCloseTo(split.sample(transfer)!.opticalW, 10)
    expect(after.opticalW).toBeGreaterThan(before.opticalW)
    const a = sampleFlash(split, transfer + 0.25, observer, defaultFlash, 0.2, speed)
    expect(a.opticalW).toBeLessThan(after.opticalW)
    expect(a.opticalW).toBeGreaterThan(before.opticalW)
  })
  it('agrees with fine quadrature at abrupt transitions and ignores wake and tracking', () => {
    const cases: [FlightSolution, number, ExposureSettings][] = [
      [split, transfer + 0.25, speed],
      [dust, dust.peakMs + 2.5, observation],
      [intact, intact.peakMs + 5.123, video],
      [intact, intact.peakMs + 55, { ...video, shutterMs: 180 }],
    ]
    for (const [f, t, e] of cases) {
      const flash = sampleFlash(f, t, observer, defaultFlash, 0.2, e)
      expect(flash.normalLux / directReference(f, t, e)).toBeCloseTo(1, 3)
      const replay = sampleFlash(f, t, observer, defaultFlash, 0.2, {
        ...e,
        wake: 0.55,
        decayMs: 70,
        tracking: true,
      })
      expect(replay).toEqual(flash)
    }
  })
})
