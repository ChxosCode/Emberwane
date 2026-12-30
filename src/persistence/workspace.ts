import type { CapturedInvestigation } from '../observer/flightCapture'
import { cometCatalog, covers } from '../astronomy/comets/catalog'
import type { WorkspaceInputs } from '../observer/workspaceCapture'
import { minFov, type View } from '../observer/view'
import { resolveOpeningTime } from '../scenarios/time'
import type { Scenario } from '../scenarios'
import { flight, flightCompatibility, type FlightState } from './flight'
import { recovery, train, type RecoveryState, type TrainState } from './studies'
import {
  field,
  finite,
  flag,
  identifier,
  invalid,
  list,
  meteor,
  nullable,
  oneOf,
  optional,
  range,
  read,
  record,
  scenarioValue,
  text,
  view,
  type MeteorRef,
  type Reader,
} from './workspaceReader'

// Per-editor keys are stable semantic identifiers, never DOM IDs, selectors
// or paths to assign into a live object. Draft text is never a solver input.
const draft = record({
  editor: oneOf(
    'setup',
    'camera',
    'activity',
    'aurora',
    'conditions',
    'experiment',
    'breakup',
    'composition',
    'emission',
    'appearance',
    'illumination',
    'surface',
    'train',
    'recovery',
  ),
  field: identifier,
  text,
})
export type EditorDraft = Readonly<ReturnType<typeof draft>>
const drafts: Reader<readonly EditorDraft[]> = (value, path) => {
  const entries = list(draft, 256)(value, path)
  const keys = new Set<string>()
  for (const entry of entries) {
    const key = entry.editor + ':' + entry.field
    if (keys.has(key)) invalid(path, 'A field can have only one draft.')
    keys.add(key)
  }
  return entries
}

const guides = record({
  mode: oneOf('off', 'selected', 'all'),
  names: flag,
  starNames: flag,
  planetNames: flag,
  radiant: flag,
  shower: flag,
  opacity: range(0.1, 1),
})
const celestial: Reader<string> = (value, path) => {
  const id = identifier(value, path)
  if (
    !/^(?:sun|moon|radiant|galactic|anticenter|star:[1-9]\d*|constellation:[a-zA-Z]{3}|planet:(?:Mercury|Venus|Mars|Jupiter|Saturn)|comet:(?:hale-bopp|neowise|mcnaught))$/.test(
      id,
    )
  )
    invalid(path, 'Unknown celestial target.')
  return id
}
const mapView = view(minFov)
const mapRate = oneOf(0.01, 0.05, 0.1, 0.25, 0.5, 1, 2, 5, 10, 60, 600, 3600)

function navigation(entry: Reader<MeteorRef>) {
  const crossing = nullable(entry)
  return record({
    allSky: flag,
    skyExpanded: flag,
    entriesExpanded: flag,
    selected: crossing,
    recent: crossing,
    sighting: optional(record({ instant: finite, mag: finite })),
    featured: crossing,
    celestial: nullable(celestial),
    openingComet: optional(oneOf(...cometCatalog.map((a) => a.id))),
    previousView: nullable(mapView),
    marker: flag,
    framed: flag,
    centeredRadiant: flag,
    guides,
  })
}
type Navigation = ReturnType<ReturnType<typeof navigation>>
type OptionalNavigation = 'sighting' | 'openingComet'
export interface ObservationState {
  readonly utcMs: number
  readonly earliestUtcMs: number
  readonly view: Readonly<View>
  readonly rate: number
  readonly navigation:
    (Omit<Navigation, OptionalNavigation> & Partial<Pick<Navigation, OptionalNavigation>>) | null
  readonly drafts: readonly EditorDraft[]
}

export interface Investigation {
  readonly flight: FlightState
  readonly train: TrainState | null
  readonly recovery: RecoveryState | null
  readonly drafts: readonly EditorDraft[]
}
interface Base {
  readonly scenario: Scenario
  readonly observation: ObservationState
  readonly previous: Investigation | null
}

/** The study sits on top of its parked Flight and Observation destinations.
 * Each cursor is meaningful only with the transport and view of that layer. */
export type WorkingSnapshot = Base &
  (
    | { readonly kind: 'observation'; readonly investigation: null }
    | { readonly kind: 'flight'; readonly investigation: Investigation }
    | {
        readonly kind: 'train'
        readonly investigation: Investigation & { readonly train: TrainState }
      }
    | {
        readonly kind: 'recovery'
        readonly investigation: Investigation & { readonly recovery: RecoveryState }
      }
  )

function instant(start: number): Reader<number> {
  return (v, p) => {
    const utcMs = finite(v, p)
    try {
      return resolveOpeningTime(start, { kind: 'absolute', utcMs })
    } catch {
      return invalid(p, 'Time outside the supported observation window.')
    }
  }
}

function observation(sky: Scenario, crossing: Reader<MeteorRef>): Reader<ObservationState> {
  const start = sky.sky.epochUtcMs
  const utc = instant(start)
  const parse = record<ObservationState>({
    utcMs: utc,
    earliestUtcMs: utc,
    view: mapView,
    rate: mapRate,
    navigation: nullable(navigation(crossing)),
    drafts,
  })
  return (value, path) => {
    const result = parse(value, path)
    if (
      result.utcMs < result.earliestUtcMs ||
      (result.utcMs >= start && result.earliestUtcMs !== start)
    )
      invalid(
        path + '.earliestUtcMs',
        'The earlier rewind boundary expires at the configured start.',
      )
    const { recent, sighting, openingComet } = result.navigation ?? {}
    if (openingComet && !cometCatalog.some((a) => a.id === openingComet && covers(a, start)))
      invalid(path + '.navigation.openingComet', 'The opening comet is outside its modeled dates.')
    if (sighting && (!recent || sighting.instant < recent.utcMs || sighting.instant > result.utcMs))
      invalid(path + '.navigation.sighting', 'The sighting does not belong to this observation.')
    for (const { editor, field } of result.drafts) {
      if (editor === 'aurora') {
        if (!sky.aurora || field !== 'seed') invalid(path + '.drafts')
      } else if (!['setup', 'camera', 'conditions', 'activity'].includes(editor))
        invalid(path + '.drafts')
    }
    return result
  }
}

function investigation(scenario: Scenario, crossing: Reader<MeteorRef>): Reader<Investigation> {
  return (value, path) => {
    const study = field(value, 'train', path) !== null || field(value, 'recovery', path) !== null
    const state = flight(scenario, study, crossing)(field(value, 'flight', path), path + '.flight')
    const parsed = record<Investigation>({
      flight: () => state,
      train: nullable(train(state.entry)),
      recovery: nullable(recovery(state.entry)),
      drafts,
    })(value, path)
    for (const { editor } of parsed.drafts) {
      if (
        editor === 'setup' ||
        editor === 'activity' ||
        editor === 'aurora' ||
        (editor === 'train' && !parsed.train) ||
        (editor === 'recovery' && !parsed.recovery)
      )
        invalid(path + '.drafts')
    }
    return parsed
  }
}

function parseWorkspace(
  value: unknown,
  path: string,
  purpose: 'summary' | 'restore' = 'restore',
): WorkingSnapshot {
  const scenario = scenarioValue(field(value, 'scenario', path), path + '.scenario')
  const crossing = meteor(scenario, purpose)
  const inspect = nullable(investigation(scenario, crossing))
  const {
    kind,
    investigation: current,
    ...base
  } = record({
    kind: oneOf('observation', 'flight', 'train', 'recovery'),
    scenario: () => scenario,
    observation: observation(scenario, crossing),
    previous: nullable(investigation(scenario, meteor(scenario, purpose, true))),
    investigation: inspect,
  })(value, path)
  if (kind === 'observation') {
    if (current) invalid(path + '.investigation')
    return Object.freeze({ ...base, kind, investigation: null })
  }
  if (!current) return invalid(path + '.investigation', 'The active flight is missing.')
  if (kind === 'flight') return Object.freeze({ ...base, kind, investigation: current })
  if (current.flight.model !== 'thermal' && current.flight.model !== 'experiment')
    return invalid(path + '.investigation.flight.model', 'A study needs a Thermal flight.')
  if (kind === 'train') {
    if (!current.train?.enabled) return invalid(path + '.investigation.train')
    return Object.freeze({
      ...base,
      kind,
      investigation: Object.freeze({ ...current, train: current.train }),
    })
  }
  if (!current.recovery) return invalid(path + '.investigation.recovery')
  return Object.freeze({
    ...base,
    kind,
    investigation: Object.freeze({ ...current, recovery: current.recovery }),
  })
}
export const validateSnapshot = (value: unknown) => read(parseWorkspace, value)
export const previewSnapshot = (value: unknown) =>
  read((v, p) => parseWorkspace(v, p, 'summary'), value)

/** Construct a minimal observation without inventing an editor or play state. */
export function observationWorkspace(
  scenario: Scenario,
  utcMs: number,
  camera: Readonly<View>,
  rate: number,
): WorkingSnapshot {
  return {
    kind: 'observation',
    scenario,
    previous: null,
    investigation: null,
    observation: {
      utcMs,
      earliestUtcMs: Math.min(utcMs, scenario.sky.epochUtcMs),
      view: camera,
      rate,
      navigation: null,
      drafts: [],
    },
  }
}

// Legacy decoding is read-only. The first authorized write upgrades the
// individual checkpoint without rewriting unrelated work or the library.
export function legacySnapshot(value: unknown) {
  return read((v, p) => {
    const legacy = record({ scenario: scenarioValue, utcMs: finite, view: mapView, rate: mapRate })(
      v,
      p,
    )
    return parseWorkspace(
      observationWorkspace(legacy.scenario, legacy.utcMs, legacy.view, legacy.rate),
      p,
    )
  }, value)
}

// Stamp only freshly captured inputs. Stored checkpoints always go through
// the reader with the revisions they originally carried.
export function finishCapture(inputs: WorkspaceInputs) {
  function complete(state: CapturedInvestigation | null): Investigation | null {
    if (!state) return null
    const { flight, train, recovery } = state
    const compatibility = flightCompatibility(inputs.scenario, flight, !!(train || recovery))
    return { ...state, flight: { ...flight, compatibility } }
  }
  return validateSnapshot({
    ...inputs,
    investigation: complete(inputs.investigation),
    previous: complete(inputs.previous),
  })
}
