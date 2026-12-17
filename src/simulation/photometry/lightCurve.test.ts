import { describe, expect, it } from 'vitest'
import { analyzeLight, constantPhotometry, powerToMagnitude, type LightPoint } from './index'

const model = constantPhotometry(0.007, 5)
function sample(elapsedS: number, opticalW: number, opticalJ: number): LightPoint {
  return { elapsedS, altitudeM: 100000 - 1000 * elapsedS, opticalW, opticalJ }
}

describe('Intrinsic optical milestones', () => {
  it('finds the exact crossings and energy interval of a triangular pulse', () => {
    const summary = analyzeLight([sample(0, 0, 0), sample(1, 10, 5), sample(2, 0, 10)], model, 0)
    expect(summary.peak).toEqual({
      elapsedS: 1,
      altitudeM: 99000,
      opticalW: 10,
      absoluteMag: powerToMagnitude(10, model),
    })
    expect(summary.intervals).toEqual([
      {
        startS: 0.5,
        endS: 1.5,
        startAltitudeM: 99500,
        endAltitudeM: 98500,
        clippedStart: false,
        clippedEnd: false,
      },
    ])
    expect(summary.halfMaximum).toEqual(summary.intervals[0])
    expect(summary.fwhmS).toBe(1)
    expect(summary.opticalJ).toBe(10)
    expect(summary.energy05S).toBeCloseTo(Math.sqrt(0.1), 13)
    expect(summary.energy95S).toBeCloseTo(2 - Math.sqrt(0.1), 13)
  })

  it('recovers a quadratic peak between unequal intervals and handles a level above every sample', () => {
    for (const t of [1.9, 2.1]) {
      const trace = [0, 1, 2, 2.8, 4].map((x) => sample(x, 5 - (x - t) ** 2, 5 * x))
      const summary = analyzeLight(trace, model, powerToMagnitude(4.995, model))
      expect(summary.peak?.elapsedS).toBeCloseTo(t, 12)
      expect(summary.peak?.altitudeM).toBeCloseTo(100000 - 1000 * t, 8)
      expect(summary.peak?.opticalW).toBeCloseTo(5, 12)
      expect(summary.intervals).toHaveLength(1)
      expect(summary.intervals[0]!.startS).toBeLessThan(t)
      expect(summary.intervals[0]!.endS).toBeGreaterThan(t)
    }
  })

  it('keeps separate threshold intervals and uses only the main peak for FWHM', () => {
    const trace = [
      sample(0, 7, 0),
      sample(1, 0, 3.5),
      sample(3, 10, 13.5),
      sample(5, 0, 23.5),
      sample(6, 8, 27.5),
    ]
    const summary = analyzeLight(trace, model, 0)
    expect(summary.intervals).toHaveLength(3)
    expect(summary.intervals[0]).toMatchObject({ clippedStart: true, clippedEnd: false })
    expect(summary.intervals[1]).toMatchObject({
      startS: 2,
      endS: 4,
      clippedStart: false,
      clippedEnd: false,
    })
    expect(summary.intervals[2]).toMatchObject({ clippedStart: false, clippedEnd: true })
    expect(summary.halfMaximum).toEqual(summary.intervals[1])
    expect(summary.fwhmS).toBe(2)
    const brighter = analyzeLight(trace, model, -5)
    expect(brighter.intervals).toHaveLength(0)
    expect(brighter.peak).toEqual(summary.peak)
    expect(brighter.energy95S).toBe(summary.energy95S)
  })

  it('preserves exact knots and a flat peak without inserting false extrema', () => {
    const s = analyzeLight(
      [0, 5, 10, 10, 5, 0].map((p, i) => sample(i, p, [0, 2.5, 10, 20, 27.5, 30][i]!)),
      model,
      0,
    )
    expect(s.peak?.elapsedS).toBe(2)
    expect(s.intervals).toHaveLength(1)
    expect(s.fwhmS).toBe(3)
    expect(s.intervals[0]).toMatchObject({ startS: 1, endS: 4 })
  })

  it('distinguishes clipped FWHM and interpolates the supplied energy on a partial trace', () => {
    const s = analyzeLight([sample(1, 10, 50), sample(3, 10, 70)], model, 0)
    expect(s.halfMaximum).toMatchObject({ clippedStart: true, clippedEnd: true })
    expect(s.fwhmS).toBeNull()
    expect(s.opticalJ).toBe(20)
    expect(s.energy05S).toBeCloseTo(1.1, 13)
    expect(s.energy95S).toBeCloseTo(2.9, 13)
    const single = analyzeLight([sample(1, 5, 0)], model, 0)
    expect(single.peak?.opticalW).toBe(5)
    expect(single.fwhmS).toBeNull()
    expect(single.energy05S).toBeNull()
  })

  it('leaves an absent optical signal dark', () => {
    for (const trace of [[], [sample(0, 0, 0), sample(1, 0, 0)]]) {
      expect(analyzeLight(trace, model, 5)).toEqual({
        peak: null,
        intervals: [],
        opticalJ: 0,
        thresholdMag: 5,
        halfMaximum: null,
        fwhmS: null,
        energy05S: null,
        energy95S: null,
      })
    }
  })

  it('rejects malformed traces and invalid thresholds', () => {
    const first = sample(1, 4, 2)
    for (const p of [
      sample(2, 2, 1),
      sample(2, -1, 3),
      sample(1, 1, 3),
      sample(NaN, 2, 3),
      sample(2, Infinity, 3),
      sample(3, 1, Infinity),
      { ...sample(2, 1, 3), altitudeM: NaN },
    ])
      expect(() => analyzeLight([first, p], model, 0)).toThrow(RangeError)
    expect(() => analyzeLight([first], model, Infinity)).toThrow(RangeError)
  })
})

describe('Discontinuous event light', () => {
  it('preserves a left-hand maximum and the altitude of its bright side', () => {
    const trace = [
      sample(0, 0, 0),
      { ...sample(1, 1, 5), beforeJumpW: 10, beforeJumpAltitudeM: 96000 },
      sample(2, 0, 5.5),
    ]
    const summary = analyzeLight(trace, model, 0)
    expect(summary.peak).toMatchObject({
      elapsedS: 1,
      altitudeM: 96000,
      opticalW: 10,
      leftLimit: true,
    })
    expect(summary.intervals).toEqual([
      {
        startS: 0.5,
        endS: 1,
        startAltitudeM: 98000,
        endAltitudeM: 96000,
        clippedStart: false,
        clippedEnd: false,
      },
    ])
    expect(summary.fwhmS).toBe(0.5)
    expect(summary.energy05S).toBeCloseTo(Math.sqrt((5.5 * 0.05) / 5), 12)
    expect(summary.energy95S).toBeGreaterThan(1)
  })
  it('keeps equal peaks in time order and measures only the brightest lobe', () => {
    const points = [
      sample(0, 0, 0),
      { ...sample(1, 10, 0), beforeJumpW: 0 },
      { ...sample(1.1, 0, 1), beforeJumpW: 10 },
      sample(1.8, 0, 1),
      { ...sample(2, 10, 1), beforeJumpW: 0 },
      sample(3, 0, 6),
    ]
    const s = analyzeLight(points, model, 0, false)
    expect(s.peak!.elapsedS).toBe(1)
    expect(s.fwhmS).toBeCloseTo(0.1, 12)
    expect(s.intervals).toHaveLength(2)
    expect(s.energy95S).toBeGreaterThan(2)
    expect(s.opticalJ).toBe(6)
  })
  it('rejects nonfinite or negative jump power on either side', () => {
    for (const beforeJumpW of [-1, NaN, Infinity])
      expect(() =>
        analyzeLight([sample(0, 0, 0), { ...sample(1, 1, 1), beforeJumpW }], model, 0),
      ).toThrow()
  })
})
