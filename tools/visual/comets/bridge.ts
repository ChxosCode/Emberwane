import { KM_PER_AU } from 'astronomy-engine'
import { cometPosition, type CometReading } from '../../../src/astronomy/comets'
import { DEG } from '../../../src/astronomy/frames'
import { observeAt } from '../../../src/astronomy/observation'
import { dot } from '../../../src/astronomy/vector'
import type { View } from '../../../src/observer/view'
import { view } from './geometry'
import { cometAt } from './motion'
import type { Scene } from './scenes'

export const methods = { A: 'Analytical', B: 'Particles', C: 'Hybrid', off: 'Sky only' }
export type Method = keyof typeof methods
export const historicalModes = {
  integrated: 'Integrated',
  refined2: 'Refined Hybrid II',
  refined: 'Refined Hybrid',
  historical: 'Historical dust',
  evolving: 'Evolving',
  fixed: 'Fixed Hybrid',
  sky: 'Sky only',
}
export type HistoricalMode = keyof typeof historicalModes
export type Hold = { kind: 'appearance' | 'sky'; utcMs: number }
export interface Settings {
  primary: Method
  secondary: Method
  split: boolean
  divider: number
  freeze: boolean
  follow: boolean
  mode: HistoricalMode
  other: HistoricalMode
  diagnostic: 'off' | 'age' | 'synchrones' | 'syndynes' | 'axes' | 'primary'
  swapped: boolean
  hold: Hold | null
}
export function settings(mode: HistoricalMode = 'evolving'): Settings {
  return {
    primary: 'C',
    secondary: 'B',
    split: false,
    divider: 0.5,
    freeze: false,
    follow: false,
    mode,
    other:
      mode === 'integrated'
        ? 'refined2'
        : mode === 'refined2'
          ? 'refined'
          : mode === 'evolving'
            ? 'fixed'
            : 'evolving',
    diagnostic: 'off',
    swapped: mode === 'fixed',
    hold: null,
  }
}

export function sides(s: Settings): [HistoricalMode, HistoricalMode] {
  if (!s.split) return [s.mode, s.mode]
  return s.swapped ? [s.other, s.mode] : [s.mode, s.other]
}

export function usesDust(id: HistoricalMode) {
  return id === 'integrated' || id === 'refined2' || id === 'refined' || id === 'historical'
}

export function studyTimes(utcMs: number, hold: Hold | null) {
  return {
    sky: hold?.kind === 'sky' ? hold.utcMs : utcMs,
    appearance: hold?.kind === 'appearance' ? hold.utcMs : utcMs,
  }
}

// Synchronize the two samples once per draw. The observer draws the sky at
// the chosen time, while the transport, replay stop and graph use cursor UTC.
export let lightUtcMs = 0
export function beginFrame(utcMs: number) {
  const times = studyTimes(utcMs, comparison?.settings.hold ?? null)
  lightUtcMs = times.appearance
  return times.sky
}

// Keep the GPU, Follow and observer-facing measurements on the same sample.
export let comparison: { scene: Scene; settings: Settings } | null = null
export function configure(scene: Scene, values: Settings) {
  comparison = { scene, settings: { ...values } }
  return null
}

type Sightline = Pick<
  NonNullable<ReturnType<typeof cometAt>>,
  'head' | 'az' | 'alt' | 'away' | 'r' | 'delta' | 'sun' | 'elongation'
> & { position?: CometReading }

function sightline(scene: Scene, at: number): Sightline | null {
  if (!scene.history) return cometAt(scene.id, at)
  const sky = observeAt({ site: scene.site, epochUtcMs: at }, 0)
  const p = cometPosition(scene.history, sky)
  if (!p) return null
  const head = view(p.azimuthDeg, p.altitudeDeg)
  const away = p.antiSunEnu
    ? Math.atan2(dot(p.antiSunEnu, head.right), dot(p.antiSunEnu, head.up)) / DEG
    : 0
  return {
    head,
    az: p.azimuthDeg,
    alt: p.altitudeDeg,
    away,
    r: p.heliocentricKm / KM_PER_AU,
    delta: p.distanceKm / KM_PER_AU,
    sun: sky.sun,
    elongation: p.elongationDeg,
    position: p,
  }
}

// Site changes create a new shot even at the exact same UTC and comet ID.
let last: { scene: Scene; at: number; head: Sightline | null } | undefined
export function sample(scene: Scene, at: number) {
  if (last?.scene !== scene || last.at !== at) last = { scene, at, head: sightline(scene, at) }
  return last.head
}

// Run immediately before the camera is sent to the renderer, including on
// the last frame of a replay. Following never changes the observer or FOV.
export function followHead(camera: View, utcMs: number) {
  if (
    !comparison?.settings.follow ||
    !comparison.scene.history ||
    comparison.settings.hold?.kind === 'sky'
  )
    return false
  const target = sample(comparison.scene, utcMs)
  if (!target) return false
  const altitude = Math.max(0, target.alt)
  if (camera.azimuth === target.az && camera.altitude === altitude) return false
  camera.azimuth = target.az
  camera.altitude = altitude
  return true
}
