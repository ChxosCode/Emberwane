import { describe, expect, it } from 'vitest'
import { PerspectiveCamera, Points, WebGLRenderTarget, type Scene, type WebGLRenderer } from 'three'
import { observeAt } from '../astronomy/observation'
import { createIllumination } from './illumination'
import { createPerception, starResponse } from './perception'
import { createSky } from './sky'

const catalog = [
  { hip: 104756, raDeg: 318.339975, decDeg: 81.230972, magnitude: 6.12, bv: 0.092 },
  { hip: 760, raDeg: 2.332875, decDeg: 79.714545, magnitude: 6.01, bv: 0.203 },
]
const baselineMargins = Float32Array.of(0.064, 0.226)
const noLoss = { baselineMargins, margins: baselineMargins, deficitMag: 0, diagnostic: false }
const preview = {
  baselineMargins,
  margins: Float32Array.of(-0.136, 0.026),
  deficitMag: 0.2,
  diagnostic: false,
}

describe('Perception preview', () => {
  it('preserves bright references and softens the threshold without flashing or NaN', () => {
    expect(starResponse(0, 0)).toBe(1)
    expect(starResponse(0.3, 0.4)).toBe(1)
    expect(starResponse(-Infinity, -Infinity)).toBe(0)
    expect(starResponse(1, -Infinity)).toBe(0)
    expect(starResponse(-100, -101)).toBeCloseTo(Math.exp(-10), 10)
    expect(starResponse(3, 2)).toBeCloseTo(1, 6)
    const low = starResponse(0.2, -0.001)
    const high = starResponse(0.2, 0.001)
    expect(high - low).toBeGreaterThan(0)
    expect(high - low).toBeLessThan(0.01)
    expect(starResponse(0.2, 0)).toBeCloseTo((1 + Math.exp(-2)) / 2)
  })

  it('adds only twice the delayed deficit in Diagnostic and leaves physical margins untouched', () => {
    const observer = createPerception(2)
    const physical = preview.margins.slice()
    expect(observer.update(preview)).toBe(true)
    const original = observer.response.array.slice()
    const gain = observer.faintGain.value
    expect(original[0]).toBeLessThan(original[1]!)
    expect(original[0]).toBeCloseTo(starResponse(0.064, -0.136), 6)
    expect(observer.update({ ...preview, diagnostic: true })).toBe(true)
    expect(observer.response.array[0]).toBeCloseTo(starResponse(0.064, -0.536), 6)
    expect(observer.faintGain.value).toBeLessThan(gain)
    expect(observer.faintGain.value).toBeGreaterThanOrEqual(0.3)
    expect(preview.margins).toEqual(physical)
    observer.update(null)
    expect(observer.faintGain.value).toBe(1)
    observer.update(preview)
    expect(observer.response.array).toEqual(original)
    expect(observer.faintGain.value).toBe(gain)
    expect(observer.update(noLoss)).toBe(false)
    expect(observer.faintGain.value).toBe(1)
    expect(observer.update({ ...preview, deficitMag: 0 })).toBe(true)
    expect(observer.faintGain.value).toBe(1)
    expect(() => observer.update({ ...preview, margins: new Float32Array(0) })).toThrow(RangeError)
    expect(() => observer.update({ ...preview, deficitMag: NaN })).toThrow(RangeError)
  })

  it('keeps the sky cache between fractional samples, refreshing it on camera or mode changes', () => {
    const illumination = createIllumination()
    const sky = createSky(catalog, illumination.uniforms)
    const backdrop = new WebGLRenderTarget(800, 600)
    const camera = new PerspectiveCamera()
    const snapshot = observeAt(
      {
        site: { latitudeDeg: 41.8781, longitudeDeg: -87.6298, elevationM: 180 },
        epochUtcMs: Date.UTC(2026, 11, 14, 8, 1, 28),
      },
      0,
    )
    let target: WebGLRenderTarget | null = null
    const passes: { target: WebGLRenderTarget | null; count: number }[] = []
    const renderer = {
      properties: { has: () => true },
      setRenderTarget(t: WebGLRenderTarget | null) {
        target = t
      },
      render(scene: Scene) {
        // The catalog normally draws directly between the cached diffuse
        // sky and the meteors. Only a flash or Recovery needs it in a target.
        const points = scene.children.filter((p) => p instanceof Points && p.visible) as Points[]
        passes.push({
          target,
          count: points.reduce((n, p) => n + p.geometry.getAttribute('position').count, 0),
        })
      },
    } as unknown as WebGLRenderer
    sky.setOrientation(snapshot)
    sky.render(renderer, camera, backdrop)
    sky.render(renderer, camera, backdrop, noLoss)
    expect(passes).toHaveLength(1)
    expect(passes[0]).toEqual({ target: backdrop, count: 0 })
    expect(sky.points.visible).toBe(true)
    expect(sky.points.geometry.getAttribute('position').count).toBe(2)
    sky.render(renderer, camera, backdrop, preview)
    expect(passes[1]!.target).not.toBe(backdrop)
    expect(passes[1]!.count).toBe(0)
    expect(sky.points.visible).toBe(false)
    expect(passes[2]).toEqual({ target: backdrop, count: 2 })
    sky.render(renderer, camera, backdrop, { ...preview, diagnostic: true })
    expect(passes).toHaveLength(4)
    expect(passes[3]).toEqual({ target: backdrop, count: 2 })
    sky.setOrientation(snapshot)
    sky.render(renderer, camera, backdrop, preview)
    expect(passes).toHaveLength(6)
    expect(passes[4]!.count).toBe(0)
    sky.render(renderer, camera, backdrop, null)
    expect(passes[6]).toEqual({ target: backdrop, count: 0 })
    expect(passes[1]!.target!.width).toBe(1)
    illumination.uniforms.flashScale.value = 1
    sky.render(renderer, camera, backdrop)
    expect(sky.points.visible).toBe(false)
    expect(passes[7]).toEqual({ target: backdrop, count: 2 })
    illumination.uniforms.flashScale.value = 0
    sky.render(renderer, camera, backdrop)
    expect(sky.points.visible).toBe(true)
    expect(passes[8]).toEqual({ target: backdrop, count: 0 })
    // Cloud rendering owns both stellar draws even during Recovery.
    // Leave only diffuse light in its input texture.
    illumination.uniforms.flashScale.value = 1
    sky.render(renderer, camera, backdrop, preview, true)
    expect(sky.points.visible).toBe(true)
    expect(passes[10]).toEqual({ target: backdrop, count: 0 })
    sky.render(renderer, camera, backdrop, preview, false)
    expect(passes[11]).toEqual({ target: backdrop, count: 2 })
    sky.setOrientation(null)
    sky.render(renderer, camera, backdrop, preview)
    expect(passes[12]).toEqual({ target: backdrop, count: 82000 })
    expect(target).toBeNull()
    sky.dispose()
    backdrop.dispose()
    illumination.dispose()
  })
})
