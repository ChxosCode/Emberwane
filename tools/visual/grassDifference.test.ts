import { PerspectiveCamera, Vector3 } from 'three'
import { expect, it } from 'vitest'
import { grassDifference } from './grassDifference'
import { grassScenes } from './grassStudy'

it.each(grassScenes)(
  'checks all $id rays against the camera, including the lower corners',
  ({ view }) => {
    const w = 240,
      h = 150
    const camera = new PerspectiveCamera(view.fov, w / h)
    camera.rotation.set((view.altitude * Math.PI) / 180, (-view.azimuth * Math.PI) / 180, 0, 'YXZ')
    camera.updateMatrixWorld()
    const a = new Uint8ClampedArray(w * h * 4)
    const b = a.slice()
    let eligible = 0
    const d = new Vector3()
    for (let y = 0; y < h; y++)
      for (let x = 0; x < w; x++) {
        d.set((2 * x + 1) / w - 1, 1 - (2 * y + 1) / h, 0.5)
          .unproject(camera)
          .normalize()
        if ((Math.asin(d.y) * 180) / Math.PI < -8) {
          b[4 * (y * w + x)] = 10
          eligible++
        }
      }
    expect(grassDifference(w, h, view, a, b)).toMatchObject({
      eligible,
      changed: eligible,
      protectedChanges: 0,
    })
    b[0] = 1
    expect(grassDifference(w, h, view, a, b).protectedChanges).toBe(1)
  },
)

it('counts darkening without cancelling brightening and rejects mismatched frames', () => {
  const a = new Uint8ClampedArray(16),
    b = a.slice()
  a.fill(10, 8, 11)
  b.fill(10, 12, 15)
  const view = { azimuth: 180, altitude: 0, fov: 72 }
  expect(grassDifference(2, 2, view, a, b)).toMatchObject({
    eligible: 2,
    changed: 2,
    protectedChanges: 0,
    meanDelta: 10,
    peakDelta: 10,
  })
  expect(() => grassDifference(2, 3, view, a, b)).toThrow('RGBA')
})
