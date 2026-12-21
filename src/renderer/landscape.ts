import type { SurfaceBeam, SurfaceLight, SurfaceSettings } from '../simulation/surfaces/types'
import { Color, Vector3 } from 'three'
import type { AuroraLight } from './auroraLight'

/** Presentation choices never enter the receiver's physical estimates. */
export interface LandscapeLight {
  readonly light: SurfaceLight
  readonly mode: SurfaceSettings['mode']
  readonly gain: number
  /** Several events can send light from unrelated parts of the sky. */
  readonly multiple?: boolean
}

const bins = 4
const stride = 4
const count = bins * 2
const axes = ['x', 'y', 'z'] as const

// Preserve the single trajectory's four shutter intervals on its widest
// ENU axis, split by observer-local obstruction.
function trajectoryBins(beams: readonly SurfaceBeam[]) {
  let axis: (typeof axes)[number] = 'x'
  let start = 0,
    span = 0
  for (const key of axes) {
    let min = Infinity,
      max = -Infinity
    for (const beam of beams) {
      const component = beam.direction[key]
      min = Math.min(min, component)
      max = Math.max(max, component)
    }
    if (max - min > span) {
      start = min
      span = max - min
      axis = key
    }
  }
  return ({ direction, blocked }: SurfaceBeam) => {
    const cell = span
      ? Math.min(bins - 1, Math.floor(((direction[axis] - start) * bins) / span))
      : 0
    return cell + (blocked ? bins : 0)
  }
}

// Chord distance on the unit sphere orders beams by angular separation,
// including across north and at the zenith.
function separation2(a: SurfaceBeam, b: SurfaceBeam) {
  const x = a.direction.x - b.direction.x
  const y = a.direction.y - b.direction.y
  const z = a.direction.z - b.direction.z
  return x * x + y * y + z * z
}

function angularBins(beams: readonly SurfaceBeam[]) {
  const anchors: SurfaceBeam[] = []
  function nearest(beam: SurfaceBeam) {
    let index = -1
    let best = Infinity
    for (let i = 0; i < anchors.length; i++) {
      const anchor = anchors[i]!
      if (anchor.blocked !== beam.blocked) continue
      const distance = separation2(anchor, beam)
      if (distance < best) {
        best = distance
        index = i
      }
    }
    return index
  }
  // Give each visibility class a bin, then cover the most distant direction
  // first. Canonical event and shutter order breaks ties reproducibly.
  while (anchors.length < count) {
    let next: SurfaceBeam | undefined
    let widest = 0
    for (const beam of beams) {
      if (!(beam.normalLux > 0)) continue
      const index = nearest(beam)
      if (index === -1) {
        next = beam
        break
      }
      const distance = separation2(beam, anchors[index]!)
      if (distance > widest) {
        widest = distance
        next = beam
      }
    }
    if (!next) break
    anchors.push(next)
  }
  return nearest
}

function pack(
  beams: SurfaceLight['beams'],
  directions: Float32Array,
  colors: Float32Array,
  multiple = false,
) {
  directions.fill(0)
  colors.fill(0)
  const group = multiple ? angularBins(beams) : trajectoryBins(beams)
  for (const beam of beams) {
    const { direction, normalLux, color, blocked } = beam
    if (!(normalLux > 0)) continue
    const i = stride * group(beam)
    directions[i] = directions[i]! + normalLux * direction.x
    directions[i + 1] = directions[i + 1]! + normalLux * direction.y
    directions[i + 2] = directions[i + 2]! + normalLux * direction.z
    directions[i + 3] = blocked ? 1 : 0
    colors[i] = colors[i]! + normalLux * color[0]
    colors[i + 1] = colors[i + 1]! + normalLux * color[1]
    colors[i + 2] = colors[i + 2]! + normalLux * color[2]
    colors[i + 3] = colors[i + 3]! + normalLux
  }
  let used = 0
  for (let i = 0; i < colors.length; i += stride) {
    const weight = colors[i + 3]!
    if (!weight) continue
    const next = stride * used++
    // Preserve the mean direction vector's length. Its dot product
    // integrates the cosine exactly for a group facing the receiver.
    for (let j = 0; j < 3; j++) directions[next + j] = directions[i + j]! / weight
    directions[next + 3] = directions[i + 3]!
    for (let j = 0; j < 4; j++) colors[next + j] = colors[i + j]!
  }
  return used
}

export function createLandscape() {
  const directions = new Float32Array(stride * count)
  const colors = new Float32Array(stride * count)
  const diffuse = new Float32Array(18 * stride)
  const uniforms = {
    auroraAmbient: { value: new Color(0) },
    auroraIncident: { value: new Vector3() },
    landscapeScale: { value: 0 },
    beamCount: { value: 0 },
    beamDirections: { value: directions },
    beamLights: { value: colors },
    landscapeSky: { value: diffuse },
  }
  let previous: LandscapeLight | null = null
  let previousAmbient = 0
  // An extended source persists independently of optional flashes, their
  // gain, and the display settings for inspected meteor surfaces.
  function setAurora(input: AuroraLight | null, referenceLux: number) {
    if (input) {
      uniforms.auroraAmbient.value.copy(input.ambient).multiplyScalar(1 / referenceLux)
      uniforms.auroraIncident.value.copy(input.incident)
    } else {
      uniforms.auroraAmbient.value.setRGB(0, 0, 0)
      uniforms.auroraIncident.value.set(0, 0, 0)
    }
  }
  function update(input: LandscapeLight | null, ambientLux = 0.001) {
    if (input === previous && ambientLux === previousAmbient) return
    previous = input
    previousAmbient = ambientLux
    uniforms.landscapeScale.value = uniforms.beamCount.value = 0
    if (!input || input.mode === 'sky' || !(input.gain > 0)) {
      diffuse.fill(0)
      return
    }
    const { light, mode, gain } = input
    if (mode !== 'scattered')
      uniforms.beamCount.value = pack(light.beams, directions, colors, input.multiple)
    if (mode === 'direct') diffuse.fill(0)
    else diffuse.set(light.scattered)
    if (!uniforms.beamCount.value && !diffuse[3]) return
    // The baked night image sets a floor on the display exposure.
    // Brighter skies reduce our display response to the flash.
    uniforms.landscapeScale.value = gain / Math.max(ambientLux, light.baselineLux)
  }
  return { uniforms, update, setAurora }
}
