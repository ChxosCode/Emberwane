import type { SurfaceLight, SurfaceSettings } from '../simulation/surfaces/types'

/** Presentation choices never enter the receiver's physical estimates. */
export interface LandscapeLight {
  readonly light: SurfaceLight
  readonly mode: SurfaceSettings['mode']
  readonly gain: number
}

// All source directions lie along one trajectory. Group the finite shutter
// samples on its widest ENU axis. Keep blocked and open directions separate
// so an observer-local obstruction need not darken a distant mountain.
const bins = 4
const stride = 4
const count = bins * 2
const axes = ['x', 'y', 'z'] as const

function pack(beams: SurfaceLight['beams'], directions: Float32Array, colors: Float32Array) {
  directions.fill(0)
  colors.fill(0)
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
  for (const { direction, normalLux, color, blocked } of beams) {
    if (!(normalLux > 0)) continue
    const cell = span
      ? Math.min(bins - 1, Math.floor(((direction[axis] - start) * bins) / span))
      : 0
    const i = stride * (cell + (blocked ? bins : 0))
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
    landscapeScale: { value: 0 },
    beamCount: { value: 0 },
    beamDirections: { value: directions },
    beamLights: { value: colors },
    landscapeSky: { value: diffuse },
  }
  let previous: LandscapeLight | null = null
  let previousAmbient = 0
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
    if (mode !== 'scattered') uniforms.beamCount.value = pack(light.beams, directions, colors)
    if (mode === 'direct') diffuse.fill(0)
    else diffuse.set(light.scattered)
    if (!uniforms.beamCount.value && !diffuse[3]) return
    // The baked night image sets a floor on the display exposure.
    // Brighter skies reduce our display response to the flash.
    uniforms.landscapeScale.value = gain / Math.max(ambientLux, light.baselineLux)
  }
  return { uniforms, update }
}
