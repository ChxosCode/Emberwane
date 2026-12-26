import {
  applyWeatherPreset,
  editLayer,
  type Weather,
} from '../../../src/simulation/clouds/weather.ts'
import {
  cloudParameters,
  cloudPreset,
  cloudPresets,
  cloudRanges,
  coverSlope,
  type CloudInput,
  type CloudValues,
  type CloudPreset,
} from '../../../src/simulation/clouds/config.ts'
import type { Settings } from './weather.ts'

export type ArtInput = CloudInput
export type ArtValues = CloudValues
export type ArtPreset = CloudPreset
export const artRanges = cloudRanges
export const artPresets = { ...cloudPresets, clear: { ...cloudPresets.clear, name: 'Clear' } }
type ArtSettings = Pick<Settings, 'field' | 'structure'>

export function artValues(s: ArtSettings): ArtValues {
  const { coverage, scale, speed, heading } = s.field!.low
  const d = s.structure.low.development
  const pivot = artPresets.scattered.coverage
  const nominal = coverage <= pivot ? coverage : pivot + (coverage - pivot) / coverSlope(scale, d)
  return { coverage: Math.round(nominal), scale, speed, heading, development: Math.round(d * 100) }
}

export function setArtWeather(s: ArtSettings, patch: Partial<ArtValues>, utcMs: number) {
  const w = s.field!
  const { low, shape } = cloudParameters(w.low, { ...artValues(s), ...patch })
  // Wind alone must retain every physical property of an analytical fixture.
  if (
    patch.coverage === undefined &&
    patch.scale === undefined &&
    patch.development === undefined
  ) {
    s.field = editLayer(w, 'low', { speed: low.speed, heading: low.heading }, utcMs)
    return
  }
  s.structure = { ...s.structure, low: shape }
  s.field = applyWeatherPreset(w, { low, high: w.high }, utcMs)
}

export function regenerateArtWeather(s: ArtSettings) {
  const field = s.field!
  s.field = { ...field, seed: (field.seed + 1 + Math.floor(Math.random() * 999999)) % 1000000 }
}

export function artPreset(s: ArtSettings): ArtPreset | '' {
  return cloudPreset(artValues(s))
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
