import { describe, expect, it } from 'vitest'
import { measureImage } from './metrics'

const gray = (...values: number[]) => Uint8ClampedArray.from(values.flatMap((v) => [v, v, v, 255]))

describe('visual baseline screen measurements', () => {
  it('rejects invalid geometry or mismatched image lengths', () => {
    expect(() => measureImage(0, 1, gray())).toThrow(RangeError)
    expect(() => measureImage(2, 0.5, gray(0))).toThrow(RangeError)
    expect(() => measureImage(1, 2, gray(0))).toThrow(RangeError)
    expect(() => measureImage(1, 1, gray(0), gray(0, 0))).toThrow(RangeError)
  })

  it('counts any saturated RGB channel separately from pure white without a control', () => {
    const pixels = Uint8Array.of(255, 0, 0, 255, 255, 255, 255, 255, 0, 0, 0, 255)
    expect(measureImage(3, 1, pixels)).toEqual({
      meanLuma: 103.071,
      clippedPixels: 2,
      whitePixels: 1,
      difference: null,
    })
  })

  it('counts exact thresholds on the signed difference and ignores unchanged bright stars', () => {
    const image = gray(255, 0, 19, 20, 59, 60, 255, 255)
    image[29] = 200
    const control = gray(255, 255, 10, 10, 10, 10, 10, 10)
    expect(measureImage(4, 2, image, control).difference).toMatchObject({
      maxDelta: 245,
      pixels10: 5,
      pixels50: 3,
      clippedPixels: 2,
      whitePixels: 1,
      bounds: { x: 0, y: 0, width: 4, height: 2 },
    })
  })

  it('uses unrounded luma for detection and reports a missing footprint explicitly', () => {
    const red = Uint8Array.of(47, 0, 0, 255)
    const control = gray(0)
    expect(measureImage(1, 1, red, control).difference).toMatchObject({
      maxDelta: 9.9922,
      pixels10: 0,
      bounds: null,
      centroid: null,
      majorSigmaPx: 0,
      minorSigmaPx: 0,
    })
    expect(measureImage(1, 1, control, red).difference?.maxDelta).toBe(0)
  })

  it('measures a diagonal streak using pixel centers and inclusive bounds', () => {
    const image = gray(0, 100, 0, 0, 0, 0, 10, 0, 0, 0, 0, 25)
    const result = measureImage(4, 3, image, new Uint8Array(image.length)).difference
    expect(result?.centroid).toEqual({ x: 2, y: 1 })
    expect(result?.bounds).toEqual({ x: 1, y: 0, width: 3, height: 3 })
    expect(result?.majorSigmaPx).toBeCloseTo(Math.sqrt(4 / 3), 10)
    expect(result?.minorSigmaPx).toBeCloseTo(0, 7)
  })
})
