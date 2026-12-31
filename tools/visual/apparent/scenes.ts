import type { ObserverSite } from '../../../src/astronomy/earth'
import { chicago, destinations, type Place } from '../../../src/exploration/places'
import { streamForWindow } from '../../../src/exploration/seasons'
import type { LandscapeId } from '../../../src/landscapes/registry'
import { ENTRY_SEED } from '../../../src/observer/entries'
import { newObservation } from '../../../src/observer/examples'
import { captureObservation } from '../../../src/observer/scenarioCapture'
import type { View } from '../../../src/observer/view'
import type { Scenario } from '../../../src/scenarios'
import { defaultClouds, type CloudConfig } from '../../../src/simulation/clouds/config'

export interface ScaleScene {
  readonly id: string
  readonly title: string
  readonly cue: string
  readonly subject: 'sun' | 'moon'
  readonly site: ObserverSite
  readonly place: Place
  readonly startUtcMs: number
  readonly openingUtcMs: number
  readonly endUtcMs: number
  /** First whole UTC second in which the physical center changes visibility. */
  readonly contactUtcMs?: number
  readonly view: View
  readonly landscapeId: LandscapeId
  readonly clouds?: CloudConfig
  readonly speed: number
}

function windowAt(utc: string, beforeMinutes: number, afterMinutes: number, speed = 60) {
  const openingUtcMs = Date.parse(utc)
  return {
    startUtcMs: openingUtcMs - beforeMinutes * 60000,
    openingUtcMs,
    endUtcMs: openingUtcMs + afterMinutes * 60000,
    speed,
  }
}

function observer(name: string) {
  const match = destinations.find((d) => d.place.name === name)
  if (!match) throw Error('Missing study site ' + name)
  return { place: match.place, site: match.site }
}

// The landscape supplies a visual reference, not a geographic horizon.
// Match the center of the disk to the vertical divider at each opening.
const prairie = {
  place: chicago.place,
  site: chicago.site,
  subject: 'moon',
  landscapeId: 'open-prairie',
  view: { azimuth: 83.42, altitude: 15, fov: 72 },
} as const
const fullMoon = '2026-02-02T01:00:00Z'
export const scenes: readonly ScaleScene[] = [
  {
    ...prairie,
    id: 'prairie',
    title: 'Full Moon',
    cue: 'Compare the bright limb with the distant trees and the glow across the grass.',
    ...windowAt(fullMoon, 15, 15),
  },
  {
    id: 'crescent',
    title: 'Crescent and Venus',
    cue: 'Look for Venus below and left of the crescent as the apparent gap narrows.',
    subject: 'moon',
    place: chicago.place,
    site: chicago.site,
    landscapeId: 'open-sky',
    view: { azimuth: 288.94, altitude: 16, fov: 72 },
    ...windowAt('2026-05-19T01:45:00Z', 12, 20),
  },
  {
    id: 'rise',
    title: 'Valley moonrise',
    cue: 'Replay from the start to see the Moon rise behind the eastern ridge.',
    subject: 'moon',
    place: chicago.place,
    site: chicago.site,
    landscapeId: 'mountain-valley',
    view: { azimuth: 87.76, altitude: 11, fov: 72 },
    ...windowAt('2026-02-04T02:05:00Z', 31, 9),
    contactUtcMs: Date.parse('2026-02-04T01:41:30Z'),
  },
  {
    ...prairie,
    id: 'clouds',
    title: 'Passing clouds',
    cue: 'Watch a gap uncover the same full Moon as the prairie scene.',
    ...windowAt(fullMoon, 1, 1.5, 10),
    clouds: { ...defaultClouds('scattered'), enabled: true, seed: 169 },
  },
  {
    id: 'sunset',
    title: 'Ridge sunset',
    cue: 'Compare the lower solar limb with the ridge as the Sun sets behind the valley.',
    subject: 'sun',
    place: chicago.place,
    site: chicago.site,
    landscapeId: 'mountain-valley',
    view: { azimuth: 264.1, altitude: 11, fov: 72 },
    ...windowAt('2026-03-20T23:22:00Z', 8, 30),
    contactUtcMs: Date.parse('2026-03-20T23:42:57Z'),
  },
  {
    id: 'midnight',
    title: 'Midnight Sun',
    cue: 'Follow the Sun across north as it dips toward the horizon and rises again.',
    subject: 'sun',
    ...observer('Tromsø'),
    landscapeId: 'open-sky',
    view: { azimuth: 359.87, altitude: 8, fov: 72 },
    ...windowAt('2026-06-23T22:46:00Z', 55, 55, 600),
  },
  {
    id: 'daylight',
    title: 'High Sun',
    cue: 'Compare the edge of the simulated solar disk with the much wider daylight glare.',
    subject: 'sun',
    ...observer('The Entrance'),
    landscapeId: 'open-sky',
    view: { azimuth: 86.43, altitude: 47, fov: 72 },
    ...windowAt('2026-12-18T23:00:00Z', 15, 15),
  },
  {
    id: 'horizon',
    title: 'Open sunset',
    cue: 'Follow the same sunset past the ridge crossing to the unobstructed horizon.',
    subject: 'sun',
    place: chicago.place,
    site: chicago.site,
    landscapeId: 'open-sky',
    view: { azimuth: 267.3, altitude: 8, fov: 72 },
    ...windowAt('2026-03-20T23:41:00Z', 6, 23),
    contactUtcMs: Date.parse('2026-03-20T23:58:23Z'),
  },
]

export function scenarioFor(shot: ScaleScene): Scenario {
  const observation = {
    site: shot.site,
    epochUtcMs: shot.startUtcMs,
    exploration: { ...shot.place, activity: 'seasonal' as const },
  }
  const base = newObservation({
    observation,
    shower: streamForWindow(shot.openingUtcMs),
    seed: ENTRY_SEED,
  })
  const capture = captureObservation(
    {
      ...base,
      observation,
      utcMs: shot.openingUtcMs,
      view: shot.view,
      landscapeId: shot.landscapeId,
      flights: false,
      rate: shot.speed,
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
    shot.clouds,
  )
  if (!capture.ok) throw Error(capture.message)
  return capture.scenario
}
