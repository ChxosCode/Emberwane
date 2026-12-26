import { expect, it } from 'vitest'
import { aimDirection } from './cloudAim'
import { skyProjection } from './celestialGeometry'

it('aims in CSS pixels through north, the zenith, a telescope view and both phone orientations', () => {
  for (const [w, h] of [
    [390, 844],
    [568, 320],
    [1280, 800],
  ] as const) {
    for (const [azimuth, altitude, fov] of [
      [359.9, 3, 108],
      [1, 90, 72],
      [195, 40, 2],
    ] as const) {
      const view = { azimuth, altitude, fov }
      for (const [x, y] of [
        [0, 0],
        [0.5, 0.5],
        [0.6, 0.2],
        [1, 1],
      ] as const) {
        const direction = aimDirection(view, x * w, y * h, w, h)
        const hit = skyProjection(view, direction, w / h)!
        expect(hit.x).toBeCloseTo(2 * x - 1, 9)
        expect(hit.y).toBeCloseTo(1 - 2 * y, 9)
      }
    }
  }
})
