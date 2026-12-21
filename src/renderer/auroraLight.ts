import {
  Color,
  DataTexture,
  DataUtils,
  HalfFloatType,
  LinearFilter,
  RedFormat,
  RepeatWrapping,
  RGFormat,
  Vector3,
} from 'three'
import { terrainBlocks, type Terrain } from '../landscapes/obstruction'
import {
  auroraColumns as width,
  auroraRows as height,
  type AuroraField,
  type AuroraPair,
} from '../simulation/aurora/field'
import { luminance, stellarLimit } from '../simulation/visibility/environment'

export interface AuroraLight {
  readonly texture: DataTexture
  readonly response: DataTexture
  readonly mix: number
  /** Display color weighted by modelled illumination. No meteor gain. */
  readonly ambient: Color
  /** East, north and up. Horizontal components retain the angular spread. */
  readonly incident: Vector3
}

const east = Float32Array.from({ length: width }, (_, i) => Math.sin((i * 2 * Math.PI) / width))
const north = Float32Array.from({ length: width }, (_, i) => Math.cos((i * 2 * Math.PI) / width))

// The near foreground only receives light through the local horizon. Cache
// this fixed visibility independently of the observer's camera and GPU tier.
const masks = new WeakMap<Terrain, Uint8Array>()
function occlusion(mask: Terrain | null) {
  if (!mask) return
  const cached = masks.get(mask)
  if (cached) return cached
  const bits = new Uint8Array(width * height)
  for (let y = 1; y < height; y++) {
    const altitudeDeg = (y * 90) / (height - 1)
    if (altitudeDeg > (mask.stats?.highestDeg ?? 90)) break
    for (let x = 0; x < width; x++) {
      bits[y * width + x] = Number(
        terrainBlocks(mask, { azimuthDeg: (360 * x) / width, altitudeDeg }),
      )
    }
  }
  masks.set(mask, bits)
  return bits
}

// First moment of the extended source. Broad opposite bands cancel their
// horizontal bias without canceling the ambient illumination.
function direction(field: AuroraField, blocked: Uint8Array | undefined) {
  let total = 0,
    open = 0,
    x = 0,
    y = 0
  for (let row = 1; row < height - 1; row++) {
    const angle = (row * 0.5 * Math.PI) / (height - 1)
    const radius = Math.cos(angle)
    const area = Math.sin(angle) * radius
    for (let col = 0; col < width; col++) {
      const i = row * width + col
      const energy = field.luminance[i]! * area
      total += energy
      if (blocked?.[i]) continue
      open += energy
      x += energy * radius * east[col]!
      y += energy * radius * north[col]!
    }
  }
  const lux = field.ambient[0] + field.ambient[1] + field.ambient[2]
  return new Vector3(x, y, open).multiplyScalar(total ? lux / total : 0)
}

/** Upload the two adjacent UTC grids only when they change. The clear sky,
 * terrain and the two uncalibrated fine-detail shaders have separate caches. */
export function createAuroraLight() {
  const data = new Uint16Array(width * height * 2)
  const texture = new DataTexture(data, width, height, RGFormat, HalfFloatType)
  texture.wrapS = RepeatWrapping
  texture.minFilter = texture.magFilter = LinearFilter
  // Use the same response as the clear star table at a fixed sensitivity.
  // A small lookup keeps the stellar threshold curve in one implementation.
  const curve = Uint16Array.from({ length: 512 }, (_, i) =>
    DataUtils.toHalfFloat(stellarLimit(luminance((i * 24) / 511))),
  )
  const response = new DataTexture(curve, curve.length, 1, RedFormat, HalfFloatType)
  response.minFilter = response.magFilter = LinearFilter
  response.needsUpdate = true
  const incident = new Vector3()
  const ambient = new Color()
  const light = { texture, response, mix: 0, incident, ambient }
  const a = new Vector3(),
    b = new Vector3()
  let previous: AuroraPair | undefined
  let terrain: Terrain | null | undefined

  function prepare(
    pair: AuroraPair,
    mask: Terrain | null,
    primary: Color,
    upper: Color,
    lower: Color,
    saturation: number,
  ): AuroraLight {
    const { before, after, mix } = pair
    const changed = previous?.before !== before || previous.after !== after
    if (changed) {
      for (let i = 0; i < width * height; i++) {
        data[2 * i] = DataUtils.toHalfFloat(1024 * before.luminance[i]!)
        data[2 * i + 1] = DataUtils.toHalfFloat(1024 * after.luminance[i]!)
      }
      texture.needsUpdate = true
    }
    if (changed || mask !== terrain) {
      const blocked = occlusion(mask)
      a.copy(direction(before, blocked))
      b.copy(direction(after, blocked))
      terrain = mask
    }
    previous = pair
    light.mix = mix
    incident.lerpVectors(a, b, mix)
    const open = incident.z
    if (open > 0) incident.multiplyScalar(1 / open)
    const channel = (i: number) => before.ambient[i]! * (1 - mix) + after.ambient[i]! * mix
    const g = channel(0),
      r = channel(1),
      v = channel(2)
    ambient.setRGB(
      g * primary.r + r * upper.r + v * lower.r,
      g * primary.g + r * upper.g + v * lower.g,
      g * primary.b + r * upper.b + v * lower.b,
    )
    const grey = 0.2126 * ambient.r + 0.7152 * ambient.g + 0.0722 * ambient.b
    const tint = (c: number) => Math.max(0, grey + (c - grey) * saturation)
    ambient.setRGB(tint(ambient.r), tint(ambient.g), tint(ambient.b))
    const peak = Math.max(ambient.r, ambient.g, ambient.b)
    if (peak) ambient.multiplyScalar(open / peak)
    return light
  }
  return {
    prepare,
    bytes: data.byteLength + curve.byteLength,
    dispose() {
      texture.dispose()
      response.dispose()
    },
  }
}
