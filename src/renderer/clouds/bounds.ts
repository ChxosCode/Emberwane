import { DataTexture, NearestMipmapNearestFilter, RedFormat, type Texture } from 'three'
import { mapSize } from '../../simulation/clouds/noise'
import { fieldBytes } from '../../simulation/clouds/texture'

// The field uses a periodic bilinear warp from R and G, followed by an
// independent bilinear lookup of R. Adjacent differences bound the slope of
// either warp component along either coordinate, including across the seam.
export function broadBounds(map: Uint8Array) {
  const mask = mapSize - 1
  let slope = 0
  for (let y = 0; y < mapSize; y++) {
    for (let x = 0; x < mapSize; x++) {
      const here = 4 * (x + y * mapSize)
      const right = 4 * (((x + 1) & mask) + y * mapSize)
      const below = 4 * (x + ((y + 1) & mask) * mapSize)
      for (let i = 0; i < 2; i++)
        slope = Math.max(
          slope,
          Math.abs(map[here + i]! - map[right + i]!),
          Math.abs(map[here + i]! - map[below + i]!),
        )
    }
  }
  // Every mip texel is a maximum, never an average. The first level
  // summarizes 2 × 2 input texels. R8 / 255 rounds the original / 256 up.
  const levels = []
  let bytes = 0
  for (let side = mapSize / 2; side >= 1; side /= 2) {
    const source = levels.at(-1)?.data ?? map
    const stride = levels.length ? 1 : 4
    const row = 2 * side * stride
    const data = new Uint8Array(side * side)
    for (let y = 0; y < side; y++) {
      for (let x = 0; x < side; x++) {
        const i = 2 * (x * stride + y * row)
        data[y * side + x] = Math.max(
          source[i]!,
          source[i + stride]!,
          source[i + row]!,
          source[i + row + stride]!,
        )
      }
    }
    levels.push({ data, width: side, height: side })
    bytes += data.byteLength
  }
  return { levels, bytes, slope: slope / 256 }
}

export function bindBounds() {
  const uniforms = {
    broadMax: { value: null as Texture | null },
    warpSlope: { value: -1 },
  }
  let bytes = 0
  function load() {
    if (uniforms.broadMax.value) return
    const bounds = broadBounds(fieldBytes().map)
    const first = bounds.levels[0]!
    const texture = new DataTexture(first.data, first.width, first.height, RedFormat)
    texture.mipmaps = bounds.levels
    texture.minFilter = NearestMipmapNearestFilter
    texture.generateMipmaps = false
    texture.needsUpdate = true
    uniforms.broadMax.value = texture
    uniforms.warpSlope.value = bounds.slope
    bytes = bounds.bytes
  }
  function release() {
    uniforms.broadMax.value?.dispose()
    uniforms.broadMax.value = null
    uniforms.warpSlope.value = -1
    bytes = 0
  }
  return {
    uniforms,
    load,
    release,
    get bytes() {
      return bytes
    },
  }
}
