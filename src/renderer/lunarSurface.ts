import { validateUpload } from './graphics'
import { RepeatWrapping, Texture, type WebGLRenderer } from 'three'
import url from '../assets/lunar-surface.jpg?url'
import type { Illumination } from './illumination'

// NASA Scientific Visualization Studio, CGI Moon Kit, 2025 LROC color map.
// Local, north up, increasing east longitude to the right, 0° at the center.
export const lunarSource = {
  url,
  integrity: 'sha256-9xMKGCJoH6dRLX3P1A24wQubpPBnd5EDSGmCYO16IXA=',
  width: 2048,
  height: 1024,
} as const

export async function loadLunarSurface(signal: AbortSignal, retry = false) {
  const response = await fetch(lunarSource.url, {
    signal,
    integrity: lunarSource.integrity,
    cache: retry ? 'reload' : 'default',
  })
  if (!response.ok) throw new Error('Lunar surface unavailable')
  const blob = await response.blob()
  signal.throwIfAborted()
  const image = new Image()
  const address = URL.createObjectURL(blob)
  try {
    image.src = address
    await image.decode()
    signal.throwIfAborted()
    if (image.naturalWidth !== lunarSource.width || image.naturalHeight !== lunarSource.height)
      throw new Error('Unexpected lunar map dimensions')
    return image
  } finally {
    URL.revokeObjectURL(address)
  }
}

export function clearLunarSurface(light: Illumination) {
  light.lunarMapped.value = false
  light.lunarSurface.value?.dispose()
  light.lunarSurface.value = null
}

export function installLunarSurface(
  renderer: Pick<WebGLRenderer, 'initTexture' | 'getContext'>,
  light: Illumination,
  image: HTMLImageElement,
) {
  clearLunarSurface(light)
  const surface = new Texture(image)
  // Texture's HTML-image flip puts north at v=1. This is a display-referred
  // color map. The lunar shader uses its encoded levels as relative tones.
  surface.wrapS = RepeatWrapping
  surface.needsUpdate = true
  const gl = renderer.getContext()
  try {
    renderer.initTexture(surface)
    validateUpload(gl)
  } catch {
    surface.dispose()
    return false
  }
  light.lunarSurface.value = surface
  light.lunarMapped.value = true
  return true
}
