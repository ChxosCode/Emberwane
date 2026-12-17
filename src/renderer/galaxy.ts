import {
  DataTexture,
  LinearFilter,
  LinearMipmapLinearFilter,
  RedFormat,
  RepeatWrapping,
  RGFormat,
  type WebGLRenderer,
} from 'three'
import url from '../assets/milky-way.bin?url'

// See tools/milky-way.mjs. Numerical channels, south-first. Raw bytes avoid
// color management and keep both planes available after a context loss.
export const galaxySource = {
  url,
  integrity: 'sha256-89LRfi5niY3YPVlAGqOHQ8CpXG1MeBoMB+i0+poFMaA=',
  width: 4096,
  height: 2048,
} as const

export interface GalaxyData {
  readonly light: Uint8Array<ArrayBuffer>
  readonly color: Uint8Array<ArrayBuffer>
}

export async function loadGalaxy(
  parent: AbortSignal,
  timeoutMs = 8000,
): Promise<GalaxyData | null> {
  parent.throwIfAborted()
  // A stalled optional layer must not keep the opening on the loading screen.
  const request = new AbortController()
  const cancel = () => request.abort()
  const timeout = setTimeout(cancel, timeoutMs)
  parent.addEventListener('abort', cancel, { once: true })
  try {
    const { signal } = request
    const { url, integrity, width, height } = galaxySource
    const response = await fetch(url, { signal, integrity })
    if (!response.ok || !response.body) return null
    const plane = width * height
    const bytes = new Uint8Array(plane + plane / 8)
    let offset = 0
    await response.body.pipeThrough(new DecompressionStream('deflate'), { signal }).pipeTo(
      new WritableStream<Uint8Array>({
        write(chunk) {
          bytes.set(chunk, offset)
          offset += chunk.byteLength
        },
      }),
      { signal },
    )
    if (offset !== bytes.length) return null
    return { light: bytes.subarray(0, plane), color: bytes.subarray(plane) }
  } catch {
    parent.throwIfAborted()
    return null
  } finally {
    clearTimeout(timeout)
    parent.removeEventListener('abort', cancel)
  }
}

function plane(data: Uint8Array<ArrayBuffer>, divisor: 1 | 4) {
  const { width, height } = galaxySource
  const texture = new DataTexture(
    data,
    width / divisor,
    height / divisor,
    divisor === 1 ? RedFormat : RGFormat,
  )
  texture.wrapS = RepeatWrapping
  texture.generateMipmaps = true
  texture.minFilter = LinearMipmapLinearFilter
  texture.magFilter = LinearFilter
  texture.needsUpdate = true
  return texture
}

export function createGalaxy() {
  const surveyLight = { value: null as DataTexture | null }
  const surveyColor = { value: null as DataTexture | null }
  const surveyReady = { value: false }
  function dispose() {
    surveyReady.value = false
    surveyLight.value?.dispose()
    surveyColor.value?.dispose()
    surveyLight.value = surveyColor.value = null
  }
  function install(
    renderer: Pick<WebGLRenderer, 'initTexture' | 'getContext' | 'capabilities'>,
    data: GalaxyData | null,
  ) {
    dispose()
    if (!data || renderer.capabilities.maxTextureSize < galaxySource.width) return false
    const gl = renderer.getContext()
    const light = plane(data.light, 1),
      color = plane(data.color, 4)
    try {
      for (const texture of [light, color]) {
        renderer.initTexture(texture)
        if (gl.isContextLost() || gl.getError() !== gl.NO_ERROR)
          throw new Error('Galactic texture unavailable')
      }
    } catch {
      light.dispose()
      color.dispose()
      return false
    }
    surveyLight.value = light
    surveyColor.value = color
    surveyReady.value = true
    return true
  }
  return { uniforms: { surveyLight, surveyColor, surveyReady }, install, dispose }
}
