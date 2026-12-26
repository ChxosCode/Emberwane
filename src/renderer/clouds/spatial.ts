import { DataTexture, NearestFilter, RedFormat, Vector2, Vector4, type Texture } from 'three'

export const spatialFilters = { linear: 0, adaptive: 1, edge: 2, refine: 3 } as const
export const spatialPatterns = { screen: 0, midpoint: 1, blue: 2, direction: 3 } as const
export const solarGlows = { source: 0, luminous: 1, radiant: 2 } as const
export const spatialViews = {
  final: 0,
  raw: 1,
  rendered: 2,
  error: 3,
  edges: 4,
  pattern: 5,
  refined: 6,
  saturation: 7,
  transmission: 8,
} as const
export type SpatialView = keyof typeof spatialViews
const cloudWidths = [640, 512, 448, 384, 320] as const
export interface SpatialChoice {
  pattern: keyof typeof spatialPatterns
  jitter: number
  filter: keyof typeof spatialFilters
  width: (typeof cloudWidths)[number]
  footprint: 'texel' | 'angular'
  strength: number
  sensitivity: number
  glow: keyof typeof solarGlows
}
export interface SpatialStudy {
  pair: readonly [SpatialChoice, SpatialChoice]
  view: SpatialView
}

const size = 64
// Deterministic void-and-cluster ranking on a torus. Use integer Gaussian
// weights so the reverse pass exactly undoes each insertion. No weather or
// astronomical random streams are consumed. Sixteen ranks per byte value.
export function blueTile() {
  const count = size * size
  const occupied = new Uint8Array(count),
    energy = new Int32Array(count)
  const kernel: [number, number, number][] = []
  for (let y = -5; y <= 5; y++)
    for (let x = -5; x <= 5; x++)
      kernel.push([x, y, Math.round(65536 * Math.exp(-(x * x + y * y) / 4.5))])
  function place(i: number, on: boolean) {
    const x = i % size,
      y = Math.floor(i / size)
    occupied[i] = Number(on)
    const sign = on ? 1 : -1
    for (const [dx, dy, w] of kernel) {
      const index = ((x + dx) & 63) + size * ((y + dy) & 63)
      energy[index] = energy[index]! + sign * w
    }
  }
  function extreme(cluster: boolean) {
    let best = -1,
      score = -Infinity
    for (let i = 0; i < count; i++) {
      if (occupied[i] !== Number(cluster)) continue
      const value = cluster ? energy[i]! : -energy[i]!
      if (value > score) {
        best = i
        score = value
      }
    }
    return best
  }
  let seed = 872141,
    n = 0
  while (n < count / 2) {
    seed = (Math.imul(1664525, seed) + 1013904223) >>> 0
    const i = seed >>> 20
    if (!occupied[i]) {
      place(i, true)
      n++
    }
  }
  for (let i = 0; i < count; i++) {
    const cluster = extreme(true)
    place(cluster, false)
    const hole = extreme(false)
    if (energy[hole]! >= energy[cluster]!) {
      place(cluster, true)
      break
    }
    place(hole, true)
  }
  const half = occupied.slice(),
    initial = energy.slice(),
    ranks = new Uint8Array(count)
  for (let rank = count / 2 - 1; rank >= 0; rank--) {
    const i = extreme(true)
    ranks[i] = rank >> 4
    place(i, false)
  }
  occupied.set(half)
  energy.set(initial)
  for (let rank = count / 2; rank < count; rank++) {
    const i = extreme(false)
    ranks[i] = rank >> 4
    place(i, true)
  }
  return ranks
}

export function spatialRadius(choice: SpatialChoice, longest: number, base: number) {
  return choice.footprint === 'texel' ? base : (base * longest) / 512
}

export function bindSpatial() {
  const uniforms = {
    blueRanks: { value: null as Texture | null },
    jitterScale: { value: 1 },
    placementId: { value: 0 },
    spatialView: { value: 0 },
    spatialLeft: { value: new Vector4() },
    spatialRight: { value: new Vector4() },
    solarProfiles: { value: new Vector2() },
  }
  let tile: Uint8Array | undefined
  function release() {
    uniforms.blueRanks.value?.dispose()
    uniforms.blueRanks.value = null
  }
  function prepare(study: SpatialStudy | undefined, split: boolean) {
    uniforms.spatialView.value = study ? spatialViews[study.view] : 0
    const choices = study?.pair
    if (choices?.some((c, i) => (i === 0 || split) && c.pattern === 'blue' && c.jitter > 0)) {
      if (!uniforms.blueRanks.value) {
        tile ??= blueTile()
        const t = new DataTexture(tile, size, size, RedFormat)
        t.magFilter = t.minFilter = NearestFilter
        t.needsUpdate = true
        uniforms.blueRanks.value = t
      }
    } else release()
    for (const side of [0, 1] as const) {
      const c = choices?.[side]
      const setting = side ? uniforms.spatialRight : uniforms.spatialLeft
      if (c) {
        if (
          !cloudWidths.includes(c.width) ||
          ![c.strength, c.sensitivity, c.jitter].every((v) => v >= 0 && v <= 100) ||
          !Object.hasOwn(spatialPatterns, c.pattern) ||
          !Object.hasOwn(spatialFilters, c.filter) ||
          !Object.hasOwn(solarGlows, c.glow) ||
          !['angular', 'texel'].includes(c.footprint)
        )
          throw RangeError('Invalid spatial choice')
        setting.value.set(spatialFilters[c.filter], c.strength * 0.01, c.sensitivity * 0.01, 0)
      } else setting.value.set(0, 0, 0, 0)
      uniforms.solarProfiles.value.setComponent(side, c ? solarGlows[c.glow] : 0)
    }
  }
  function select(choice?: SpatialChoice) {
    uniforms.placementId.value = choice ? spatialPatterns[choice.pattern] : 0
    uniforms.jitterScale.value = choice
      ? choice.pattern === 'midpoint'
        ? 0
        : choice.jitter * 0.01
      : 1
  }
  return {
    uniforms,
    prepare,
    select,
    release,
    get bytes() {
      return uniforms.blueRanks.value ? size * size : 0
    },
  }
}
