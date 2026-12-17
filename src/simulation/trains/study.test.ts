import { describe, expect, it } from 'vitest'
import { geodeticToEcef } from '../../astronomy/earth'
import { add, magnitude, subtract } from '../../astronomy/vector'
import { ENTRY_KM } from '../arrivals'
import { compileComposition, compositionProfiles, elements, sumInventory } from '../composition'
import { breakupDefaults } from '../fragmentation'
import { scale } from '../physics/path'
import { numericalSolution, solveTrace } from '../solutions'
import { survey, trainPairs } from './fixtures'
import { compileTrain, defaultTrain, inBand, trainCurve } from './index'
import { beginningMs, exposureMean, toTrainEntry, vaporInLayer } from './study'

describe('WiPT2 and GMN comparison', () => {
  it('keeps short trails and obscured durations separate and pairs controls without reuse', () => {
    expect(survey.persistent + survey.short + survey.noTrain).toBe(238)
    expect(survey.durations.reduce((n, bin) => n + bin.count, 0)).toBe(survey.persistent)
    expect(survey.durations.reduce((n, bin) => n + bin.obscured, 0)).toBe(2)
    expect(new Set(trainPairs.map((p) => p.event)).size).toBe(6)
    expect(new Set(trainPairs.flatMap((p) => [p.parent.id, p.control.id])).size).toBe(12)
    const censored = trainPairs.filter((p) => p.obscured)
    expect(censored).toHaveLength(1)
    expect(censored[0]).toMatchObject({ event: '59927_03_519_0336', lowerMin: 10, upperMin: 15 })
  })

  it('uses the fractional UTC and recovers each observed beginning within shell epoch rounding', () => {
    for (const row of trainPairs.flatMap((p) => [p.parent, p.control])) {
      const e = toTrainEntry(row)
      expect(Math.abs(e.elevationM - ENTRY_KM * 1000)).toBeLessThan(0.2)
      expect(e.massMg).toBeGreaterThan(0)
      expect(e.utcMs).toBeLessThan(beginningMs(row))
      const backToStart = add(
        e.positionEcefKm,
        scale(e.velocityEcefKmS, (beginningMs(row) - e.utcMs) / 1000),
      )
      const [latitudeDeg, longitudeDeg, heightKm] = row.begin
      const measured = geodeticToEcef({ latitudeDeg, longitudeDeg, elevationM: heightKm * 1000 })
      expect(magnitude(subtract(backToStart, measured))).toBeLessThan(row.vInit * 0.000501)
    }
    const row = trainPairs[0]!.parent
    expect(beginningMs(row)).toBeCloseTo(Date.UTC(2021, 11, 11, 7, 26, 19, 659) + 0.171, 3)
    expect(() => beginningMs({ ...row, jd: row.jd + 1 / 86400 })).toThrow(/UTC/)
    expect(() => toTrainEntry({ ...row, begin: row.end, end: row.begin })).toThrow(/descending/)
  })

  it('separates the meteor peak from the train altitude and conserves vapor through transfers', () => {
    const p = trainPairs.find((p) => p.obscured)!
    expect(p.parent.peakKm).toBe(68.956)
    expect(p.bottomKm).toBeGreaterThan(p.parent.peakKm)
    const entry = toTrainEntry(p.parent)
    for (const [mode, expectedMg] of [
      ['intact', 38.5],
      ['erosion', 1247.28],
    ] as const) {
      const options = mode === 'intact' ? {} : { breakup: breakupDefaults(mode) }
      const flight = numericalSolution(solveTrace(entry, 'thermal', undefined, options))
      const c = compileComposition(flight, compositionProfiles.ci)
      const nominal = vaporInLayer(c, p.bottomKm, p.topKm)
      expect(sumInventory(nominal)).toBeCloseTo(expectedMg, 2)
      const all = vaporInLayer(c, 0, 121)
      const r = compileTrain(c)
      const sampled = inBand(r, p.bottomKm, p.topKm)
      for (const e of elements) {
        expect(all[e]).toBeCloseTo(c.budget.vaporizedMg[e], 8)
        expect(Math.abs(sampled[e] - nominal[e])).toBeLessThan(1e-5 * entry.massMg)
      }
      // Synthetic exposure begins at flight end. Every afterglow contribution
      // then decays with the same time constant, regardless of release time.
      const signal = (t: number) => trainCurve(r, t, defaultTrain).afterglow
      const average = exposureMean(r.endMs + 6500, signal)
      const tau = defaultTrain.afterglowS
      expect(average / signal(r.endMs)).toBeCloseTo((-tau * Math.expm1(-5 / tau)) / 5, 4)
    }
  })

  it('excludes readout and corrects the archive timestamp before quadrature', () => {
    const stamp = Date.UTC(2022, 11, 14, 3, 56, 31)
    expect(exposureMean(stamp, (t) => t - stamp)).toBe(-4000)
    expect(exposureMean(stamp, (t) => Number(t > stamp - 1500 || t < stamp - 6500))).toBe(0)
    expect(() => exposureMean(stamp, () => 1, 0)).toThrow(/samples/)
  })
})
