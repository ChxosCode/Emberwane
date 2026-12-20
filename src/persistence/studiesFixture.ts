import { defaultPerception } from '../simulation/perception/types'
import { showerKey, showerRegistry } from '../simulation/showers'
import { defaultTrain, trainVersion } from '../simulation/trains/settings'
import { illuminationVersion } from './flightVersions'
import { perceptionVersion, type RecoveryState, type TrainState } from './studies'
import type { MeteorRef } from './workspaceReader'

export function sampleTrain(entry: MeteorRef): TrainState {
  return {
    version: trainVersion,
    entryId: entry.id,
    enabled: true,
    settings: { ...defaultTrain, diffusivity: 150 },
    tab: 'evolution',
    target: 'brightest',
    follow: false,
    paths: true,
    zoom: true,
    panelOpen: false,
    conditionsOpen: true,
    view: { azimuth: 2, altitude: 35, fov: 1 },
    rate: 120,
    loop: true,
    endOffsetMs: 12345.625,
  }
}

export function sampleRecovery(entry: MeteorRef): RecoveryState {
  const defaults = {
    a: defaultPerception,
    b: { ...defaultPerception, mode: 'reference' as const },
    target: { hip: 104756, magnitude: 6 },
    nextMag: 3,
    showGaze: true,
    showTarget: true,
  }
  return {
    version: perceptionVersion,
    illuminationVersion,
    showerKey: showerKey(showerRegistry.get(entry.showerId, entry.showerVersion)),
    entryId: entry.id,
    defaults,
    ...defaults,
    edited: true,
    b: { ...defaults.b, mode: 'adaptation', gaze: { azimuthDeg: 359.975, altitudeDeg: 25 } },
    previousObserver: defaults.b,
    target: { hip: null, magnitude: 5.5 },
    showGaze: false,
    slot: 'B',
    tab: 'target',
    metric: 'margin',
    panelOpen: null,
    conditionsOpen: false,
    view: { azimuth: 272, altitude: 45, fov: 1 },
    windowS: 2,
    rate: 30,
    loop: false,
    endOffsetMs: -88.125,
  }
}
