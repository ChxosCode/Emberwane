import type { WebGLRenderer, WebGLRenderTarget } from 'three'
import { GraphicsError, LandscapeAllocationError } from './skyAssets'

export function textureLimit(gl: WebGLRenderingContext) {
  if (gl.isContextLost()) throw new GraphicsError('lost')
  const limit: number = gl.getParameter(gl.MAX_TEXTURE_SIZE)
  if (!(limit >= 4096)) throw new GraphicsError('texture-limit')
  return limit
}

export function drawingLimits(gl: WebGLRenderingContext) {
  const texture = textureLimit(gl)
  const size: Int32Array = gl.getParameter(gl.MAX_VIEWPORT_DIMS)
  const buffer: number = gl.getParameter(gl.MAX_RENDERBUFFER_SIZE)
  if (!size || !buffer || !size[0] || !size[1]) throw new GraphicsError('renderer')
  return { width: Math.min(size[0], texture, buffer), height: Math.min(size[1], texture, buffer) }
}

export function drawingRatio(
  width: number,
  height: number,
  dpr: number,
  limit: ReturnType<typeof drawingLimits>,
) {
  return Math.min(
    dpr,
    2,
    Math.sqrt(5_000_000 / (width * height)),
    limit.width / width,
    limit.height / height,
  )
}

// Storage, transfer and mipmap creation may report several distinct errors.
// Consume all of them before attempting another upload, including an optional layer.
export function validateUpload(gl: WebGLRenderingContext, panorama = false) {
  let failed = false
  let allocationFailed = false
  for (;;) {
    const error = gl.getError()
    if (gl.isContextLost() || error === gl.CONTEXT_LOST_WEBGL) throw new GraphicsError('lost')
    if (error === gl.NO_ERROR) break
    failed = true
    if (error === gl.OUT_OF_MEMORY) allocationFailed = true
  }
  if (panorama && allocationFailed) throw new LandscapeAllocationError()
  if (failed) throw new GraphicsError(allocationFailed ? 'allocation' : 'renderer')
}

// Three drops a target's properties on resize/dispose and recreates the
// whole store on context restoration. Check only the newly bound framebuffer.
export function bindTarget(renderer: WebGLRenderer, target: WebGLRenderTarget) {
  const allocated = renderer.properties.has(target)
  renderer.setRenderTarget(target)
  if (allocated) return
  const gl = renderer.getContext()
  const status = gl.checkFramebufferStatus(gl.FRAMEBUFFER)
  if (gl.isContextLost()) throw new GraphicsError('lost')
  if (status !== gl.FRAMEBUFFER_COMPLETE || !gl.getParameter(gl.FRAMEBUFFER_BINDING))
    throw new GraphicsError('allocation')
}
