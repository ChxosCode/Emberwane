import type { TrainState } from '../persistence/studies'
import type { Investigation, WorkingSnapshot } from '../persistence/workspace'
import { compileComposition } from '../simulation/composition'
import { resolveClouds } from '../simulation/clouds/config'
import { flightObserver } from '../simulation/flights/observer'
import type { PerceptionSettings, Star } from '../simulation/perception'
import { perceptionSteps } from '../simulation/perception/history'
import { showerRegistry } from '../simulation/showers'
import type { FlightSolution } from '../simulation/solutions'
import { compileTrain, type TrainRecord } from '../simulation/trains'
import { auroraScience } from '../simulation/aurora/config'
import { flashForAir } from '../simulation/optics/profile'
import { observingConditions } from '../simulation/visibility/environment'
import { environmentAtPeak } from '../simulation/visibility/sightings'
import { recoveryChartSteps } from './recoveryPlot'
import { obstructionFor, type Terrain } from './terrain'
import type { FlightInspection } from './useFlightInspection'
import { preparationMs, responseSettings, type Recovery } from './useRecovery'
import type { PreparedRecovery } from './useRecoveryHistory'
import { restoreTrain, trainDurationS } from './useTrain'
import type { View } from './view'
import { sameSettings } from './workProtection'

type Catalog = ReadonlyMap<number, Star>

export function validateStudyTargets(study: Investigation | null, ids: Catalog) {
  const state = study?.recovery
  if (!state) return
  for (const { hip } of [state.target, state.defaults.target]) {
    if (hip !== null && !ids.has(hip))
      throw new Error('The saved Recovery star HIP ' + hip + ' is missing from the catalog.')
  }
}

interface Position {
  readonly utcMs: number
  readonly rate: number
}

export type PreparedStudy =
  | (Position & { readonly kind: 'train'; readonly record: TrainRecord })
  | (Position & { readonly kind: 'recovery'; readonly readings: PreparedRecovery })
  | null

// Match the interactive editor's short slices. Never start fallback work after
// cancellation, even if cancellation happened during the last slice.
async function solve<T>(task: Generator<void, T>, signal: AbortSignal): Promise<T> {
  let deadline = performance.now() + 8
  for (;;) {
    signal.throwIfAborted()
    const step = task.next()
    if (step.done) return step.value
    if (performance.now() >= deadline) {
      await new Promise<void>((done) => setTimeout(done, 0))
      deadline = performance.now() + 8
    }
  }
}

/** Rebuild derived study data independently of the live inspector. A parked
 * study has no running history, but its saved targets must still exist. */
export async function prepareStudy(
  snapshot: WorkingSnapshot,
  thermal: FlightSolution | null,
  terrain: Terrain,
  ids: Catalog,
  signal: AbortSignal,
): Promise<PreparedStudy> {
  signal.throwIfAborted()
  validateStudyTargets(snapshot.investigation, ids)
  validateStudyTargets(snapshot.previous, ids)
  if (snapshot.kind !== 'train' && snapshot.kind !== 'recovery') return null
  const { flight } = snapshot.investigation
  if (
    !thermal ||
    thermal.model !== flight.model ||
    thermal.entry.id !== flight.entry.id ||
    thermal.entry.utcMs !== flight.entry.utcMs
  )
    throw new Error('The saved study needs its original physical flight.')
  const end = thermal.endMs
  const entry = thermal.entry.utcMs
  if (snapshot.kind === 'train') {
    const state = snapshot.investigation.train
    const record = compileTrain(compileComposition(thermal, flight.compositionSettings))
    const utcMs = Math.max(entry, Math.min(end + state.endOffsetMs, end + trainDurationS * 1000))
    return { kind: 'train', utcMs, rate: state.rate, record }
  }

  const state = snapshot.investigation.recovery
  const { site } = snapshot.scenario.sky
  const shower = showerRegistry.get(flight.entry.showerId, flight.entry.showerVersion)
  const observer = flightObserver(site)
  const emission = snapshot.scenario.aurora && auroraScience(snapshot.scenario.aurora)
  const observing = observingConditions(
    { ...snapshot.scenario.sky, conditions: flight.conditions },
    emission,
    resolveClouds(snapshot.scenario.clouds, snapshot.scenario.sky.epochUtcMs, site.elevationM),
  )
  const environment = environmentAtPeak(thermal, site, observing, shower)
  const illumination = flashForAir(
    (flight.appearanceSlot === 'A' ? flight.appearanceA : flight.appearanceB).illumination,
    environment.air,
  )
  const blocked = obstructionFor(terrain)
  const start = entry - preparationMs,
    stop = end + state.windowS * 1000
  const utcMs = Math.max(start, Math.min(stop, end + state.endOffsetMs))
  const plot = { start, stop, thermal, shower, appearance: { illumination } }
  const { target } = state
  const star = target.hip === null ? null : ids.get(target.hip)!
  async function readings(
    settings: PerceptionSettings,
    failed: boolean,
  ): Promise<PreparedRecovery> {
    const configured = responseSettings(settings)
    const history = await solve(
      perceptionSteps(plot.thermal, observer, environment, illumination, configured, blocked),
      signal,
    )
    const eye = { observer, environment, history, configured, star, target }
    const margin =
      state.metric === 'margin'
        ? await solve(recoveryChartSteps(plot, eye, blocked, 'margin'), signal)
        : null
    return { settings, history, margin, failed }
  }
  const requested = state.slot === 'A' ? state.a : state.b
  const previous = state.previousObserver
  let applied: PreparedRecovery
  try {
    applied = await readings(requested, false)
  } catch (cause) {
    signal.throwIfAborted()
    if (!previous || sameSettings(previous, requested)) throw cause
    applied = await readings(previous, true)
  }
  return { kind: 'recovery', utcMs, rate: state.rate, readings: applied }
}

export function parkTrain(
  ui: FlightInspection,
  state: TrainState | null,
  prepared?: PreparedStudy,
) {
  if (!state) return
  if (prepared?.kind === 'train') ui.adoptTrain(prepared.record)
  ui.parkedTrain = state
  ui.trainSettings = state.settings
  ui.trainTab = state.tab
  ui.trainTarget = state.target
  ui.trainZoom = state.zoom
  ui.trainEnabled = state.enabled
  ui.trainReopen = true
}

/** Enter only after the caller has parked Flight's own camera and transport. */
export function restoreStudy(
  ui: FlightInspection,
  eye: Recovery,
  view: View,
  snapshot: WorkingSnapshot,
  prepared: NonNullable<PreparedStudy>,
): Position {
  if (snapshot.kind === 'train' && prepared.kind === 'train')
    return restoreTrain(ui, view, snapshot.investigation.train)
  if (snapshot.kind === 'recovery' && prepared.kind === 'recovery') {
    ui.recoveryMode = true
    ui.paths = ui.follow = ui.showComponents = false
    const utcMs = eye.restore(snapshot.investigation.recovery, prepared.readings)
    return { utcMs, rate: prepared.rate }
  }
  throw new Error('The prepared study does not match the saved destination.')
}
