import type { ArtSettings } from './art'
import type { View } from '../../../src/observer/view'
import type { Comparison } from './morphology'
import type { LightingSettings } from './lighting'
import type { AdaptiveSettings } from './adaptive'
import type { SpatialSettings } from './spatial'
import type { Profile, ProfileVariant, ProfileView } from './profiles'
import type { TemporalSettings } from './temporal'
import type { OptimizationSettings } from './optimization'
import type { ReconstructionSettings } from './reconstruction'

const phase =
  typeof location === 'undefined' ? null : new URLSearchParams(location.search).get('phase')
export const interactionStudy = phase === 'd2'
export const artStudy = phase === 'd15' || interactionStudy
export const directStudy = phase === 'd1' || artStudy
export const qualificationStudy = directStudy || phase === 'c55'
export const integratedStudy = phase === 'c545' || qualificationStudy
export const temporalStudy = phase === 'c544b'
export const spatialStudy = phase === 'c544a' || temporalStudy || integratedStudy
export const optimizationStudy = phase === 'c543' || spatialStudy
export const adaptiveStudy = phase === 'c542' || optimizationStudy
export const reconstructionStudy = phase === 'c541' || adaptiveStudy
export const lightingStudy = phase === 'c53' || reconstructionStudy
export const morphologyStudy = phase === 'c52' || lightingStudy
export const diagnostics = phase === 'c5' || morphologyStudy
export const phaseC = phase === 'c' || diagnostics
export const methods = { off: 'Original', A: 'Layers', B: 'Hybrid', C: 'Volume' } as const
export type Method = keyof typeof methods
export type Deck = 'low' | 'high'
export type Pair = { x: number; z: number }
export interface Layer {
  amount: number
  depth: number
  base: number
  extent: number
  scale: number
  speed: number
  heading: number
  evolution: number
  phase: { at: number; offset: Pair; shape: number }
}
export interface Clearing {
  deck: Deck
  center: Pair
  slope: Pair
  radius: number
}
export interface Settings
  extends
    ArtSettings,
    Comparison,
    LightingSettings,
    ReconstructionSettings,
    AdaptiveSettings,
    OptimizationSettings,
    SpatialSettings,
    TemporalSettings {
  treatment: import('./interaction').Treatment
  treatmentOther: import('./interaction').Treatment
  directMode: 'direct' | 'previous'
  profileLeft: Profile
  profileRight: Profile
  profileView: ProfileView
  profileVariant: ProfileVariant
  trial: import('./lab').Trial
  sceneVisit: number
  field: import('../../../src/simulation/clouds/weather').Weather | null
  airMode: boolean
  air: import('../../../src/simulation/optics/profile').AirControls
  method: Method
  other: Method
  split: boolean
  divide: number
  seed: number
  quality: 'light' | 'standard' | 'fine'
  aerosol: number
  low: Layer
  high: Layer
  gap: Clearing | null
}
export function isOriginal(s: Settings) {
  return artStudy && s.art === 'original-b'
}
export const presets = {
  clear: 'Clear air',
  veil: 'High wisps',
  cells: 'Scattered cumulus',
  broken: 'Broken banks',
  layered: 'Two layers',
  grey: 'Overcast',
  storm: 'Storm front',
} as const
export type Preset = keyof typeof presets
const origin = () => ({ at: 0, offset: { x: 0, z: 0 }, shape: 0 })
export function decks(preset: Preset): Pick<Settings, 'low' | 'high' | 'gap'> {
  const low: Layer = {
    amount: 0,
    depth: 5.2,
    base: 1.6,
    extent: 0.85,
    scale: 2.9,
    speed: 12,
    heading: 74,
    evolution: 1,
    phase: origin(),
  }
  const high: Layer = {
    amount: 0,
    depth: 0.7,
    base: 8,
    extent: 1,
    scale: 5,
    speed: 30,
    heading: 130,
    evolution: 0.6,
    phase: origin(),
  }
  switch (preset) {
    case 'clear':
      break
    case 'veil':
      high.amount = 56
      break
    case 'cells':
      low.amount = 37
      break
    case 'broken':
      low.amount = 48
      high.amount = 24
      break
    case 'layered':
      low.amount = 42
      high.amount = 63
      high.depth = 0.82
      high.heading = 302
      break
    case 'grey':
      Object.assign(low, { amount: 100, depth: 11, base: 0.85, extent: 0.55, scale: 3.2 })
      break
    case 'storm':
      Object.assign(low, { amount: 83, depth: 19, base: 0.75, extent: 2.65, scale: 4.1, speed: 24 })
      high.amount = 72
      break
  }
  return { low, high, gap: null }
}

export function selectMethod(settings: Settings, method: Method) {
  if (settings.other === method) settings.other = settings.method
  settings.method = method
}

// ENU in the renderer is x east, y up, z south. Time in seconds from
// the shot opening. Dragging a velocity control anchors the current pose.
export function motion(l: Layer, at: number) {
  const dt = at - l.phase.at
  const a = (l.heading * Math.PI) / 180
  const km = (dt * l.speed) / 1000
  return {
    at,
    offset: { x: l.phase.offset.x + km * Math.sin(a), z: l.phase.offset.z - km * Math.cos(a) },
    shape: l.phase.shape + dt * l.evolution * 0.012,
  }
}
export function editLayer(
  l: Layer,
  key: keyof Omit<Layer, 'phase'>,
  value: number,
  seconds: number,
): Layer {
  const phase =
    key === 'speed' || key === 'heading' || key === 'evolution' ? motion(l, seconds) : l.phase
  return { ...l, [key]: value, phase }
}
// A focus point in normalized device coordinates, including portrait crops.
export function skyRay(view: View, x = 0, y = 0, aspect = 1) {
  const k = Math.tan((view.fov * Math.PI) / 360)
  const a = (view.azimuth * Math.PI) / 180,
    e = (view.altitude * Math.PI) / 180
  const u = x * k * aspect,
    v = y * k
  const forward = Math.cos(e) - v * Math.sin(e),
    length = Math.hypot(u, v, 1)
  return {
    x: (Math.sin(a) * forward + Math.cos(a) * u) / length,
    y: (Math.sin(e) + v * Math.cos(e)) / length,
    z: (-Math.cos(a) * forward + Math.sin(a) * u) / length,
  }
}
export function shellDistance(up: number, km: number) {
  const s = km * (12742 + km),
    b = 6371 * up
  return s / (Math.sqrt(b * b + s) + b)
}
export function clearingAt(
  layer: Layer,
  deck: Deck,
  seconds: number,
  ray: ReturnType<typeof skyRay>,
  radius: number,
): Clearing | null {
  if (ray.y < 0) return null
  const d = shellDistance(ray.y, layer.base + layer.extent * 0.5)
  const width = shellDistance(ray.y, layer.base + layer.extent) - shellDistance(ray.y, layer.base)
  const wind = motion(layer, seconds).offset
  return {
    deck,
    radius,
    slope: { x: width * ray.x, z: width * ray.z },
    center: { x: ray.x * d - wind.x, z: ray.z * d - wind.z },
  }
}
export function seedOffset(seed: number) {
  // Integer mixing avoids loss of precision for adjacent six-digit seeds.
  let n = Math.imul(seed + 113, 0x9e3779b1)
  n = Math.imul(n ^ (n >>> 16), 0x85ebca6b)
  n ^= n >>> 13
  return [(n & 65535) / 65536, (n >>> 16) / 65536] as const
}
