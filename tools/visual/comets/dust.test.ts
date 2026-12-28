import { expect, test } from 'vitest'
import { dustMap } from './dust'
import type { PlateId } from './reference'

// Decode through the angular convention at texel-center precision, so a
// mirrored upload, a wrong falloff or a misplaced maximum is easy to spot.
function profile(map: ReturnType<typeof dustMap>, radius: number) {
  const ring = Array.from({ length: 360 }, (_, deg) => {
    const angle = (deg * Math.PI) / 180
    const distance = 0.65 * Math.sqrt(radius)
    const u = Math.floor((0.24 + distance * Math.sin(angle)) * map.width)
    const v = Math.floor((0.24 + distance * Math.cos(angle)) * map.height)
    if (u < 0 || v < 0 || u >= map.width || v >= map.height) return 0
    return (map.data[u + v * map.width]! / 255) ** 2
  })
  const peak = Math.max(...ring)
  return {
    peak,
    direction: ring.indexOf(peak),
    halfWidth: ring.filter((v) => v > peak * 0.5).length,
  }
}

test('identical distributions across a continuous study and independent calls', () => {
  const evening = dustMap('N3')
  const before = dustMap('M3')
  expect(Buffer.from(evening.data).equals(dustMap('N4').data)).toBe(true)
  expect(Buffer.from(before.data).equals(dustMap('M4').data)).toBe(true)
  evening.data.fill(0)
  expect(Buffer.from(before.data).equals(dustMap('M3').data)).toBe(true)
  expect(dustMap('N3').data.some((x) => x > 0)).toBe(true)
})

test('clockwise dust projection distinguishes a slight plume, split tails and a fan', () => {
  const n = dustMap('N4')
  const h = dustMap('H1')
  const m = dustMap('M2')
  const outerN = profile(n, 0.75)
  const outerH = profile(h, 0.75)
  const outerM = profile(m, 0.75)
  expect(outerN.direction).toBeGreaterThan(3)
  expect(outerN.direction).toBeLessThan(20)
  expect(outerH.direction).toBeGreaterThan(20)
  expect(outerH.direction).toBeLessThan(34)
  expect(outerM.direction).toBeGreaterThan(55)
  expect(outerM.direction).toBeLessThan(90)
  expect(outerM.direction - profile(m, 0.1).direction).toBeGreaterThan(24)
  expect(outerM.halfWidth).toBeGreaterThan(outerH.halfWidth * 1.5)
})

test('R8 maps retain a dark gutter, soft outer edge and unsaturated inner dust', () => {
  for (const id of ['N1', 'N2', 'N4', 'H1', 'M1', 'M2', 'M3'] as PlateId[]) {
    const m = dustMap(id)
    expect(m.data.byteLength).toBe(m.width * m.height)
    expect(m.data.byteLength).toBeLessThanOrEqual(262144)
    expect(
      m.data.some(
        (value, i) =>
          value !== 0 &&
          (i < m.width * 2 ||
            i >= m.width * (m.height - 2) ||
            i % m.width < 2 ||
            i % m.width >= m.width - 2),
      ),
    ).toBe(false)
    const inner = profile(m, 0.05).peak,
      mid = profile(m, 0.5).peak,
      edge = profile(m, 1).peak
    expect(inner).toBeGreaterThan(0.55)
    expect(inner).toBeLessThan(0.98)
    expect(mid).toBeLessThan(inner)
    expect(mid).toBeGreaterThan(0.1)
    expect(edge).toBeLessThan(0.1)
    expect(profile(m, 1.4).peak).toBe(0)
  }
})
