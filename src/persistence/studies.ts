import type { RecoverySession } from '../observer/useRecovery'
import type { TrainTab } from '../observer/useTrain'
import type { View } from '../observer/view'
import type { PerceptionSettings, StarTarget } from '../simulation/perception/types'
import { referenceLimits } from '../simulation/physics/propagate'
import { showerKey, showerRegistry } from '../simulation/showers'
import { trainVersion } from '../simulation/trains/settings'
import type { TrainSettings, WindVector } from '../simulation/trains/types'
import { illuminationVersion } from './flightVersions'
import {
  finite,
  flag,
  identifier,
  incompatible,
  invalid,
  list,
  nullable,
  oneOf,
  range,
  record,
  revision,
  view,
  type MeteorRef,
  type Reader,
} from './workspaceReader'

/** Advance for changes to the observer response model or star visibility calculation. */
export const perceptionVersion = 1

export interface TrainState {
  readonly version: typeof trainVersion
  readonly entryId: string
  readonly enabled: boolean
  readonly settings: TrainSettings
  readonly tab: TrainTab
  readonly target: 'centroid' | 'brightest'
  readonly follow: boolean
  readonly paths: boolean
  readonly zoom: boolean
  readonly panelOpen: boolean | null
  readonly conditionsOpen: boolean
  readonly view: Readonly<View>
  readonly rate: number
  readonly loop: boolean
  readonly endOffsetMs: number
}

export interface RecoveryState extends RecoverySession {
  readonly version: typeof perceptionVersion
  readonly illuminationVersion: typeof illuminationVersion
  readonly conditionsOpen: boolean
  /** Last completed inputs for the selected slot while a replacement is pending or failed. */
  readonly previousObserver: PerceptionSettings | null
}

// The end instant is derived by the solver on restoration. Bound the signed
// offset here and clamp to the actual flight and study interval after solving.
const maxFlightMs = referenceLimits.maxTimeS * 1000
const wind = list(record<WindVector>({ eastMS: range(-100, 100), northMS: range(-100, 100) }), 3)

// Editor bounds are tighter than the numerical solver's admissible range.
const trainSettings = record<TrainSettings>({
  centerKm: range(75, 105),
  spreadKm: range(1, 12),
  ozone: range(0, 3),
  wind(value, path) {
    const vectors = wind(value, path)
    if (vectors.length !== 3) invalid(path, 'Expected winds at 85, 90 and 95 km.')
    return Object.freeze([vectors[0]!, vectors[1]!, vectors[2]!] as const)
  },
  radiusM: range(5, 100),
  diffusivity: range(0, 500),
  afterglow: range(0, 5),
  afterglowS: range(0.2, 15),
  persistent: range(0, 5),
  riseS: range(0.5, 90),
  decayS: range(10, 900),
})

const trainState = record<TrainState>({
  version: revision(trainVersion),
  entryId: identifier,
  enabled: flag,
  settings: trainSettings,
  tab: oneOf('formation', 'atmosphere', 'evolution', 'measure'),
  target: oneOf('centroid', 'brightest'),
  follow: flag,
  paths: flag,
  zoom: flag,
  panelOpen: nullable(flag),
  conditionsOpen: flag,
  view: view(),
  rate: oneOf(1, 5, 10, 30, 60, 120),
  loop: flag,
  endOffsetMs: range(-maxFlightMs, 900_000),
})

export function train(entry: MeteorRef): Reader<TrainState> {
  return (value, path) => {
    const state = trainState(value, path)
    if (state.entryId !== entry.id) invalid(path + '.entryId', 'Train belongs to another meteor.')
    if (state.zoom && state.endOffsetMs > 30_000)
      invalid(path + '.endOffsetMs', 'Outside the first 30 seconds of the train.')
    return state
  }
}

const observer = record<PerceptionSettings>({
  mode: oneOf('adaptation', 'reference', 'diagnostic'),
  gaze: record({
    // Camera and meteor directions can carry more precision than the slider.
    azimuthDeg(value, path) {
      const degrees = finite(value, path)
      if (degrees < 0 || degrees >= 360) invalid(path)
      return degrees
    },
    altitudeDeg: range(0, 90),
  }),
  initialMag: range(0, 5),
  strength: range(0, 3),
  fastS: range(0.1, 5),
  slowS: range(5, 120),
  slowShare: range(0, 1),
  glare: flag,
})

const inputs = {
  a: observer,
  b: observer,
  target: record<StarTarget>({
    // Membership is checked against the loaded star catalog on restoration.
    hip: nullable(range(1, Number.MAX_SAFE_INTEGER, true)),
    magnitude: range(0, 8),
  }),
  nextMag: range(-5, 8),
  showGaze: flag,
  showTarget: flag,
}

const recoveryState = record<RecoveryState>({
  version: revision(perceptionVersion),
  illuminationVersion: revision(illuminationVersion),
  showerKey: identifier,
  entryId: identifier,
  ...inputs,
  defaults: record<RecoverySession['defaults']>(inputs),
  edited: flag,
  previousObserver: nullable(observer),
  slot: oneOf('A', 'B'),
  tab: oneOf('gaze', 'response', 'target', 'readings'),
  metric: oneOf('loss', 'limit', 'margin', 'light', 'dose', 'glare'),
  panelOpen: nullable(flag),
  conditionsOpen: flag,
  view: view(),
  windowS: oneOf(2, 60, 600),
  rate: oneOf(0.01, 0.1, 0.25, 0.5, 1, 2, 5, 10, 30, 60, 120),
  loop: flag,
  // Recovery permits a second of preparation time before entry.
  endOffsetMs: range(-maxFlightMs - 1000, 600_000),
})

export function recovery(entry: MeteorRef): Reader<RecoveryState> {
  return (value, path) => {
    const state = recoveryState(value, path)
    if (state.entryId !== entry.id)
      invalid(path + '.entryId', 'Recovery belongs to another meteor.')
    const shower = showerRegistry.list.find(
      (s) => s.id === entry.showerId && s.version === entry.showerVersion,
    )
    if (!shower || state.showerKey !== showerKey(shower))
      incompatible(path + '.showerKey', 'Recovery needs a different shower calibration.')
    if (state.endOffsetMs > state.windowS * 1000)
      invalid(path + '.endOffsetMs', 'Outside the recovery study window.')
    return state
  }
}
