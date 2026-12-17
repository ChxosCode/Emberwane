import { describe, expect, it } from 'vitest'
import { WGS84 } from '../../astronomy/earth'
import { magnitude } from '../../astronomy/vector'
import { ENTRY_KM } from '../arrivals'
import { solveThermal, type ThermalState } from './index'
import { observedGeminids } from './observed-data'
import { compareObserved, comparisonEntry, type ObservedGeminid } from './observed'

describe('Henych Geminid observations', () => {
  it('retains all faint video records, including samples before the first measured position', () => {
    expect(new Set(observedGeminids.map((o) => o.code)).size).toBe(14)
    expect(observedGeminids.filter((o) => o.code.startsWith('22c12'))).toHaveLength(8)
    expect(observedGeminids.reduce((n, o) => n + o.track.length, 0)).toBe(816)
    expect(observedGeminids.reduce((n, o) => n + o.light.length, 0)).toBe(758)
    for (const event of observedGeminids) {
      expect(event.track[0]!.slice(0, 2)).toEqual([0, 0])
      expect(event.track.every(([t], i, all) => !i || t > all[i - 1]![0])).toBe(true)
      expect(event.light.every(([t], i, all) => !i || t >= all[i - 1]![0])).toBe(true)
      const entry = comparisonEntry(event)
      expect(entry.id).toBe(event.code)
      expect(entry.positionEcefKm.x).toBe(WGS84.equatorialRadiusKm + ENTRY_KM)
      expect(entry.velocityEcefKmS.x).toBeLessThan(0)
      expect(magnitude(entry.velocityEcefKmS)).toBeCloseTo(event.speedKmS, 10)
    }
    const faint = observedGeminids.find((o) => o.code === '22c12256')!
    expect(faint.massMg).toBe(5.7)
    expect(faint.light[0]).toEqual([-0.008336, 6.35])
    expect(faint.track[0]).toEqual([0, 0, 98378.6])
    expect(faint.fwhmS).toBeCloseTo(0.07531, 6)
  })
  it('compares thermal samples to the measured trajectory and light curve of Geminid 21', () => {
    const event = observedGeminids.find((e) => e.code === '22c13123')!
    const path: ThermalState[] = []
    const solution = solveThermal(comparisonEntry(event), { onSample: (s) => path.push(s) })
    const result = compareObserved(event, path)
    expect(result.trackMatches).toBe(114)
    expect(result.lightMatches).toBe(71)
    expect(result.observedPeakM).toBeCloseTo(94083.425, 2)
    expect(result.observedPeakMag).toBe(-0.21)
    expect(result.modeledPeakMag).toBeCloseTo(solution.light.peak!.absoluteMag, 4)
    // Numerical regression for the 3B reference, not an accuracy claim.
    expect(result.peakDelayS).toBeCloseTo(0.657, 2)
    expect(result.lagRmsM).toBeCloseTo(427, -1)
    expect(result.magRms).toBeCloseTo(3.46, 1)
  })

  const observed: ObservedGeminid = {
    code: 'test',
    massMg: 1,
    speedKmS: 35,
    slopeDeg: 90,
    fwhmS: 1,
    track: [
      [0, 0, 100000],
      [0.5, 9750, 90250],
      [1, 19000, 81000],
    ],
    light: [
      [0, -2.5 * Math.log10(0.55)],
      [0.5, 0],
      [1, 1],
      [2, 2],
    ],
  }
  const model = [
    { elapsedS: 0, altitudeM: 110000, distanceM: 0, absoluteMag: 2.5 },
    { elapsedS: 1, altitudeM: 90000, distanceM: 20000, absoluteMag: 0 },
    { elapsedS: 1.5, altitudeM: 80000, distanceM: 30000, absoluteMag: 1 },
  ]
  it('interpolates flux on the same clock as lag and marks truncated light curves', () => {
    const result = compareObserved(observed, model)
    expect(result.lightMatches).toBe(3)
    expect(result.trackMatches).toBe(2)
    expect(result.lightTotal).toBe(4)
    expect(result.trackTotal).toBe(2)
    expect(result.magRms).toBeNull()
    const complete = compareObserved({ ...observed, light: observed.light.slice(0, 3) }, model)
    expect(complete.magRms).toBeCloseTo(0, 12)
    expect(result.peakDelayS).toBe(0)
    expect(result.lagRmsM).toBeCloseTo(Math.sqrt((250 ** 2 + 1000 ** 2) / 2), 9)
    expect(result.observedPeakM).toBe(90250)
    expect(result.modeledPeakM).toBe(90000)
  })
  it('withholds partial lag and dark-frame RMS without extrapolating', () => {
    const clipped = compareObserved(observed, model.slice(0, 2))
    expect(clipped.trackMatches).toBe(1)
    expect(clipped.lagRmsM).toBeNull()
    const dark = compareObserved(
      {
        ...observed,
        light: [
          [0, 1],
          [0.5, 0],
          [1, 2],
        ],
      },
      model.map((s, i) => (i === 2 ? { ...s, absoluteMag: Infinity } : s)),
    )
    expect(dark.lightMatches).toBe(2)
    expect(dark.lightTotal).toBe(3)
    expect(dark.magRms).toBeNull()
  })
  it('retains the timing discrepancy without realigning to the brightest samples', () => {
    const delayed = compareObserved({ ...observed, light: [[0.25, 0]] }, model)
    expect(delayed.peakDelayS).toBe(0.25)
    expect(delayed.observedPeakM).toBe(95125)
    expect(delayed.magRms).toBeGreaterThan(0)
    expect(() => compareObserved(observed, model.slice(1))).toThrow(RangeError)
    expect(() =>
      compareObserved(
        observed,
        model.map((p) => ({ ...p, absoluteMag: Infinity })),
      ),
    ).toThrow(RangeError)
  })
})
