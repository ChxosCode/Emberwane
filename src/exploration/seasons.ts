import type { Scenario } from '../scenarios/types'
import { ephemerisAt } from '../astronomy/ephemeris'
import {
  showerRegistry,
  geminidShower,
  perseidShower,
  streamMetrics,
  type ShowerDefinition,
} from '../simulation/showers'

/** Version one covers these two disjoint streams. Observation identity and
 * time survive a change of stream. Never use visibility to decide the season. */
export interface Exploration {
  readonly name: string
  readonly zone: string
  readonly activity: 'seasonal' | 'fixed'
}

const streams = [geminidShower, perseidShower] as const
export function activeStream(longitude: number) {
  return streams.find((stream) => streamMetrics(stream, longitude, 0).activity > 0) ?? null
}

/** A query can straddle the edge of a season. Include both the surrounding
 * timeline minute and incoming flights already in progress. A quiet interval
 * has no active shower. Use GEM only as the dormant legacy solver binding. */
let windowMinute = NaN
let binding = geminidShower
export function streamForWindow(utcMs: number) {
  const minute = Math.floor(utcMs / 60000)
  if (minute !== windowMinute) {
    binding = resolveWindow(minute * 60000)
    windowMinute = minute
  }
  return binding
}

function resolveWindow(utcMs: number) {
  for (const ms of [utcMs, utcMs - 120000, utcMs + 120000]) {
    const active = activeStream(ephemerisAt(ms).solarLongitudeJ2000Deg)
    if (active) return active
  }
  return geminidShower
}

export function massForStream(from: ShowerDefinition, to: ShowerDefinition, minimumMg: number) {
  return from.id === to.id ||
    (minimumMg !== from.defaults.minimumMg && to.massThresholds.includes(minimumMg))
    ? minimumMg
    : to.defaults.minimumMg
}

// The automatically selected stream and its default mass threshold are
// derived from time. Neither is a user's edit to a named observation.
export function skySettings({ sky }: Scenario, visit = false) {
  if (visit) {
    const { site: _site, exploration: _exploration, ...retained } = sky
    return retained
  }
  if (sky.exploration?.activity !== 'seasonal') return sky
  const { shower, minimumMg, ...rest } = sky
  const stream = showerRegistry.get(shower.id, shower.version)
  return { ...rest, minimumMg: minimumMg === stream.defaults.minimumMg ? 'natural' : minimumMg }
}
