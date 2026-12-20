import { illuminationVersion, perceptionVersion } from '../persistence/flightVersions'
import type { RecoveryState, TrainState } from '../persistence/studies'
import type { PerceptionSettings } from '../simulation/perception/types'
import { trainVersion } from '../simulation/trains/settings'
import type { FlightInspection } from './useFlightInspection'
import type { Recovery, RecoverySession } from './useRecovery'
import type { View } from './view'

export interface CapturedStudies {
  readonly train: TrainState | null
  readonly recovery: RecoveryState | null
}

/** Retain the train's own transport and pointing after returning to Flight.
 * A replacement solution can change flight end without changing train age. */
export function captureTrain(
  ui: FlightInspection,
  view: Readonly<View>,
  rate: number,
  trainOffsetMs: number,
): TrainState | null {
  const entry = ui.selected
  if (!entry || !ui.trainEnabled) return null
  const parked = ui.trainMode ? null : ui.parkedTrain
  if (parked && parked.entryId !== entry.id) return null
  const active = ui.trainMode ? ui.thermal : null
  if (!parked && active?.entry.id !== entry.id) return null
  const endOffsetMs = active ? ui.utcMs - active.endMs : trainOffsetMs
  const settings = ui.trainSettings
  const [lower, center, upper] = settings.wind
  return {
    version: trainVersion,
    entryId: entry.id,
    enabled: ui.trainEnabled,
    settings: { ...settings, wind: [{ ...lower }, { ...center }, { ...upper }] },
    tab: ui.trainTab,
    target: ui.trainTarget,
    // A seek can precede TrainTimeline's watcher that leaves the 30 s window.
    zoom: ui.trainZoom && endOffsetMs <= 30_000,
    follow: parked ? parked.follow : ui.follow,
    paths: parked ? parked.paths : ui.paths,
    panelOpen: parked ? parked.panelOpen : ui.trainPanelOpen,
    conditionsOpen: parked ? parked.conditionsOpen : ui.panel === 'conditions',
    view: { ...(parked ? parked.view : view) },
    rate: parked ? parked.rate : rate,
    loop: parked ? parked.loop : ui.loop,
    endOffsetMs,
  }
}

function observer(settings: PerceptionSettings): PerceptionSettings {
  return { ...settings, gaze: { ...settings.gaze } }
}

function recoveryState(session: RecoverySession): RecoveryState {
  const { defaults, previousObserver } = session
  return {
    ...session,
    version: perceptionVersion,
    illuminationVersion,
    a: observer(session.a),
    b: observer(session.b),
    target: { ...session.target },
    previousObserver: previousObserver && observer(previousObserver),
    defaults: {
      ...defaults,
      a: observer(defaults.a),
      b: observer(defaults.b),
      target: { ...defaults.target },
    },
    view: { ...session.view },
  }
}

/** Read requested inputs and the last completed observer without flushing
 * the pending history, moving the cursor, or compiling any train samples. */
export function captureStudies(
  ui: FlightInspection,
  eye: Recovery,
  view: Readonly<View>,
  rate: number,
  parkedRecovery: RecoverySession | null,
  trainOffsetMs: number,
): CapturedStudies {
  const session = ui.recoveryMode ? (ui.thermal ? eye.save(rate) : null) : parkedRecovery
  return {
    train: captureTrain(ui, view, rate, trainOffsetMs),
    recovery: session && session.entryId === ui.selected?.id ? recoveryState(session) : null,
  }
}
