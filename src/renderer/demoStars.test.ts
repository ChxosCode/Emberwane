import { PerspectiveCamera, Points, WebGLRenderTarget, type Scene, type WebGLRenderer } from 'three'
import { expect, it, vi } from 'vitest'
import { observeAt } from '../astronomy/observation'
import { createIllumination } from './illumination'
import { createSky } from './sky'

it('allocates the original seeded star geometry once, only on the first demo draw', () => {
  const light = createIllumination()
  const sky = createSky([], light.uniforms)
  const target = new WebGLRenderTarget(800, 600)
  const camera = new PerspectiveCamera()
  const snapshot = observeAt(
    {
      site: { latitudeDeg: 41.8781, longitudeDeg: -87.6298, elevationM: 180 },
      epochUtcMs: Date.UTC(2026, 11, 14, 8),
    },
    0,
  )
  let demo: Points | undefined
  const renderer = {
    properties: { has: () => true },
    setRenderTarget() {},
    render(scene: Scene) {
      const layers = scene.children.filter(
        (node): node is Points =>
          node instanceof Points && node.geometry.getAttribute('position').count === 82000,
      )
      expect(layers.length).toBeLessThanOrEqual(1)
      demo = layers[0]
    },
  } as unknown as WebGLRenderer
  function render(mode: typeof snapshot | null) {
    sky.setOrientation(mode)
    sky.render(renderer, camera, target)
    return demo
  }
  expect(render(snapshot)).toBeUndefined()
  const first = render(null)!
  expect(first.visible).toBe(true)
  // First position and last photometry in the existing seeded demo.
  expect(Array.from(first.geometry.getAttribute('position').array.slice(0, 3))).toEqual([
    -0.5190606117248535, 0.8174660205841064, 0.24965065717697144,
  ])
  expect(Array.from(first.geometry.getAttribute('photometry').array.slice(-2))).toEqual([
    0.0860000029206276, 0.05332661047577858,
  ])
  const released = vi.fn()
  first.geometry.addEventListener('dispose', released)
  expect(render(snapshot)?.visible).toBe(false)
  expect(render(null)).toBe(first)
  expect(first.visible).toBe(true)
  expect(released).not.toHaveBeenCalled()
  sky.dispose()
  expect(released).toHaveBeenCalledOnce()
  target.dispose()
  light.dispose()
})
