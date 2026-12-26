import {
  applyWeatherPreset,
  editLayer,
  type Weather,
} from '../../../src/simulation/clouds/weather.ts'
import { defaultStructure } from '../../../src/simulation/clouds/morphology.ts'
import type { Settings } from './weather.ts'

// One continuous set of controls. Presets are points in this space, not
// different noise algorithms. Keep 37 / 2.9 / 50 at Phase A's CL02 defaults.
export const artRanges = {
  coverage: ['Coverage', 0, 70, 1, ''],
  scale: ['Formation size', 1.4, 4.5, 0.1, ' km'],
  development: ['Development', 0, 100, 1, '%'],
  speed: ['Wind speed', 0, 30, 1, ' m/s'],
  heading: ['Wind direction', 0, 359, 1, '°'],
} as const
export type ArtInput = keyof typeof artRanges
export type ArtValues = Record<ArtInput, number>
type ArtSettings = Pick<Settings, 'field' | 'structure'>

export const artPresets = {
  clear: { name: 'Clear', coverage: 0, scale: 2.9, development: 50, speed: 12, heading: 74 },
  sparse: { name: 'Sparse', coverage: 16, scale: 2.4, development: 35, speed: 9, heading: 74 },
  scattered: {
    name: 'Scattered',
    coverage: 37,
    scale: 2.9,
    development: 50,
    speed: 12,
    heading: 74,
  },
  broken: { name: 'Broken', coverage: 48, scale: 3.5, development: 58, speed: 15, heading: 95 },
  heavy: {
    name: 'Heavy broken',
    coverage: artRanges.coverage[2],
    scale: 4.1,
    development: 62,
    speed: 18,
    heading: 108,
  },
} satisfies Record<string, ArtValues & { name: string }>
export type ArtPreset = keyof typeof artPresets

// Small, tall clouds overlap strongly along oblique lines of sight.
// Use the upper part of the artist's slider to approach a gentler density
// limit for those combinations. The lower range keeps the B reference
// unchanged. This estimates typical openings, never changes the sky
// based on viewing direction or checks for a particular meteor.
function coverSlope(size: number, d: number) {
  const cap = 73 + 0.55 * (size - 2.9) - d ** 1.65 * (12 + 5 * Math.max(0, 2.9 - size))
  const pivot = artPresets.scattered.coverage
  return (cap - pivot) / (artRanges.coverage[2] - pivot)
}

export function artValues(s: ArtSettings): ArtValues {
  const { coverage, scale, speed, heading } = s.field!.low
  const d = s.structure.low.development
  const pivot = artPresets.scattered.coverage
  const nominal = coverage <= pivot ? coverage : pivot + (coverage - pivot) / coverSlope(scale, d)
  return { coverage: Math.round(nominal), scale, speed, heading, development: Math.round(d * 100) }
}

function bounded(key: ArtInput, value: number) {
  const [, min, max] = artRanges[key]
  if (!Number.isFinite(value)) throw RangeError('Invalid weather input')
  return Math.max(min, Math.min(value, max))
}

export function setArtWeather(s: ArtSettings, patch: Partial<ArtValues>, utcMs: number) {
  const w = s.field!
  const { coverage, scale, speed, heading, development } = { ...artValues(s), ...patch }
  const wind = { speed: bounded('speed', speed), heading: bounded('heading', heading) }
  // Wind alone must retain every physical property of an analytical fixture.
  if (
    patch.coverage === undefined &&
    patch.scale === undefined &&
    patch.development === undefined
  ) {
    s.field = editLayer(w, 'low', wind, utcMs)
    return
  }
  const size = bounded('scale', scale)
  const d = bounded('development', development) / 100
  const delta = size - 2.9
  const pivot = artPresets.scattered.coverage
  const nominal = bounded('coverage', coverage)
  const amount = nominal <= pivot ? nominal : pivot + (nominal - pivot) * coverSlope(size, d)
  const low = {
    ...w.low,
    ...wind,
    family: 'Cumulus' as const,
    front: false,
    coverage: amount,
    scale: size,
    // Larger formations grow more slowly. Development adds height, some
    // optical thickness, and a little relief beneath a shared cloud base.
    base: 1.6 - 0.3 * (d - 0.5) - 0.09 * delta,
    thickness: (0.45 + 0.39 * d + 0.82 * d * d) * (1 + 0.11 * delta),
    depth: 5.2 + 0.4 * delta + 3.6 * (d - 0.5),
    evolution: 1 - 0.125 * delta + 0.32 * (d - 0.5),
  }
  const shape = {
    ...defaultStructure(),
    development: d,
    clustering: 0.5 + 0.13 * delta,
    billow: 0.5 + 0.08 * delta,
    variation: 0.34 + 0.32 * d,
    erosion: 0.5 + 0.055 * delta,
    lifecycle: 0.35 + 0.3 * d,
  }
  s.structure = { ...s.structure, low: shape }
  s.field = applyWeatherPreset(w, { low, high: w.high }, utcMs)
}

export function regenerateArtWeather(s: ArtSettings) {
  const field = s.field!
  s.field = { ...field, seed: (field.seed + 1 + Math.floor(Math.random() * 999999)) % 1000000 }
}

export function artPreset(s: ArtSettings): ArtPreset | '' {
  const v = artValues(s)
  return (
    (Object.keys(artPresets) as ArtPreset[]).find((key) => {
      const p = artPresets[key]
      return (Object.keys(v) as ArtInput[]).every((k) => v[k] === p[k])
    }) ?? ''
  )
}

// Retain the diagnostic geometry of close-ups. Their weather can be
// replaced with a curated preset, but overcast is never an ordinary choice.
const presets: Record<string, ArtPreset> = {
  CL01: 'broken',
  CL02: 'scattered',
  CL03: 'broken',
  CL04: 'broken',
  CL05: 'sparse',
  CL07: 'scattered',
  CL08: 'broken',
  CL09: 'broken',
  CL10: 'broken',
  CL12: 'clear',
  CL13: 'heavy',
  CL14: 'sparse',
  CL15: 'clear',
  CL19: 'sparse',
  CL21: 'clear',
  CL39: 'scattered',
  CL40: 'heavy',
  CL41: 'broken',
  CL42: 'broken',
  CL47: 'heavy',
  CL48: 'heavy',
  CL49: 'scattered',
}

function singleLayer(w: Weather, id: string): Weather {
  const low = { ...w.low }
  let regions = w.regions.filter((r) => r.deck === 'low')
  // CL36–38 have placements on the old ice sheet. Keep their angular
  // targets and timing, rescaling their radius for the new mid-height.
  if (id === 'CL36' || id === 'CL37' || id === 'CL38') {
    const high = w.high
    Object.assign(low, {
      base: 1.6,
      thickness: 0.4,
      coverage: id === 'CL36' ? 0 : 100,
      depth: high.depth,
      speed: high.speed,
      heading: high.heading,
      evolution: 0,
      phase: high.phase,
    })
    const ratio = (low.base + low.thickness * 0.5) / (high.base + high.thickness * 0.5)
    regions = w.regions.map((r) => ({ ...r, deck: 'low', radius: r.radius * ratio }))
  }
  return { ...w, low, high: { ...w.high, depth: 0, coverage: 0 }, regions }
}

export function initializeArtWeather(s: ArtSettings, sceneId: string) {
  const w = s.field!
  s.field = singleLayer(w, sceneId)
  const preset = presets[sceneId]
  if (preset) setArtWeather(s, artPresets[preset], w.epochMs)
  // CL43 repeats Phase A's Moonlit Geminids low deck under modern air.
  if (sceneId === 'CL43') {
    setArtWeather(s, artPresets.scattered, w.epochMs)
    s.field = { ...s.field, low: { ...s.field!.low, coverage: 48 } }
  }
  const moonBank = sceneId === 'CL44' || sceneId === 'CL53'
  if (moonBank || sceneId === 'CL45' || sceneId === 'CL54')
    setArtWeather(
      s,
      {
        coverage: 44,
        scale: 2.8,
        speed: 28,
        heading: moonBank ? 30 : 180,
        development: 44,
      },
      w.epochMs,
    )
  if (sceneId === 'CL39') setArtWeather(s, { scale: 3.8, development: 75, coverage: 49 }, w.epochMs)
}
