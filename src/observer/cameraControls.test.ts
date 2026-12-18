import { describe, expect, it } from 'vitest'
import { cameraNudge, cameraTurnStep } from './cameraControls'
import { maxFov, minFov, minInspectionFov, wideFov } from './view'

describe('camera adjustments', () => {
  const sky = Object.freeze({ azimuth: 359.12543, altitude: 89, fov: 72 })

  it('keeps the precise bearing across north and matches normal and coarse arrows', () => {
    expect(cameraNudge(sky, 'azimuth', 1, minFov, false)).toBeCloseTo(4.12543, 9)
    expect(cameraNudge(sky, 'azimuth', -1, minFov, true)).toBeCloseTo(344.12543, 9)
    expect(cameraNudge({ ...sky, azimuth: 0 }, 'azimuth', -1, minFov, false)).toBe(355)
    expect(cameraTurnStep(1, false)).toBeCloseTo(1 / 6)
    expect(cameraTurnStep(1, true)).toBeCloseTo(0.5)
  })

  it('stops at the horizon and zenith', () => {
    expect(cameraNudge(sky, 'altitude', 1, minFov, false)).toBe(90)
    expect(cameraNudge({ ...sky, altitude: 7 }, 'altitude', -1, minFov, true)).toBe(0)
  })

  it.each([minFov, minInspectionFov, wideFov] as const)('respects a %d degree minimum', (min) => {
    expect(cameraNudge({ ...sky, fov: min }, 'fov', -1, min, false)).toBe(min)
    expect(cameraNudge({ ...sky, fov: 107 }, 'fov', 1, min, false)).toBe(maxFov)
    expect(cameraNudge(sky, 'fov', -1, min, false)).toBe(69)
  })
})
