import { maxFov, minFov, wrap, type View } from '../../../src/observer/view.ts'
import type { SpatialChoice, SpatialView } from '../../../src/renderer/clouds/spatial.ts'
import { optimizationDisplay } from './optimization.ts'
import { defaultTuning } from './lighting.ts'
import type { Method, Settings } from './weather.ts'

export const control: SpatialChoice = {
  pattern: 'screen',
  jitter: 100,
  filter: 'linear',
  width: 512,
  footprint: 'texel',
  strength: 70,
  sensitivity: 50,
  glow: 'source',
}
export const candidate: SpatialChoice = {
  ...control,
  pattern: 'blue',
  jitter: 75,
  filter: 'adaptive',
  width: 384,
  footprint: 'angular',
}
export const modes = {
  combined: 'Combined',
  placement: 'Placement',
  reconstruction: 'Reconstruction',
  resolution: 'Resolution',
  glow: 'Solar glow',
}
export const views = {
  final: 'Final',
  raw: 'Raw cloud image',
  rendered: 'Rendered transmission',
  error: 'Transmission error',
  edges: 'Transmission edges',
  pattern: 'Sample position',
  refined: 'Refinement weight',
  saturation: 'Highlight saturation',
  transmission: 'Direct transmission',
} satisfies Record<SpatialView, string>
export const names = {
  pattern: { screen: 'Screen', midpoint: 'Midpoint', blue: 'Blue noise', direction: 'Directional' },
  filter: { linear: 'Linear', adaptive: 'Adaptive', edge: 'Edge-aware', refine: 'Refine' },
  width: { 640: '640 px', 512: '512 px', 448: '448 px', 384: '384 px', 320: '320 px' },
  footprint: { texel: 'Fixed texel', angular: 'Angular' },
  glow: { source: 'Source', luminous: 'Luminous', radiant: 'Radiant' },
} satisfies {
  [K in Exclude<keyof SpatialChoice, 'jitter' | 'strength' | 'sensitivity'>]: Record<
    SpatialChoice[K],
    string
  >
}
export interface SpatialSettings {
  spatialMode: keyof typeof modes
  spatialLeft: SpatialChoice
  spatialRight: SpatialChoice
  spatialView: SpatialView
}
export const fields = {
  pattern: 'pattern',
  jitter: 'jitter',
  filter: 'filter',
  strength: 'strength',
  sensitivity: 'sensitivity',
  footprint: 'footprint',
  width: 'resolution',
  glow: 'glow',
} satisfies Record<keyof SpatialChoice, string>
export type Axis = keyof typeof fields
export const independent: Record<SpatialSettings['spatialMode'], Axis[]> = {
  combined: Object.keys(fields) as Axis[],
  placement: ['pattern', 'jitter'],
  reconstruction: ['filter', 'strength', 'sensitivity', 'footprint'],
  resolution: ['width'],
  glow: ['glow'],
}
export function spatialSettings(previous?: SpatialSettings): SpatialSettings {
  return {
    spatialMode: previous?.spatialMode ?? 'combined',
    spatialLeft: { ...(previous?.spatialLeft ?? control) },
    spatialRight: { ...(previous?.spatialRight ?? candidate) },
    spatialView: previous?.spatialView ?? 'final',
  }
}

// Only overlay the axes being compared. Linked values follow the left
// rendering, even after a swap. Combined restores the independent values.
function overlay(base: SpatialChoice, other: SpatialChoice, mode: SpatialSettings['spatialMode']) {
  if (mode === 'combined') return other
  const result = { ...base }
  for (const key of independent[mode]) Object.assign(result, { [key]: other[key] })
  return result
}
export function spatialPair(s: SpatialSettings): [SpatialChoice, SpatialChoice] {
  return [s.spatialLeft, overlay(s.spatialLeft, s.spatialRight, s.spatialMode)]
}
export function swapSpatial(s: SpatialSettings) {
  const [left, right] = spatialPair(s)
  s.spatialLeft = right
  s.spatialRight = overlay(s.spatialRight, left, s.spatialMode)
}
export function spatialLabel(view: SpatialChoice) {
  return [
    names.pattern[view.pattern] + (view.pattern === 'midpoint' ? '' : ' ' + view.jitter + '%'),
    names.filter[view.filter] +
      (view.filter === 'linear'
        ? ''
        : ' ' + view.strength + '% · sensitivity ' + view.sensitivity + '%'),
    names.footprint[view.footprint],
    names.width[view.width],
    names.glow[view.glow],
  ].join(' · ')
}
export function spatialDisplay(s: Settings, method: Method) {
  optimizationDisplay(s, method)
  s.spatialView = method === 'A' ? 'transmission' : 'final'
}
export function spatialDiagnostic(s: Settings, view: SpatialView) {
  spatialDisplay(s, view === 'transmission' ? 'A' : 'B')
  s.spatialView = view
}
export function cleanSpatial(s: Settings) {
  Object.assign(s, spatialSettings(), {
    quality: 'standard',
    precision: 'auto',
    maxSamples: 64,
    spacingM: 350,
    tuning: defaultTuning(),
    split: true,
    divide: 50,
  })
  spatialDisplay(s, 'B')
}

export const paths = {
  pan: 'Slow pan',
  vertical: 'Vertical pan',
  diagonal: 'Diagonal reversal',
  zoom: 'Zoom in',
  seam: 'Across north',
  zenith: 'Overhead',
}
export type CameraPath = keyof typeof paths

// Express movement relative to the shared 512px baseline. The horizontal
// angle per texel varies with elevation. Use absolute steps from the parked
// view so that reversal, scrubbing and repeated stepping are drift-free.
export function cameraPose(
  view: View,
  path: CameraPath,
  frame: number,
  step: number,
  referenceHeight: number,
): View {
  const t = frame / 16
  if (path === 'seam') return { ...view, azimuth: wrap((t - 0.5) * 8) }
  if (path === 'zenith') return { ...view, azimuth: wrap(view.azimuth + 360 * t), altitude: 90 }
  if (path === 'zoom')
    return { ...view, fov: Math.max(minFov, Math.min(maxFov, view.fov * 2 ** -t)) }
  if (frame === 0 || (path === 'diagonal' && frame === 16)) return { ...view }
  const degrees = Math.PI / 180
  const move = (path === 'diagonal' ? Math.min(frame, 16 - frame) : frame) * step
  const angle =
    Math.atan((2 * Math.tan(0.5 * view.fov * degrees) * move) / referenceHeight) / degrees
  const direction = view.altitude > 45 ? -1 : 1
  return {
    azimuth:
      path === 'vertical'
        ? view.azimuth
        : wrap(view.azimuth + angle / Math.max(0.05, Math.cos(view.altitude * degrees))),
    altitude:
      path === 'pan' ? view.altitude : Math.min(90, Math.max(0, view.altitude + direction * angle)),
    fov: view.fov,
  }
}
