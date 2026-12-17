import { describe, expect, it } from 'vitest'
import { sampleMeteors } from './index'

describe('sampleMeteors', () => {
  it('recreates the whole sky when rewinding, including a meteor behind the observer', () => {
    const opening = sampleMeteors(0)
    expect(opening.some(({ head, tail }) => head.z > 0 && tail.z > 0)).toBe(true)
    expect(sampleMeteors(20)).not.toEqual(opening)
    expect(sampleMeteors(0)).toEqual(opening)
  })

  it('is independent of the seed and frame history of previous calls', () => {
    const direct = sampleMeteors(4, 42)
    expect(sampleMeteors(4, 43)).not.toEqual(direct)
    for (const fps of [24, 60]) {
      for (let frame = 0; frame < 4 * fps; frame++) sampleMeteors(frame / fps, 42)
      expect(sampleMeteors(4, 42)).toEqual(direct)
    }
  })

  it('moves the opening meteor west and down at constant velocity, then retires it', () => {
    const openingAt = (t: number) => sampleMeteors(t).find(({ id }) => id === 0)
    const start = openingAt(0)!
    const middle = openingAt(0.25)!
    const end = openingAt(0.5)!
    expect(start.intensity).toBe(1)
    expect(start.head.z).toBeLessThan(0)
    expect(end.head.x).toBeLessThan(start.head.x)
    expect(end.head.y).toBeLessThan(start.head.y)
    expect(end.intensity).toBeLessThan(start.intensity)
    for (const axis of ['x', 'y', 'z'] as const) {
      expect(middle.head[axis]).toBeCloseTo((start.head[axis] + end.head[axis]) / 2)
    }
    expect(openingAt(1)).toBeUndefined()
  })

  it('keeps the trails parallel in world space and above the horizon', () => {
    for (let t = 0; t < 10; t += 0.25) {
      for (const { head, tail, intensity, progress } of sampleMeteors(t)) {
        expect(tail.z).toBe(head.z)
        expect(tail.x).toBeGreaterThan(head.x)
        expect(tail.y - head.y).toBeCloseTo((tail.x - head.x) * Math.tan(Math.PI / 6))
        expect(head.y).toBeGreaterThan(0)
        expect(intensity).toBeGreaterThan(0)
        expect(intensity).toBeLessThanOrEqual(1)
        expect(progress).toBeGreaterThan(0)
        expect(progress).toBeLessThan(1)
      }
    }
  })
})
