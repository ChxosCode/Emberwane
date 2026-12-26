import type { Settings, Method } from './weather.ts'

export const comparisonModes = {
  illumination: 'Illumination',
  atmosphere: 'Atmosphere',
  combined: 'Combined',
}
export const lights = {
  existing: 'Existing',
  analytical: 'Analytical',
  spatial: 'Spatial',
  hybrid: 'Hybrid',
}
export const atmospheres = {
  existing: 'Layer base',
  distance: 'Distance',
  transport: 'Phase B',
}
export const outputs = {
  final: 'Final',
  direct: 'Direct light',
  indirect: 'Indirect light',
  shadow: 'Shadow',
  air: 'Foreground air',
  distance: 'Cloud distance',
  transmission: 'Transmission',
}

export const defaultTuning = () => ({ direction: 1, fill: 1, softness: 1, penetration: 1 })
export interface LightingView {
  light: keyof typeof lights
  air: keyof typeof atmospheres
}
export interface LightingSettings {
  compare: keyof typeof comparisonModes
  lightingLeft: LightingView
  lightingRight: LightingView
  diagnostic: keyof typeof outputs
  tuning: ReturnType<typeof defaultTuning>
  stepMs: 1 | 10 | 100
}

export function lightingSettings(previous?: Settings): LightingSettings {
  return {
    compare: previous?.compare ?? 'combined',
    lightingLeft: previous?.lightingLeft ?? { light: 'existing', air: 'existing' },
    lightingRight: previous?.lightingRight ?? { light: 'hybrid', air: 'transport' },
    diagnostic: previous?.diagnostic ?? 'final',
    tuning: previous?.tuning ?? defaultTuning(),
    stepMs: previous?.stepMs ?? 10,
  }
}

// Link only the common axis at render time. Returning to Combined recovers
// the independent value for the right side, even after swapping the views.
export function lightingPair(s: LightingSettings): [LightingView, LightingView] {
  const left = s.lightingLeft,
    right = s.lightingRight
  return [
    left,
    {
      light: s.compare === 'atmosphere' ? left.light : right.light,
      air: s.compare === 'illumination' ? left.air : right.air,
    },
  ]
}
export function swapLighting(s: LightingSettings) {
  const [left, right] = lightingPair(s)
  s.lightingLeft = right
  s.lightingRight = {
    light: s.compare === 'atmosphere' ? s.lightingRight.light : left.light,
    air: s.compare === 'illumination' ? s.lightingRight.air : left.air,
  }
}

export function renderingLabel(v: LightingView) {
  return lights[v.light] + ' · ' + atmospheres[v.air] + ' air'
}

export function display(s: Settings, method: Method) {
  s.method = method
  s.diagnostic = method === 'A' ? 'transmission' : 'final'
}
export function diagnosticView(s: Settings, value: LightingSettings['diagnostic']) {
  if (value === 'transmission') display(s, 'A')
  else {
    if (s.method !== 'C') s.method = 'B'
    s.diagnostic = value
  }
}
