import { expect, it } from 'vitest'
import { landscapeSources } from '../renderer/skyAssets'
import { landscapes } from './registry'
import { packedChecksum } from '../observer/terrain'
import { maskFixture } from './maskFixture'
import { horizonProfile, obstructionFor } from './obstruction'
import { band, bearingU, elevationAt, maskV } from './projection'

it.each(Object.values(landscapes))(
  '$name has a registered scientific mask and a matching setup preview',
  (scene) => {
    const mask = maskFixture(scene.id)
    expect(landscapes[scene.id]).toBe(scene)
    expect(scene.credit).toBeTruthy()
    expect(scene.appearanceRevision).toBeGreaterThan(0)
    expect(scene.obstructionRevision).toBeGreaterThan(0)
    expect(scene.previewVisiblePercent).toBe(Number((mask.stats.openFraction * 100).toFixed(1)))
    expect(scene.previewHighestDeg).toBe(Number(mask.stats.highestDeg.toFixed(2)))
    expect(mask.alpha.byteLength).toBeLessThanOrEqual(1024 * 1024)
    expect(packedChecksum(mask.alpha)).toBe(scene.mask.packedChecksum)
    const { projection, centerAzimuthDeg } = scene
    const { mask: canonical, panorama, compact } = landscapeSources[scene.id]
    const [url, width, height] = canonical
    expect(url.endsWith(scene.mask.file)).toBe(true)
    expect([width, height]).toEqual([mask.width, mask.height])
    expect(mask.centerAzimuthDeg).toBe(centerAzimuthDeg)
    const { topDeg, bottomDeg } = projection
    expect(mask.stats.highestDeg).toBeLessThan(topDeg)
    expect(bearingU(projection, centerAzimuthDeg, centerAzimuthDeg)).toBe(0.5)
    // Ground cropping and resampling preserve the position of each ray.
    for (const [, displayWidth, displayHeight] of [panorama, compact]) {
      const scale = displayWidth / mask.width
      for (const alt of [0, 1.2, topDeg * 0.65, topDeg]) {
        const v = maskV(projection, 0.5, alt)
        expect(elevationAt(projection, 0.5, v)).toBeCloseTo(alt, 12)
        const row = ((topDeg - alt) / (topDeg - bottomDeg)) * displayHeight
        expect((1 - v) * mask.height * scale).toBeCloseTo(row, 10)
      }
    }
    // Check rays near the image seam and true north on the worker's copy.
    const workerMask = structuredClone(mask)
    expect(horizonProfile(workerMask, 360)).toEqual(horizonProfile(mask, 360))
    const worker = obstructionFor(workerMask)
    const main = obstructionFor(mask)
    for (const bearing of [0, centerAzimuthDeg + 180]) {
      for (const offset of [-0.01, 0, 0.01]) {
        for (const altitudeDeg of [0, 2.3, 12.44, 28, 32, 89]) {
          const ray = { azimuthDeg: bearing + offset, altitudeDeg }
          expect(worker(ray)).toBe(main(ray))
        }
      }
    }
  },
)

it('rejects bands outside the sphere or without a horizon', () => {
  for (const [lo, hi] of [
    [0, 20],
    [-45, 0],
    [-91, 90],
    [-56, 91],
    [NaN, 16],
    [-56, Infinity],
  ] as const) {
    expect(() => band(lo, hi)).toThrow(RangeError)
  }
})
