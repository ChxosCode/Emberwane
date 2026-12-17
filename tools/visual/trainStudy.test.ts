import { describe, expect, it } from 'vitest'
import { trainReading } from './trainStudy'

function frame(width = 160, height = 80) {
  const sky = new Uint8ClampedArray(width * height * 4).fill(20)
  const pixels = sky.slice()
  function set(x: number, y: number, r: number, g = r, b = r) {
    pixels.set([r, g, b, 255], 4 * (y * width + x))
  }
  return { set, read: () => trainReading(width, height, pixels, sky) }
}

describe('V10 train cross sections', () => {
  it('rejects missing pixels and distinguishes absent light from a zero position', () => {
    const data = new Uint8ClampedArray(80 * 4)
    expect(() => trainReading(1, 80, data, data.subarray(4))).toThrow(RangeError)
    expect(() => trainReading(0, 80, data, data)).toThrow(RangeError)
    const f = frame(1)
    expect(f.read()).toEqual({ upper: null, lower: null })
    f.set(0, 22, 30)
    expect(f.read().upper).toEqual({ centroidXPx: 0, widthPx: 0.5, peakDelta: 10 })
  })

  it('weights centers by brightening, excludes darkening and counts only occupied pixels', () => {
    const f = frame()
    f.set(70, 22, 30)
    f.set(74, 23, 50)
    f.set(75, 22, 29)
    f.set(71, 22, 0)
    f.set(80, 45, 20, 40, 20)
    f.set(82, 46, 120, 20, 20)
    expect(f.read().upper).toEqual({ centroidXPx: 73, widthPx: 1, peakDelta: 30 })
    expect(f.read().lower?.peakDelta).toBeCloseTo(21.26)
    expect(f.read().lower?.widthPx).toBe(1)
  })

  it('holds the angular strips across aspect ratios and pixel densities', () => {
    const f = frame(80, 160)
    // At this height the central corridor is [8,72), independent of aspect.
    for (const [x, y] of [
      [7, 44],
      [72, 47],
      [40, 43],
      [40, 48],
      [40, 89],
      [40, 94],
    ] as const)
      f.set(x, y, 255)
    expect(f.read()).toEqual({ upper: null, lower: null })
    f.set(8, 44, 30)
    f.set(71, 93, 30)
    expect(f.read().upper).toEqual({ centroidXPx: 8, widthPx: 0.25, peakDelta: 10 })
    expect(f.read().lower).toEqual({ centroidXPx: 71, widthPx: 0.25, peakDelta: 10 })
  })

  it('separates opposite drift from widening and fading at a fixed gain', () => {
    const samples = [0, 1, 2].map((t) => {
      const f = frame()
      for (let dx = -t; dx <= t; dx++) {
        f.set(80 + 3 * t + dx, 22, 120 - 20 * t)
        f.set(80 - 2 * t + dx, 45, 100 - 20 * t)
      }
      return f.read()
    })
    expect(samples.map((s) => s.upper?.centroidXPx)).toEqual([80, 83, 86])
    expect(samples.map((s) => s.lower?.centroidXPx)).toEqual([80, 78, 76])
    expect(samples.map((s) => s.upper?.widthPx)).toEqual([0.5, 1.5, 2.5])
    expect(samples.map((s) => s.lower?.peakDelta)).toEqual([80, 60, 40])
  })
})
