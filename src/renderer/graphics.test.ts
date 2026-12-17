import { expect, it, vi } from 'vitest'
import { WebGLRenderTarget, type WebGLRenderer } from 'three'
import { bindTarget, drawingRatio, validateUpload } from './graphics'
import { LandscapeAllocationError } from './skyAssets'

it('caps pixel density, area and dimensions independently', () => {
  const limits = { width: 4096, height: 4096 }
  expect(drawingRatio(500, 800, 3, limits)).toBe(2)
  expect(drawingRatio(5000, 1000, 2, limits)).toBe(4096 / 5000)
  expect(drawingRatio(1000, 5000, 2, limits)).toBe(4096 / 5000)
  expect(drawingRatio(2000, 2000, 2, limits)).toBe(Math.sqrt(1.25))
})

it('checks only fresh framebuffer allocations, including resize and context restoration', () => {
  const status = vi.fn(() => 1)
  const gl = {
    checkFramebufferStatus: status,
    getParameter: vi.fn(() => ({}) as object | null),
    FRAMEBUFFER_COMPLETE: 1,
    isContextLost: () => false,
  }
  const target = new WebGLRenderTarget()
  let allocated = false
  const gpu = {
    properties: { has: () => allocated },
    setRenderTarget() {
      allocated = true
    },
    getContext: () => gl,
  } as unknown as WebGLRenderer
  target.addEventListener('dispose', () => {
    allocated = false
  })
  bindTarget(gpu, target)
  bindTarget(gpu, target)
  expect(status).toHaveBeenCalledOnce()
  target.setSize(16, 8)
  bindTarget(gpu, target)
  expect(status).toHaveBeenCalledTimes(2)
  allocated = false
  status.mockReturnValueOnce(0)
  expect(() => bindTarget(gpu, target)).toThrow('allocation')
  allocated = false
  gl.getParameter.mockReturnValueOnce(null)
  expect(() => bindTarget(gpu, target)).toThrow('allocation')
  target.dispose()
})

it('drains multiple upload errors and only downgrades panoramas for allocation failures', () => {
  const errors = [1282, 1285, 0, 1282, 0, 1285, 0, 37442]
  const gl = {
    isContextLost: () => false,
    getError: () => errors.shift() ?? 0,
    NO_ERROR: 0,
    OUT_OF_MEMORY: 1285,
    CONTEXT_LOST_WEBGL: 37442,
  } as WebGLRenderingContext
  expect(() => validateUpload(gl, true)).toThrow(LandscapeAllocationError)
  expect(() => validateUpload(gl, true)).toThrow('renderer')
  expect(() => validateUpload(gl)).toThrow('allocation')
  expect(() => validateUpload(gl, true)).toThrow('lost')
  expect(errors).toHaveLength(0)
})
