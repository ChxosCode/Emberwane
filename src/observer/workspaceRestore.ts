import { withMeteorControls } from '../simulation/arrivals/controls'
import {
  validateSnapshot,
  type Investigation,
  type WorkingSnapshot,
} from '../persistence/workspace'
import type { MeteorRef } from '../persistence/workspaceReader'
import { resolveMeteorSet } from '../scenarios/meteors'
import type { AuthoredSky } from './authoredSky'
import { resolveScenario } from '../scenarios'
import { createEntryLookup, type Entry } from '../simulation/arrivals'
import { createFlight } from '../simulation/flights/model'
import { LIGHT_HISTORY_MS } from '../simulation/flights/exposure'
import { massForStream } from '../exploration/seasons'
import { showerKey, showerRegistry } from '../simulation/showers'
import { defaultTrain } from '../simulation/trains'
import { examples, featuredMeteor, type ObservationBookmark } from './examples'
import type { SavedExperiment } from './experimentHistory'
import type { LastSighting } from './inspectionView'
import { prepareFlight, type PreparedFlight } from './prepareFlight'
import { validateWorkspaceDrafts } from './restoreDrafts'
import { prepareOpening, type ActivationResult, type Destination } from './scenarioActivation'
import { prepareScenarioCoverage } from './scenarioCoverage'
import type { Configuration } from './skyProtocol'
import { prepareStudy, restoreStudy, parkTrain, type PreparedStudy } from './studyRestore'
import type { Recovery } from './useRecovery'
import type { WorkspaceSurface } from './workspaceCapture'

export interface RestorableWorkspace {
  readonly ok: true
  readonly destination: Destination
  readonly snapshot: WorkingSnapshot
  readonly setup: ReturnType<typeof validateWorkspaceDrafts>
  readonly prepare: typeof prepareWorkspace
}

/** Only the original scientific revisions can authorize a cold restore. */
export function readWorkspace(
  input: unknown,
): RestorableWorkspace | Exclude<ActivationResult, { ok: true }> {
  const checked = validateSnapshot(input)
  if (!checked.ok) {
    const { reason, message, issues } = checked
    return reason === 'invalid'
      ? { ok: false, reason, message, issues: issues ?? [] }
      : { ok: false, reason: 'incompatible', message }
  }
  const snapshot = checked.value
  const destination = resolveScenario(snapshot.scenario)
  if (!destination.ok) return { ok: false, reason: 'invalid', issues: destination.issues }
  try {
    const setup = validateWorkspaceDrafts(snapshot)
    return { ok: true, destination, snapshot, setup, prepare: prepareWorkspace }
  } catch (error) {
    return {
      ok: false,
      reason: 'invalid',
      issues: [],
      message: error instanceof Error ? error.message : 'Invalid editor settings.',
    }
  }
}

function experiment(study: Investigation, entry: Entry, key: string): SavedExperiment {
  const { flight, recovery, train } = study
  return {
    entry,
    showerKey: key,
    skyPeakMs: flight.skyPeakMs,
    model: flight.model,
    trial: flight.trial,
    breakup: flight.breakup,
    previous: flight.previous,
    baseline: { experiment: flight.baseline, trainSettings: defaultTrain },
    settings: {
      ...flight.settings,
      spectral: flight.spectral,
      useMaterial: flight.useMaterial,
      compositionSettings: flight.compositionSettings,
      emissionSettings: flight.emissionSettings,
      appearanceA: flight.appearanceA,
      appearanceB: flight.appearanceB,
      appearanceSlot: flight.appearanceSlot,
      graphProbe: flight.graphProbe,
      pinnedProbe: flight.pinnedProbe,
      trainEnabled: train?.enabled ?? false,
      trainSettings: train?.settings ?? defaultTrain,
      trainTarget: train?.target ?? 'centroid',
      trainTab: train?.tab ?? 'atmosphere',
      trainZoom: train?.zoom ?? false,
    },
    utcMs: flight.utcMs,
    view: flight.view,
    recovery,
    trainOffsetMs: train?.endOffsetMs ?? 60000,
    investigation: study,
  }
}

// Last meteor belongs to the sky model, even while inspecting a private trial.
// Recreate its lifetime independently of the current viewport and timeline.
async function lastSighting(
  snapshot: WorkingSnapshot,
  entry: Entry,
  config: Configuration,
  signal: AbortSignal,
  authored: AuthoredSky,
): Promise<LastSighting> {
  const hit = snapshot.observation.navigation?.sighting
  const { sky } = snapshot.scenario
  const flight =
    authored.find(entry.id)?.solution ??
    (sky.model === 'empirical'
      ? createFlight(entry, config.shower)
      : (
          await prepareScenarioCoverage(config, hit?.instant ?? entry.utcMs, sky.minimumMg, signal)
        ).motions.find((motion) => motion.entry.id === entry.id))
  if (!flight || (hit && (hit.instant < flight.onsetMs || hit.instant > flight.endMs)))
    throw new Error('The saved sighting is outside the meteor’s flight.')
  return {
    flight: { entry, endMs: flight.endMs },
    instant: hit?.instant ?? flight.peakMs,
    mag: hit?.mag,
  }
}

export interface PreparedWorkspace {
  readonly controls: ObservationBookmark
  readonly current: SavedExperiment | null
  readonly solutions: PreparedFlight | null
  readonly study: PreparedStudy
  readonly parkTrain: typeof parkTrain
  readonly restoreStudy: typeof restoreStudy
}

type OpeningRequest = Parameters<typeof prepareOpening>[1]
async function prepareWorkspace(
  work: RestorableWorkspace,
  ids: Recovery['ids'],
  surface: WorkspaceSurface | undefined,
  request: Omit<OpeningRequest, 'present'>,
  present: (
    ready: PreparedWorkspace,
    ...args: Parameters<OpeningRequest['present']>
  ) => Promise<void>,
) {
  const { destination, snapshot } = work
  const { scenario, observation, investigation, previous } = snapshot
  const { navigation: nav } = observation
  const { sky, presentation, opening } = scenario
  const { shower } = destination.resolved
  const collection = resolveMeteorSet(scenario.meteors ?? [], sky.epochUtcMs)
  if (!collection.ok) throw Error('Invalid authored sky.')
  const events = collection.value
  const source = (ref: MeteorRef) =>
    events.find(ref.id)?.shower ??
    withMeteorControls(showerRegistry.get(ref.showerId, ref.showerVersion), sky.meteorControls)
  const key = (ref: MeteorRef) => showerKey(source(ref))
  const lookup = createEntryLookup(sky.seed, shower)
  function resolve(ref: MeteorRef) {
    const authored = events.find(ref.id)
    if (authored) return authored.incident
    const stream = source(ref)
    const entry = stream.id === shower.id ? lookup(ref) : createEntryLookup(sky.seed, stream)(ref)
    if (!entry || entry.massMg < massForStream(shower, stream, sky.minimumMg))
      throw new Error('A saved meteor is unavailable.')
    return entry
  }
  let featured = null
  if (nav?.featured) {
    const entry = resolve(nav.featured)
    const id = (['watch', 'watchPerseids', 'moonlit'] as const).find(
      (id) => examples[id].target.id === entry.id,
    )
    if (!id || sky.model !== 'empirical') throw new Error('The featured crossing is unavailable.')
    featured = featuredMeteor(id, createFlight(entry, shower))
    if (!featured) throw new Error('Could not reconstruct the featured meteor.')
  }
  const selected = nav?.selected
    ? (events.find(nav.selected.id)?.entry ?? resolve(nav.selected))
    : null
  const other =
    previous && experiment(previous, resolve(previous.flight.entry), key(previous.flight.entry))
  const { signal } = request
  const [solutions] = await Promise.all([
    investigation && prepareFlight(scenario, investigation, signal),
    surface?.preload?.(snapshot.kind, !!investigation?.flight.guided && !!surface.guided),
  ])
  signal.throwIfAborted()
  const current =
    investigation &&
    solutions &&
    experiment(investigation, solutions.entry, key(investigation.flight.entry))
  let recent: LastSighting | null = null
  let study: PreparedStudy = null
  await prepareOpening(
    { ...destination, resolved: { ...destination.resolved, openingUtcMs: observation.utcMs } },
    {
      ...request,
      ...(investigation && { inspectionLandscape: investigation.flight.landscapeId }),
      async coverageTime(config, authored) {
        if (
          (snapshot.kind === 'train' || snapshot.kind === 'recovery') &&
          solutions?.active?.model === 'thermal' &&
          solutions.failures.thermal
        )
          throw new Error('The saved study requires the requested Thermal flight.')
        if (nav?.recent)
          recent = await lastSighting(snapshot, resolve(nav.recent), config, signal, authored)
        study = await prepareStudy(snapshot, solutions?.active ?? null, config.terrain, ids, signal)
        if (study?.kind === 'recovery') return null
        if (study) return study.utcMs
        if (current && solutions) {
          const stop =
            Math.max(current.entry.utcMs, ...solutions.solutions.map((s) => s.endMs)) +
            LIGHT_HISTORY_MS
          return Math.min(stop, current.utcMs)
        }
        return presentation.flights ? observation.utcMs : null
      },
      present(layers, assets) {
        const controls: ObservationBookmark = {
          ...layers.controls,
          ...(nav?.openingComet && { openingComet: nav.openingComet }),
          observation: layers.controls.observation,
          utcMs: observation.utcMs,
          earliestUtcMs: observation.earliestUtcMs,
          view: observation.view,
          rate: observation.rate,
          playing: false,
          selected,
          allSky: nav?.allSky ?? false,
          featured,
          recent,
          experiment: other,
          scenario: { opening, display: presentation },
        }
        return present(
          { controls, current, solutions, study, parkTrain, restoreStudy },
          layers,
          assets,
        )
      },
    },
  )
}
