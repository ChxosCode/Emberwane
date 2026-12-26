import { expect, it } from 'vitest'
import { columns, crops, probePixels, rows, scoreTransmission } from './spatialTransmission'

it('uses distinct display pixels in each crop with multiple interpolation phases and terrain clearance', () => {
  const view = { azimuth: 359, altitude: 48, fov: 50 }
  for (const crop of Object.values(crops)) {
    const sample = probePixels(
      view,
      crop,
      Array.from({ length: 128 }, () => 0),
      0,
    )
    expect(sample).toHaveLength(rows * columns)
    expect(new Set(sample.map((p) => p.pixel)).size).toEqual(sample.length)
    expect(new Set(sample.map((p) => (p.pixel % 1280) % 5)).size).toBe(5)
    expect(
      sample.every(({ pixel }) => {
        const x = pixel % 1280,
          y = Math.floor(pixel / 1280)
        return x >= crop.x && x < crop.x + crop.width && y >= crop.y && y < crop.y + crop.height
      }),
    ).toBe(true)
  }
  const profile = Array.from({ length: 32 }, () => 90)
  expect(probePixels(view, crops.CL24!, profile, 0)).toEqual([])
  profile.fill(0)
  profile[0] = 90
  expect(probePixels(view, crops.CL24!, profile, 179)).toEqual([])
})

it('separates quantized or nonconverged threshold crossings and counts errors in percentage points', () => {
  const report = scoreTransmission(
    [255, 0, 127, 255, 0, 0],
    [0, 1, 1, 0.49, 0.96, 0],
    [0, 1, 1, 0.55, 0.9, 0],
  )
  expect(report.falseClear).toBe(1)
  expect(report.falseBlocked).toBe(1)
  expect(report.uncertain).toBe(3)
  expect(report.p95PP).toBe(100)
  expect(report.maePP).toBeCloseTo((100 * (2 + 128 / 255 + 0.51 + 0.96)) / 6)
  expect(() => scoreTransmission([2], [], [])).toThrow()
  expect(() => scoreTransmission([256], [0], [0])).toThrow()
})
