import {
  HalfFloatType,
  RGFormat,
  RGBAFormat,
  UnsignedByteType,
  WebGLRenderTarget,
  type Texture,
  type WebGLRenderer,
} from 'three'
import { bindTarget } from '../graphics'

export const lightIds = { existing: 0, analytical: 1, spatial: 2, hybrid: 3 }
export const airIds = { existing: 0, distance: 1, transport: 2 }
export const diagnosticIds = {
  final: 0,
  direct: 1,
  indirect: 2,
  shadow: 3,
  air: 4,
  distance: 5,
  transmission: 6,
}
export interface Treatment {
  light: keyof typeof lightIds
  air: keyof typeof airIds
}
export interface LightingStudy {
  pair: readonly [Treatment, Treatment]
  diagnostic: keyof typeof diagnosticIds
  tuning: { direction: number; fill: number; softness: number; penetration: number }
  forceRebuild?: boolean
}
const side = 96

// One shared observer-centered shadow field. The two renderable formats
// each take four bytes per texel. A missing field never changes density.
export function shadowGrid(renderer: WebGLRenderer) {
  let field: WebGLRenderTarget | undefined
  let key = '',
    rebuilds = 0,
    failed = false
  const uniforms = {
    shadowGrid: { value: null as Texture | null },
    sliceSize: { value: side },
    gridRadius: { value: 14 },
  }
  function release() {
    failed = false
    field?.dispose()
    field = undefined
    uniforms.shadowGrid.value = null
    key = ''
  }
  function allocate() {
    const floating = renderer.extensions.has('EXT_color_buffer_float')
    for (const half of floating ? [true, false] : [false]) {
      const t = new WebGLRenderTarget(side * 4, side * 3, {
        depthBuffer: false,
        format: half ? RGFormat : RGBAFormat,
        type: half ? HalfFloatType : UnsignedByteType,
      })
      try {
        bindTarget(renderer, t)
        field = t
        return
      } catch (error) {
        renderer.setRenderTarget(null)
        t.dispose()
        if (renderer.getContext().isContextLost()) throw error
      }
    }
    failed = true
  }
  function prepare(next: string, force: boolean, draw: () => void) {
    if (failed) return
    if (field && !renderer.properties.has(field)) release()
    if (!field) allocate()
    if (!field || (!force && key === next)) return
    bindTarget(renderer, field)
    draw()
    uniforms.shadowGrid.value = field.texture
    key = next
    rebuilds++
  }
  return {
    uniforms,
    release,
    prepare,
    get stats() {
      return {
        atlas: field
          ? field.texture.type === HalfFloatType
            ? 'RG16F'
            : 'RGBA8'
          : failed
            ? 'Unavailable'
            : 'Off',
        atlasBytes: field ? field.width * field.height * 4 : 0,
        rebuilds,
      }
    },
  }
}
