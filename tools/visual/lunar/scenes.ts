import { chicago, destinations, type Destination } from '../../../src/exploration/places'
import { firstUtcMs, afterLastUtcMs } from '../../../src/astronomy/time'
import { observeAt } from '../../../src/astronomy/observation'
import { lunarAt } from '../../../src/astronomy/lunar'
import { streamForWindow } from '../../../src/exploration/seasons'
import { newObservation } from '../../../src/observer/examples'
import { ENTRY_SEED } from '../../../src/observer/entries'
import { captureObservation } from '../../../src/observer/scenarioCapture'
import type { LandscapeId } from '../../../src/landscapes/registry'
import type { View } from '../../../src/observer/view'
import { defaultClouds } from '../../../src/simulation/clouds/config'
import { aim } from './display'
import { eventNear, windowStart, windowEnd } from './catalog'
import type { EclipseEvent } from './geometry'

export function coordinates(
  latitudeDeg: number,
  longitudeDeg: number,
  elevationM: number,
  name = 'Custom site',
  zone = 'UTC',
): Destination {
  if (
    ![latitudeDeg, longitudeDeg, elevationM].every(Number.isFinite) ||
    Math.abs(latitudeDeg) > 90 ||
    Math.abs(longitudeDeg) > 180 ||
    elevationM < -500 ||
    elevationM > 10000
  )
    throw RangeError('Check observer coordinates.')
  return {
    site: { latitudeDeg, longitudeDeg, elevationM },
    place: { name, zone },
    region: zone === 'UTC' ? 'Coordinates' : 'Study site',
  }
}
export const locations = [
  chicago,
  coordinates(40.7128, -74.006, 10, 'New York', 'America/New_York'),
  ...destinations.filter((d) => d !== chicago),
  coordinates(21.307, -157.858, 5, 'Honolulu', 'Pacific/Honolulu'),
  coordinates(-26.2041, 28.0473, 1753, 'Johannesburg', 'Africa/Johannesburg'),
  coordinates(51.5074, -0.1278, 12, 'London', 'Europe/London'),
]
export const siteFor = (name: string) => locations.find((d) => d.place.name === name) ?? chicago
export const studies = [
  ['2025-03-14', 'Chicago', 'Full sequence over the prairie'],
  ['2026-03-03', 'Chicago', 'Low in the west at dawn'],
  ['2026-08-28', 'Atacama', 'A deep partial eclipse'],
  ['2024-03-25', 'Kelso Dunes', 'Subtle penumbral shading'],
  ['2015-04-04', 'Honolulu', 'A few minutes of totality'],
  ['2018-07-27', 'Johannesburg', 'Deep, prolonged totality'],
  ['2022-11-08', 'Kelso Dunes', 'A long umbral passage'],
  ['2025-09-07', 'Tokyo', 'Before dawn in Japan'],
  ['2028-12-31', 'Tokyo', 'Across the local year boundary'],
] as const
export const exampleFor = (id: string) => studies.find((item) => item[0] === id)
export const covers = { off: 'Clear', sparse: 'Sparse', scattered: 'Scattered', broken: 'Broken' }
export type Cover = keyof typeof covers
export interface Surroundings {
  landscape: LandscapeId
  clouds: Cover
  skyMag: number
  extinction: number
}
export const defaults: Surroundings = {
  landscape: 'open-prairie',
  clouds: 'off',
  skyMag: 21.7,
  extinction: 0.2,
}
export type Shot = ReturnType<typeof sceneAt>
export function sceneAt(
  location: Destination,
  utcMs: number,
  settings: Surroundings = defaults,
  field = 72,
  event: EclipseEvent | undefined = eventNear(utcMs),
) {
  const openingUtcMs = Math.floor(utcMs / 1000) * 1000
  if (!Number.isFinite(openingUtcMs) || openingUtcMs < firstUtcMs || openingUtcMs >= afterLastUtcMs)
    throw RangeError('Use an instant from 1900 through 2100 UTC.')
  const startUtcMs = Math.max(firstUtcMs, event ? windowStart(event) : openingUtcMs - 3 * 3600000)
  const endUtcMs = Math.min(
    afterLastUtcMs - 1000,
    event ? windowEnd(event) : openingUtcMs + 3 * 3600000,
  )
  const view: View = { azimuth: 0, altitude: 0, fov: field }
  const { site, place } = location
  aim(view, lunarAt(observeAt({ site, epochUtcMs: openingUtcMs }, 0)))
  return {
    id: event?.id ?? 'free',
    event,
    openingUtcMs,
    startUtcMs,
    endUtcMs,
    location,
    place,
    site,
    view,
    settings: { ...settings },
  }
}
export function atPeak(
  event: EclipseEvent,
  location: Destination,
  settings: Surroundings = defaults,
  field = 72,
) {
  return sceneAt(location, Math.round(event.peak / 1000) * 1000, settings, field, event)
}

export function scenarioFor(shot: Shot) {
  const { site, place, startUtcMs, openingUtcMs, settings, view } = shot
  const observation = {
    site,
    epochUtcMs: startUtcMs,
    exploration: { ...place, activity: 'seasonal' as const },
  }
  const base = newObservation({
    observation,
    shower: streamForWindow(openingUtcMs),
    seed: ENTRY_SEED,
  })
  const result = captureObservation(
    {
      ...base,
      observation,
      utcMs: openingUtcMs,
      view,
      landscapeId: settings.landscape,
      rate: 600,
      conditions: { ...base.conditions, extinction: settings.extinction, skyMag: settings.skyMag },
      flights: false,
      entries: false,
      paths: false,
    },
    base,
    {
      spectral: base.spectral,
      optics: base.optics,
      appearance: 'natural',
      milkyWay: true,
      planets: true,
      twinkling: false,
      grassMotion: false,
    },
    undefined,
    undefined,
    undefined,
    settings.clouds === 'off'
      ? undefined
      : { ...defaultClouds(settings.clouds), enabled: true, seed: 169 },
  )
  if (!result.ok) throw Error(result.message)
  return result.scenario
}
