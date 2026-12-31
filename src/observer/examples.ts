import { createFlightQuery } from '../simulation/flights/region'
import type { Flight } from '../simulation/flights/model'
import { flightObserver } from '../simulation/flights/observer'
import { assessFlight, environmentAtPeak } from '../simulation/visibility/sightings'
import { defaultLandscape, type LandscapeId } from '../landscapes/registry'
import type { Observation } from '../astronomy/observation'
import { skyStart, type ObservationPosition } from './observationTime'
import type { Entry } from '../simulation/arrivals'
import { breakupDefaults, type Structure } from '../simulation/fragmentation/settings'
import {
  geminidShower,
  perseidShower,
  initialChoices,
  prepareShower,
  type ShowerDefinition,
  type ProfileChoice,
  type StructureChoice,
} from '../simulation/showers'
import { defaultConditions, type Conditions } from '../simulation/visibility/environment'
import type { SavedExperiment } from './experimentHistory'
import type { LastSighting } from './inspectionView'
import type { SkyModel } from './skyReport'
import { initialView, type View } from './view'
import type { ScenarioOpening, ScenarioPresentation } from '../scenarios'
import type { AppearanceSettings } from '../simulation/appearance'
import { ENTRY_SEED } from './entries'
import type { CometId } from '../astronomy/comets'
import { chicago as chicagoDestination } from '../exploration/places'
import { startupSite } from '../exploration/sitePreference'
import { streamForWindow } from '../exploration/seasons'

export type ExampleStatus = 'idle' | 'loading' | 'ready' | 'failed'

type Example = {
  readonly label: string
  readonly description: string
  readonly shower: ShowerDefinition
  readonly seed: number
  readonly observation: Observation
  readonly view: Readonly<View>
  readonly homeView?: Readonly<View>
  readonly landscapeId: LandscapeId
  readonly observerAzimuthDeg: number
  readonly model: SkyModel
  readonly structure: Structure
} & (
  | { readonly action: 'sky' | 'demo' | 'composition' }
  | { readonly action: 'landscapes'; readonly flightId: string }
  | {
      readonly action: 'watch' | 'inspect' | 'fireball' | 'train' | 'split' | 'erosion'
      readonly target: { readonly id: string; readonly utcMs: number }
    }
)

// Examples identify crossings in the normal stream. Peak instants and
// trajectories always come from the selected model at launch time.
const chicago = chicagoDestination.site
export const exampleView: Readonly<View> = { azimuth: 349, altitude: 45, fov: 72 }
const winter = {
  shower: geminidShower,
  seed: ENTRY_SEED,
  observation: { epochUtcMs: Date.UTC(2026, 11, 14, 8, 1, 20), site: chicago },
  view: exampleView,
  landscapeId: defaultLandscape,
  observerAzimuthDeg: defaultConditions.azimuthDeg,
  model: 'empirical',
  structure: 'intact',
} as const
const geminid = {
  id: 'GEM.1.v1.837294.stream.2z03k8.1.11.0',
  utcMs: Date.UTC(2026, 11, 14, 8, 1, 26, 533),
}
const thermal = {
  ...winter,
  model: 'thermal',
  target: geminid,
  observation: { epochUtcMs: Date.UTC(2026, 11, 14, 8, 1, 26), site: chicago },
  homeView: initialView,
} as const
const pegasus = {
  shower: perseidShower,
  seed: ENTRY_SEED,
  observation: { epochUtcMs: Date.UTC(2026, 7, 13, 8, 18, 15), site: chicago },
  view: { azimuth: 180, altitude: 60, fov: 72 },
  landscapeId: 'open-prairie',
  observerAzimuthDeg: 180,
  model: 'empirical',
  structure: 'intact',
  target: {
    id: 'PER.1.v1.837294.stream.2ydbn2.-38.-4.1',
    utcMs: Date.UTC(2026, 7, 13, 8, 18, 21, 488),
  },
} as const

// Follow the Phase D N4, H1 and M2 observations. Leave room on the right
// for the dust fan and enough sky below the head for compact controls.
export const cometExamples = {
  neowise: 'cometNeowise',
  'hale-bopp': 'cometHaleBopp',
  mcnaught: 'cometMcnaught',
} as const satisfies Record<CometId, string>

export const examples = {
  watch: {
    ...winter,
    action: 'watch',
    target: geminid,
    label: 'Watch Geminids',
    description: 'December in Chicago. Watch near the center in 7 seconds.',
  },
  watchPerseids: {
    ...pegasus,
    action: 'watch',
    label: 'Watch Perseids',
    description: 'August in Chicago. Look high in the south in 7 seconds.',
  },
  winter: {
    ...winter,
    landscapeId: 'mountain-valley',
    view: { azimuth: 0, altitude: 24, fov: 72 },
    action: 'composition',
    label: 'Winter’s Last Light',
    description: 'Watch three Geminids cross an aurora over the valley in 22 seconds.',
  },
  moonlit: {
    ...winter,
    action: 'watch',
    label: 'Moonlit Geminids',
    description: 'Look below the Moon in 8 seconds. Replay with Moonlight off.',
    observation: { epochUtcMs: Date.UTC(2024, 11, 14, 8, 6), site: chicago },
    view: { azimuth: 261, altitude: 40, fov: 42 },
    observerAzimuthDeg: 265,
    target: {
      id: 'GEM.1.v1.837294.stream.2v8wx0.1.10.0',
      utcMs: Date.UTC(2024, 11, 14, 8, 6, 7, 89),
    },
  },
  sky: {
    ...winter,
    action: 'sky',
    label: 'Explore the night sky',
    description: 'Find stars in Chicago’s winter sky without meteors.',
  },
  galaxy: {
    ...winter,
    action: 'sky',
    label: 'View the Milky Way',
    description: 'View the Galactic center from northern Chile.',
    observation: {
      epochUtcMs: Date.UTC(2026, 6, 14),
      site: { latitudeDeg: -30, longitudeDeg: -70, elevationM: 1800 },
    },
    view: { azimuth: 100, altitude: 51, fov: 72 },
  },
  [cometExamples.neowise]: {
    ...winter,
    action: 'sky',
    label: 'Watch NEOWISE',
    description: 'Duluth, July 2020. Look just above the horizon for two pale dust bands.',
    observation: {
      epochUtcMs: Date.UTC(2020, 6, 15, 3, 30),
      site: { latitudeDeg: 46.78, longitudeDeg: -92.1, elevationM: 200 },
    },
    view: { azimuth: 334, altitude: 13, fov: 32 },
  },
  [cometExamples['hale-bopp']]: {
    ...winter,
    action: 'sky',
    label: 'Watch Hale-Bopp',
    description:
      'Kelso Dunes, March 1997. Compare the broad dust tail and the narrow blue plasma tail.',
    observation: {
      epochUtcMs: Date.UTC(1997, 2, 30, 3, 28),
      site: { latitudeDeg: 34.89, longitudeDeg: -115.71, elevationM: 800 },
    },
    view: { azimuth: 317, altitude: 17, fov: 32 },
  },
  [cometExamples.mcnaught]: {
    ...winter,
    action: 'sky',
    label: 'Watch McNaught',
    description: 'The Entrance, January 2007. Trace the curved dust fan above the setting head.',
    observation: {
      epochUtcMs: Date.UTC(2007, 0, 19, 10, 20),
      site: { latitudeDeg: -33.34, longitudeDeg: 151.5, elevationM: 10 },
    },
    view: { azimuth: 229.5, altitude: 5, fov: 32 },
  },
  demo: {
    ...winter,
    action: 'demo',
    label: 'Fictional demo',
    description: 'Watch frequent meteors in a synthetic sky.',
    view: initialView,
  },
  inspect: {
    ...thermal,
    action: 'inspect',
    label: 'Inspect a Geminid',
    description: 'Compare models at the opening Geminid’s Thermal emission peak.',
  },
  inspectPerseid: {
    ...pegasus,
    action: 'inspect',
    label: 'Inspect a Perseid',
    description: 'Study the featured Perseid at its Empirical emission peak.',
  },
  fireball: {
    ...thermal,
    action: 'fireball',
    label: 'Explore a fireball',
    description: 'See how a hypothetical 1 kg meteor lights up the sky.',
  },
  train: {
    ...thermal,
    action: 'train',
    label: 'Follow a persistent train',
    description: 'Follow glowing gas one minute after the meteor fades.',
    structure: 'erosion',
  },
  landscapes: {
    ...winter,
    action: 'landscapes',
    label: 'Compare landscapes',
    description: 'Replay one meteor over Open Prairie and Mountain Valley.',
    flightId: 'GEM.1.v1.837294.stream.2z03km.2.7.1',
    observation: { epochUtcMs: Date.UTC(2026, 11, 14, 8, 3, 45), site: chicago },
    observerAzimuthDeg: 180,
    landscapeId: 'open-prairie',
    homeView: initialView,
  },
  split: {
    ...thermal,
    action: 'split',
    label: 'Inspect a split',
    description: 'Compare fixed and tracking views of eight fragments.',
  },
  erosion: {
    ...thermal,
    action: 'erosion',
    label: 'Inspect grain lag',
    description: 'Track a meteor to see slower grains trailing behind.',
    structure: 'erosion',
  },
} as const satisfies Record<string, Example>

export type ExampleId = keyof typeof examples

/** The original Empirical event belongs to this visit, even after its
 * minute scrolls away. Its guide owns the immutable starting view. */
export interface FeaturedMeteor extends Pick<Flight, 'entry' | 'onsetMs' | 'peakMs' | 'endMs'> {
  readonly id: 'watch' | 'watchPerseids' | 'moonlit'
  readonly opening: boolean
}

export function featuredMeteor(
  example: ExampleId | null,
  flight: Flight | null,
): FeaturedMeteor | null {
  const id = example ?? 'watch'
  if (!flight || (id !== 'watch' && id !== 'watchPerseids' && id !== 'moonlit')) return null
  const { entry, onsetMs, peakMs, endMs } = flight
  return { id, opening: example === null, entry, onsetMs, peakMs, endMs }
}

export function isSkyOnlyExample(id: ExampleId | null) {
  return id !== null && examples[id].action === 'sky'
}

// The split is a timed trial on an intact entry. Erosion uses the original
// continuous-erosion flight at a later stage of grain release.
export const splitExampleBreakup = Object.freeze({
  ...breakupDefaults('split'),
  trigger: 'time',
  threshold: 1.15,
} as const)
export const erosionExampleOffsetMs = 1018

export function exampleObservation(id: Exclude<ExampleId, 'demo'>): Observation {
  return examples[id].observation
}

export function exampleHomeView(id: ExampleId): Readonly<View> {
  const guide: Example = examples[id]
  return guide.homeView ?? guide.view
}

export function exampleEntry(entries: readonly Entry[], example: ExampleId = 'watch') {
  const guide = examples[example]
  if (!('target' in guide)) return
  const { id, utcMs } = guide.target
  return entries.find((e) => e.id === id && e.utcMs === utcMs)
}

export interface ShowerConfiguration {
  shower: ShowerDefinition
  model: SkyModel
  profile: ProfileChoice
  structure: StructureChoice
  seed: number
  minimumMg: number
}

/** The fields that are parked for both a Flight visit and a guided sky. */
export interface ObservationControls {
  atmosphere?: 2
  lunarEclipses?: 1
  landscapeId: LandscapeId
  playing: boolean
  rate: number
  view: View
  conditions: Conditions
  entries: boolean
  flights: boolean
  selected: Entry | null
  paths: boolean
  enhanced: boolean
}

/** One suspended observation for the entire visit, including switches
 * between examples. The observer rebuilds worker state when resuming. */
export type ObservationBookmark = ShowerConfiguration &
  ObservationPosition &
  ObservationControls & {
    /** Private opening intent. Independent of the current selection and sky definition. */
    openingComet?: CometId
    aurora?: import('../simulation/aurora/config').AuroraConfig
    clouds?: import('../simulation/clouds/config').CloudConfig
    authored?: import('./authoredSky').AuthoredSky
    allSky: boolean
    featured: FeaturedMeteor | null
    recent: LastSighting | null
    spectral: boolean
    optics: AppearanceSettings['optics']
    experiment: SavedExperiment | null
    scenario?: {
      opening: ScenarioOpening
      display: Pick<
        ScenarioPresentation,
        'appearance' | 'milkyWay' | 'planets' | 'twinkling' | 'grassMotion'
      >
    }
  }

export interface ObservationStart {
  readonly shower: ShowerDefinition
  readonly observation: Observation
  readonly seed: number
  readonly view?: View
  readonly playing?: boolean
  /** Archived research controls opt into the original sky. */
  readonly originalAtmosphere?: boolean
}

export function newObservation(start: ObservationStart): ObservationBookmark {
  const original = initialize(start, skyStart(start.observation))
  return start.originalAtmosphere ? original : { ...original, atmosphere: 2, lunarEclipses: 1 }
}

function initialize(start: ObservationStart, position: ObservationPosition): ObservationBookmark {
  const shower = prepareShower(start.shower)
  if (!Number.isSafeInteger(start.seed)) throw new RangeError('Invalid observation seed')
  return {
    shower,
    landscapeId: defaultLandscape,
    ...position,
    rate: 1,
    playing: start.playing ?? true,
    view: start.view ?? initialView,
    entries: false,
    flights: true,
    model: shower.defaults.model,
    ...initialChoices(shower),
    seed: start.seed,
    minimumMg: shower.defaults.minimumMg,
    conditions: { ...defaultConditions },
    enhanced: false,
    paths: false,
    spectral: false,
    optics: 'refined',
    allSky: false,
    featured: null,
    selected: null,
    recent: null,
    experiment: null,
  }
}

// The clock is sampled once, after the renderer is ready for its first frame.
// Later travel, playback and holds belong to the simulation clock.
export function startupObservation(): ObservationBookmark {
  const { site, place } = startupSite()
  const utcMs = Date.now()
  // Astronomy refreshes at whole seconds relative to this grid. Align it with
  // civil seconds so seeking 05:00:00 never displays 04:59:59. Keep the actual
  // instant, including milliseconds, for playback, flights and saves.
  const epochUtcMs = Math.floor(utcMs / 1000) * 1000
  const observation: Observation = {
    site,
    epochUtcMs,
    exploration: { ...place, activity: 'seasonal' },
  }
  return {
    ...initialize(
      { observation, shower: streamForWindow(utcMs), seed: ENTRY_SEED },
      { ...skyStart(observation), utcMs },
    ),
    atmosphere: 2,
    lunarEclipses: 1,
    landscapeId: 'open-sky',
  }
}

// Explicit entry points retain their original clock and scenery. The local
// research shell also keeps its historical, pinned seasonal crossing.
export function presetObservation(
  startInDemo: boolean,
  start: ObservationStart | undefined,
  research: boolean,
): ObservationBookmark | undefined {
  if (start) return newObservation(start)
  if (startInDemo) return initialObservation('watch')
  if (!research) return
  return {
    ...initialObservation('watch'),
    ...skyStart({
      ...examples.watch.observation,
      exploration: { ...chicagoDestination.place, activity: 'seasonal' },
    }),
    landscapeId: 'open-sky',
  }
}

// Guides pin their scientific definition irrespective of the parked sky.
export function initialObservation(id: ExampleId): ObservationBookmark {
  const guide = examples[id]
  const base = initialize(
    guide,
    guide.action === 'demo'
      ? { observation: null, elapsedSeconds: 0 }
      : skyStart(guide.observation),
  )
  const flights = guide.action !== 'demo' && guide.action !== 'sky'
  return {
    ...base,
    ...(guide.action !== 'demo' && { atmosphere: 2 as const, lunarEclipses: 1 as const }),
    landscapeId: guide.landscapeId,
    playing: !flights || guide.action === 'watch',
    flights,
    model: guide.model,
    structure: guide.structure,
    conditions: { ...base.conditions, azimuthDeg: guide.observerAzimuthDeg },
  }
}

// The 120 km crossing lies outside Local entries. Resolve the physical
// identity independently of the active mask and of the detectable list.
export function landscapeExample(seed: number, conditions: Conditions) {
  const { observation, shower, flightId } = examples.landscapes
  const { site, epochUtcMs } = observation
  const flight = createFlightQuery(
    site,
    seed,
    shower,
  )(epochUtcMs, epochUtcMs + 6000).find((f) => f.entry.id === flightId)
  if (!flight) return null
  const observer = flightObserver(site)
  const sighting = assessFlight(
    flight,
    observer,
    environmentAtPeak(flight, site, conditions, shower),
  )
  const { azimuthDeg, altitudeDeg } = observer.measure(flight, sighting.bestMs)
  return {
    entry: flight.entry,
    time: sighting.bestMs,
    view: { azimuth: azimuthDeg, altitude: altitudeDeg, fov: 40 },
  }
}
