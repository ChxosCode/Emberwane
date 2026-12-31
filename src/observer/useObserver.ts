import {
  composeFlights,
  prepareAuthored,
  emptyAuthored,
  type AuthoredSky,
  type AppliedMeteor,
} from './authoredSky'
import { useMeteorActions } from './meteorActions'
import { winterSky } from './winterSky'
import type { FlightSolution } from '../simulation/solutions'
import { defaultLandscape } from '../landscapes/registry'
import { provideLandscape } from './useLandscape'
import { createTerrainLoader } from './horizon'
import { useDeferredHorizon } from './useDeferredHorizon'
import { provideLunarSurface } from './useLunarSurface'
import { provideGalaxy, protectsCrossing } from './useGalaxy'
import { createFlight } from '../simulation/flights/model'
import { provideCelestial, type SavedNavigation } from './useCelestial'
import type { CometAim } from './cometSuggestion'
import { cometName, type CometId } from '../astronomy/comets/catalog'
import { provideRadiantStudy } from './useRadiantStudy'
import { createCameraMotion } from './cameraMotion'
import { captureObservation, type ObservationCapture } from './scenarioCapture'
import { eventFrames } from './eventFrames'
import { resolveScenario } from '../scenarios'
import { openingLayers, prepareOpening, type OpeningLayers } from './scenarioActivation'
import { useScenarioActivation } from './useScenarioActivation'
import { restoreFlightControls, savedEditor } from './flightRestore'
import type { RestorableWorkspace, PreparedWorkspace } from './workspaceRestore'
import { changedSky, useScenarioLinks } from './scenarioLinks'
import { provideWorkspaceDrafts } from './workspaceDrafts'
import {
  captureInputs,
  meteorReference,
  retainInvestigation,
  studyDrafts,
  type FlightEditor,
  type WorkspaceCapture,
  type WorkspaceSurface,
} from './workspaceCapture'
import { captureStudies, captureTrain } from './studyCapture'
import type { CapturedInvestigation } from './flightCapture'
import type { EditorDraft, ObservationState } from '../persistence/workspace'
import type { AuroraDisplay } from '../renderer/aurora'
import { provideAurora, withAurora } from './useAurora'
import { cloudEnvironment } from '../simulation/clouds/environment'
import { provideCloudQuality } from './cloudQuality'
import { provideDiskPreference } from './diskPreference'
import {
  createDiskPresenter,
  noDisks,
  screenDistance,
  type DiskPresentation,
  type DiskFrame,
} from './diskPresentation'
import { useObservationWeather, weatherLight } from './observationWeather'
import { resolveTime, type ScenarioOpening } from '../scenarios'
import type { WorkspaceRequest } from './useWorkspaceModules'
import { provideStars } from './useStars'
import { useReducedMotion } from './useReducedMotion'
import { provideProtection, sameSettings, useFeedback } from './workProtection'
import { describeOrigin, exampleConfirmation, returnsAtStudyCursor } from './navigation'
import { defaultTrain } from '../simulation/trains'
import {
  computed,
  nextTick,
  provide,
  onBeforeUnmount,
  reactive,
  ref,
  shallowRef,
  watch,
  type Ref,
} from 'vue'
import { observeAt, type SkySnapshot } from '../astronomy/observation'
import { enuToHorizontal, type Horizontal } from '../astronomy/frames'
import type { createRenderer } from '../renderer/renderer'
import { GraphicsError, type InstalledLandscape } from '../renderer/skyAssets'
import { useSkyLifecycle } from './useSkyLifecycle'
import { sampleMeteors } from '../simulation'
import { createEntryLookup, type Entry } from '../simulation/arrivals'
import { createEntryView, directionOf, ENTRY_SEED, streamSky, type EntryWindow } from './entries'
import { createFlightView, projectGuide, type SkyPoint } from './flights'
import { flightObserver } from '../simulation/flights/observer'
import { assessSolution, environmentAtPeak } from '../simulation/visibility/sightings'
import {
  fitTrajectory,
  watchFraming,
  longestTrack,
  flightDirection,
  solutionPath,
  viewedFlights,
  pickFlight,
  type LastSighting,
  type ViewedFlight,
} from './inspectionView'
import { createSkyService, skyServiceKey } from './skyService'
import type { CalculationFailure } from './calculationFailure'
import { createSkyBuffer } from './skyBuffer'
import {
  meteorControls,
  naturalMeteors,
  nextMeteorSeed,
  withMeteorControls,
  type MeteorControls,
} from '../simulation/arrivals/controls'
import { geminidShower, modelReason, showerKey } from '../simulation/showers'
import { showerContext } from './shower'
import { airProfile } from '../simulation/optics/profile'
import type { ObservationSetup } from './observationSetup'
import type { Model, MotionSolution } from '../simulation/solutions'
import { useFlightInspection } from './useFlightInspection'
import { initialExperiment } from './useSolutions'
import {
  erosionExampleOffsetMs,
  initialObservation,
  startupObservation,
  presetObservation,
  type ObservationStart,
  type ShowerConfiguration,
  exampleEntry,
  featuredMeteor,
  type FeaturedMeteor,
  examples,
  exampleObservation,
  landscapeExample,
  splitExampleBreakup,
  type ExampleId,
  type ExampleStatus,
  type ObservationBookmark,
  type ObservationControls,
} from './examples'
import { sampleFlash } from '../simulation/illumination'
import { sampleTrain } from '../simulation/trains'
import { createObservationLighting, createSceneLighting, toggleLandscapeView } from './landscape'
import type { LandscapeLight } from '../renderer/landscape'
import {
  describeExperiment,
  rebindExperiment,
  useExperimentHistory,
  type SavedExperiment,
} from './experimentHistory'
import { useRecovery, gazeField, type RecoverySlot, type RecoverySession } from './useRecovery'
import { exposurePresets } from '../simulation/appearance'
import { fitTrain, restoreTrain } from './useTrain'
import { branchName, systemTarget } from './breakup'
import { Playback } from './playback'
import { astronomyTick } from './astronomyTick'
import { eclipseRate, lunarCamera, lunarCloseFov, pacedUtc } from './lunarVisit'
import { applyVisitDisplay, visitSky, type GuideSource } from '../opportunities/visit'
import { missingLayers } from '../opportunities/layers'
import { assessConditions } from '../opportunities/visibility'
import { sampleAt as sampleOpportunity } from '../opportunities/sample'
import type { Opportunity } from '../opportunities/types'
import { createTravelEditor, type TravelFrame } from './explorationTravel'
import { placeForSite, type Place } from '../exploration/places'
import { rememberSite } from '../exploration/sitePreference'
import { activeStream, streamForWindow, massForStream } from '../exploration/seasons'
import {
  firstInstant,
  lastInstant,
  ObservationTime,
  skyStart,
  type SkyPosition,
} from './observationTime'
import { initialView, minInspectionFov, wrap, type View } from './view'
import {
  defaultConditions,
  observingConditions,
  environment,
  type Conditions,
} from '../simulation/visibility/environment'
import { obstructionFor, terrainBlocks, type Terrain } from './terrain'

type InspectionBookmark = SkyPosition &
  ObservationControls & {
    navigation: ObservationState['navigation']
    recent: LastSighting | null
  }
type InspectionExit = 'return' | 'continue'

export function useObserver(
  canvas: Ref<HTMLCanvasElement | null>,
  startInDemo = false,
  start?: ObservationStart,
  surface?: WorkspaceSurface,
) {
  const research = surface?.guided === false
  const opening = presetObservation(startInDemo, start, research)
  const openingLandscape = opening?.landscapeId ?? 'open-sky'
  const shower = shallowRef(opening?.shower ?? geminidShower)
  provide(showerContext, shower)
  const reducedMotion = useReducedMotion()
  // Historical comparison layer, independent of permanent aurora settings.
  const aurora = shallowRef<AuroraDisplay | null>(null)
  const stars = provideStars(reducedMotion)
  const diskPreference = provideDiskPreference(invalidateView)
  const diskPresenter = createDiskPresenter()
  const stagedDisks = createDiskPresenter()
  const currentDisks = shallowRef<DiskPresentation>(noDisks)
  const diskDistance = () => (diskPreference.value === 'enhanced' ? screenDistance() : 0)
  function previewDisks(frame: Omit<DiskFrame, 'height'>, height?: number) {
    return stagedDisks.sample(
      { ...frame, height: height ?? canvas.value?.clientHeight ?? 0 },
      diskDistance(),
    )
  }
  const lunarSurface = provideLunarSurface(invalidateView)
  const galaxy = provideGalaxy(invalidateView)
  watch(stars, invalidateView)
  const view = reactive({ ...initialView })
  const camera = createCameraMotion(view, () => reducedMotion.value)
  watch(
    reducedMotion,
    (reduced) => {
      if (reduced) camera.finish()
    },
    { flush: 'sync' },
  )
  const seconds = ref(0)
  const displayUtc = ref(0)
  const playing = ref(true)
  const rate = ref(1)
  const snapshot = shallowRef<SkySnapshot | null>(null)
  // A new sky owns fresh panel drafts even if both applied seeds are unchanged.
  const observationRevision = ref(0)
  const skyAtmosphere = ref<2>()
  const lunarRevision = ref<1>()
  const opticalRevisions = () => ({
    ...(skyAtmosphere.value && { atmosphere: skyAtmosphere.value }),
    ...(lunarRevision.value && { lunarEclipses: lunarRevision.value }),
  })
  const conditions = shallowRef<Conditions>({ ...defaultConditions })
  const auroraUI: ReturnType<typeof provideAurora> = provideAurora({
    site: () => snapshot.value?.site,
    sky: () => optics.value,
    instant: () => skyTime?.bookmark().utcMs ?? snapshot.value?.utcMs ?? 0,
    blocked: (d) => obstruction.value(d),
    view,
    look(d) {
      userNavigation()
      inspection.follow = false
      view.azimuth = d.azimuthDeg
      view.altitude = d.altitudeDeg
    },
  })
  const cloudQuality = provideCloudQuality((apply, undo) => {
    stageOpening(undefined).present((renderer) => {
      apply()
      dirty = true
      clock.present(draw(renderer))
    }, undo)
  })
  const clouds: ReturnType<typeof useObservationWeather> = useObservationWeather({
    view,
    blocked: (direction) => blocked(direction),
    environment: () => optics.value,
    locate: (direction) => nav.centerDirection(direction),
    holdPlacement(held) {
      if (held) {
        userNavigation()
        clock.hold('placement', performance.now())
      } else clock.release('placement', performance.now())
      invalidateView()
    },
    editable: () =>
      !!skyTime &&
      skyAtmosphere.value === 2 &&
      !inspection.inspecting &&
      activation.value === 'idle' &&
      !installing &&
      !previewDraw &&
      !mapRequest &&
      exampleStatus.value !== 'loading' &&
      !!activeRenderer(),
    elapsedMs: () => (skyTime ? skyTime.bookmark().utcMs - skyTime.observation.epochUtcMs : 0),
    paint(apply, undo) {
      const previous = lastViewed.value
      const previousHits = hits
      stageOpening(undefined).present(
        (renderer) => {
          apply()
          sampleWeather.reset()
          hits = []
          lastViewed.value = null
          dirty = true
          clock.present(draw(renderer))
        },
        () => {
          undo()
          hits = previousHits
          lastViewed.value = previous
        },
      )
    },
  })
  // Only modeled changes affect report provenance. Never send local rendering
  // preferences or the renderer factory to a worker.
  const observing = computed(() =>
    observingConditions(
      { conditions: conditions.value, ...opticalRevisions() },
      auroraUI.science,
      clouds.field,
    ),
  )
  // Astronomy keeps its one-second cadence. A paused seek needs the exact
  // weather instant. Moving source and observer probes pass their own UTC.
  const stillUtc = ref<number>()
  const optics = computed(
    () =>
      snapshot.value &&
      environment(snapshot.value, observing.value, clouds.field ? stillUtc.value : undefined),
  )
  const terrain = shallowRef<Terrain | null>(null)
  // Identity changes on each committed mask, including at a paused UTC.
  const obstruction = computed(() => (terrain.value ? obstructionFor(terrain.value) : () => false))
  const blocked = (p: Horizontal) => obstruction.value(p)
  const marker = shallowRef<SkyPoint | null>(null)
  const entriesEnabled = ref(false)
  const allSky = ref(false)
  const example = ref<ExampleId | null>(null)
  const opportunity = shallowRef<Opportunity | null>(null)
  const watchState = ref<'idle' | 'watching' | 'finished'>('idle')
  const moonCamera = lunarCamera(
    view,
    { width: canvas.value?.clientWidth || 1280, height: canvas.value?.clientHeight || 800 },
    invalidateView,
  )
  const openingComet = ref<CometId>()
  const exampleStatus = ref<ExampleStatus>('idle')
  const exampleError = ref('')
  const scenarioOpening = shallowRef<ScenarioOpening | null>(null)
  const links = useScenarioLinks()
  let checkpoint:
    | {
        depart(): void
        configured(custom: boolean): void
        position?(): void
        unprotected(): boolean
      }
    | undefined
  const priorObservation = shallowRef<ObservationBookmark | null>(null)
  const visitOrigin = computed(() => {
    const parked = priorObservation.value
    const link = parked?.openingComet && links.origin()?.link
    return describeOrigin(parked, link ? (link.record?.name ?? link.importedTitle) : null)
  })
  let installing = false
  const seed = ref(opening?.seed ?? ENTRY_SEED)
  const minimumMg = ref(opening?.minimumMg ?? shower.value.defaults.minimumMg)
  const entryWindow = shallowRef<EntryWindow | null>(null)
  // Resolve only deliberate Watch visits and the historical research opening.
  const featuredEntry = computed(() => {
    if (!example.value && (!opening || start)) return
    const id = example.value ?? 'watch'
    if (examples[id].action === 'watch' && entryWindow.value)
      return exampleEntry(entryWindow.value.timeline, id)
  })
  const featuredFlight = computed(() =>
    featuredEntry.value ? createFlight(featuredEntry.value, shower.value) : null,
  )
  const points = shallowRef<(SkyPoint & { entry: Entry })[]>([])
  const authored = shallowRef<AuthoredSky>(emptyAuthored)
  const siteHeight = computed(() => snapshot.value?.site.elevationM ?? 0)
  const trialAir = computed(() =>
    skyAtmosphere.value ? airProfile(conditions.value.extinction, siteHeight.value) : null,
  )
  const inspection = useFlightInspection(resetExperiment, shower, authored, trialAir)
  const adjustments = computed(() => meteorControls(shower.value, inspection.enhanced))
  const drafts = provideWorkspaceDrafts(() => inspection.inspecting)
  // The whole-flight estimate belongs to the observation. Keep it across
  // inspector remounts without depending on the study cursor or camera.
  const site = computed(() => snapshot.value?.site)
  const flightAssessment = computed(() => {
    const solution = inspection.active
    const location = site.value
    if (!solution || !location || !terrain.value) return null
    return assessSolution(
      solution,
      flightObserver(location),
      environmentAtPeak(solution, location, observing.value, shower.value),
      obstruction.value,
    )
  })
  // Even an ordinary clock matching a guide's exact UTC has no pinned event.
  const pinned = shallowRef<FeaturedMeteor | null>(null)
  const featured = computed(() => {
    const target = pinned.value
    if (
      !target ||
      ((travel.natural || surface?.guided) && !travel.season) ||
      inspection.inspecting ||
      !inspection.flightsEnabled ||
      authored.value.excluded.includes(target.entry.id)
    )
      return null
    const guide = examples[target.id]
    if (
      inspection.skyModel !== guide.model ||
      (showerKey(shower.value) !== showerKey(guide.shower) &&
        !createEntryLookup(seed.value, shower.value)(target.entry)) ||
      seed.value !== guide.seed ||
      minimumMg.value > target.entry.massMg
    )
      return null
    return target
  })
  const configuration = computed<ShowerConfiguration>(() => ({
    shower: shower.value,
    seed: seed.value,
    minimumMg: minimumMg.value,
    model: inspection.skyModel,
    profile: inspection.profile,
    structure: inspection.structure,
  }))
  const history = useExperimentHistory(inspection)
  const {
    feedback: restorationFeedback,
    notify: restored,
    clearFeedback: clearRestored,
  } = useFeedback()
  watch(
    () => [
      inspection.selected?.id,
      inspection.panel,
      inspection.recoveryMode,
      inspection.trainMode,
    ],
    clearRestored,
    { flush: 'sync' },
  )
  const restoreLabel = computed(() => {
    const saved = history.last.value
    return saved && history.compatible(saved)
      ? describeExperiment(authored.value.find(saved.entry.id)?.shower ?? shower.value, saved.entry)
      : ''
  })
  const canRestore = computed(() => !!restoreLabel.value)
  let recoverySession: RecoverySession | null = null
  // A study's controls unmount when returning to Flight. Keep only that
  // study's own uncommitted text with its retained settings.
  let studyText: readonly EditorDraft[] = []
  function parkText(editor: 'train' | 'recovery', clear = false) {
    if (clear) drafts.clear('investigation', editor)
    const kept = studyDrafts(studyText, drafts('investigation')).filter(
      (d) => (d.editor === 'train' || d.editor === 'recovery') && d.editor !== editor,
    )
    studyText = clear
      ? kept
      : [...kept, ...drafts('investigation').filter((d) => d.editor === editor)]
  }
  let restoring: SavedExperiment | null = null
  function clearRestoration() {
    history.clear()
    studyText = []
    recoverySession = null
    restoring = null
  }
  const recovery = useRecovery(inspection, view, observing, optics, obstruction, (active) => {
    if (active) clock.hold('recovery', performance.now())
    else {
      clock.release('recovery', performance.now())
      invalidateView()
    }
  })
  const service = createSkyService()
  provide(skyServiceKey, service)
  const buffer = createSkyBuffer(service, invalidateView)
  const numerical = computed(() => inspection.flightsEnabled && inspection.skyModel !== 'empirical')
  const fastTrain = computed(() => inspection.trainMode && playing.value && rate.value > 1)
  const navigating = computed(
    () =>
      numerical.value &&
      !inspection.trainMode &&
      !inspection.recoveryMode &&
      playing.value &&
      rate.value > 1,
  )
  const preparation = ref<'ready' | 'waiting' | 'failed'>('ready')
  const skyFailure = ref<CalculationFailure | null>(null)
  let focusOnLoad: { entry: Entry; targetMs: number | undefined; from: View | null } | null = null
  const lastViewed = shallowRef<LastSighting | null>(null)
  // Only a reconstructed visit restores the full private editor and study
  // navigation on later swaps. Existing in-tab experiment behavior stays local.
  let reconstructed = false
  let hits: ViewedFlight[] = []
  let parked: InspectionBookmark | null = null
  const active = computed(() => entriesEnabled.value || inspection.flightsEnabled)
  let sampleEntries: ReturnType<typeof createEntryView> | null = null
  let flightView: ReturnType<typeof createFlightView> | null = null
  // Sample in world space at fractional UTC, independently of camera,
  // aperture visibility, active component and whole-second sky refresh.
  // Only the viewer controls ordinary environmental flashes. They never
  // become part of a saved sky, workspace, or the inspector's A/B settings.
  const environmentalFlashes = ref(true)
  const sampleObservation = createObservationLighting()
  const sampleWeather = weatherLight()
  const observationUtc = ref(0)
  // Camera turns and display edits reuse the paused world-space sample.
  const observationFlash = computed(() =>
    flightView && optics.value && authored.value.events.length
      ? sampleObservation(
          authored.value.events,
          observationUtc.value,
          flightView.observer,
          optics.value,
          obstruction.value,
        )
      : null,
  )
  const sampleLighting = createSceneLighting()
  const exposure = computed(() =>
    inspection.recoveryMode ? exposurePresets.instant : inspection.appearance.exposure,
  )
  const atmosphere = computed(() =>
    inspection.recoveryMode
      ? { ...inspection.appearance.illumination, mode: 'physical' as const }
      : inspection.appearance.illumination,
  )
  const landscapeMode = computed(() => inspection.appearance.surface.mode)
  const lightsTerrain = computed(() => landscapeMode.value !== 'sky')
  const flash = computed(() => {
    const solution = inspection.thermal
    const settings = atmosphere.value
    if (!solution || settings.mode === 'off' || !flightView || !optics.value) return null
    return sampleLighting(
      solution,
      inspection.utcMs,
      flightView.observer,
      optics.value,
      settings,
      exposure.value,
      inspection.selectedEmission,
      blocked,
      lightsTerrain.value,
      inspection.recoveryMode,
    )
  })
  const landscape = computed<LandscapeLight | null>(() => {
    const light = flash.value?.light
    const settings = atmosphere.value
    return light
      ? { light, mode: landscapeMode.value, gain: settings.mode === 'inspect' ? settings.gain : 1 }
      : null
  })
  // Reprojecting a paused train must not redo atmospheric transport.
  const noBeams = [] as const
  const train = computed(() => {
    const record = inspection.trainRecord
    return record && flightView
      ? sampleTrain(
          record,
          inspection.utcMs,
          inspection.trainSettings,
          flightView.observer,
          conditions.value.extinction,
          blocked,
          optics.value?.clouds?.optics.beam,
        )
      : null
  })
  let skyTime: ObservationTime | null = null
  let demo: ObservationBookmark | undefined

  const clock = new Playback(performance.now())
  function edited() {
    return (
      history.changed() || (inspection.recoveryMode ? recovery.edited : !!recoverySession?.edited)
    )
  }
  const { confirmation, resolveConfirmation, ask } = provideProtection(
    (holding) => {
      if (holding) {
        camera.finish()
        clock.hold('confirmation', performance.now())
      } else {
        clock.release('confirmation', performance.now())
        schedule()
      }
    },
    () =>
      edited() || (!!history.last.value && history.last.value.entry.id === inspection.selected?.id),
    () => restoreLabel.value,
  )
  function experimentNeedsConfirmation() {
    return edited() || canRestore.value || (natural.value && !!history.last.value)
  }
  function protectExample(commit: () => void, target: ExampleId | null = null) {
    const current = example.value
    const origin = visitOrigin.value
    if (!current || !origin || exampleStatus.value !== 'ready') return commit()
    ask(
      experimentNeedsConfirmation(),
      exampleConfirmation(current, target, origin, restoreLabel.value),
      commit,
    )
  }
  function beforeLeavingEntry(commit: () => void) {
    const saved = history.last.value
    ask(
      !!saved && edited(),
      {
        title: 'Replace the saved experiment?',
        detail:
          saved && inspection.selected
            ? 'Leaving this meteor replaces your saved ' +
              describeExperiment(shower.value, saved.entry) +
              ' with your ' +
              describeExperiment(shower.value, inspection.selected) +
              '. This observation keeps one previous edited meteor in this tab.'
            : '',
        action: 'Replace saved experiment',
      },
      commit,
    )
  }
  function cancelDeferredNavigation() {
    focusOnLoad = null
    restoring = null
  }
  // Invalidating a late search or restoration is independent of camera motion.
  function supersedeNavigation() {
    cancelDeferredNavigation()
    inspection.navigationRevision++
    if (exampleStatus.value !== 'loading') cancelAction()
  }
  function userNavigation() {
    camera.cancel()
    supersedeNavigation()
  }
  function resetExperiment() {
    clearRestored()
    if (!inspection.inspecting) return
    userNavigation()
    const time = inspection.utcMs
    playing.value = false
    recoverySession = null
    studyText = []
    trainOffset = 60_000
    inspection.loop = inspection.follow = false
    inspection.resetEmission()
    inspection.beginAppearance()
    inspection.clearTrain()
    inspection.trainZoom = false
    if (inspection.applied) inspection.loadApplied(inspection.applied)
    else inspection.resetOriginalModels()
    history.forgetCurrent()
    drafts.clear('investigation')
    seekFlight(time)
  }
  let heldDirectionAt: number | null = null
  let dirty = true
  const nav = provideCelestial({
    canvas,
    disks: () => currentDisks.value,
    prepareNextTick: () => clock.running && rate.value <= 1,
    env: optics,
    active,
    view,
    display: stars,
    obstruction,
    terrain: () => terrain.value,
    inspecting: () => inspection.inspecting,
    move(to, arrived) {
      supersedeNavigation()
      return camera.point(to, arrived)
    },
    cancelMove: camera.cancel,
    invalidate: invalidateView,
    identifyCenter() {
      if (canvas.value) pick(canvas.value.clientWidth / 2, canvas.value.clientHeight / 2)
    },
  })
  const relationship = provideRadiantStudy({
    canvas,
    env: optics,
    figure: () => nav.showerPoints,
    view,
    inspection,
    pause: seekFlight,
    invalidate: invalidateView,
  })
  let parkedNavigation: (SavedNavigation & { restoreDrafts?: () => void }) | undefined
  const horizons = createTerrainLoader()
  const deferred = useDeferredHorizon(
    horizons,
    (mask) => (terrain.value = mask),
    (active) => {
      if (active) {
        camera.finish()
        clock.hold('horizon', performance.now())
      } else {
        clock.release('horizon', performance.now())
        invalidateView()
      }
    },
  )

  const place = shallowRef<Place>({ name: '', zone: 'UTC' })
  const natural = ref(false)
  function siteContext(observation: ObservationBookmark['observation']) {
    checkedMinute = NaN
    const saved = observation?.exploration
    natural.value = saved?.activity === 'seasonal'
    place.value = saved
      ? { name: saved.name, zone: saved.zone }
      : observation
        ? placeForSite(observation.site)
        : { name: '', zone: 'UTC' }
  }
  const editor = createTravelEditor(beginTravel, invalidateView)
  const travel = {
    get initial() {
      return editor.ui.initial
    },
    get editor() {
      return editor.ui.editor
    },
    get busy() {
      return editor.ui.busy
    },
    get error() {
      return editor.ui.error
    },
    get destination() {
      return editor.ui.destination
    },
    get place() {
      return place.value
    },
    get utcMs() {
      return snapshot.value ? displayUtc.value : 0
    },
    get natural() {
      return natural.value
    },
    get season(): 'Geminids' | 'Perseids' | null {
      const current = snapshot.value
      if (!current) return null
      const season = activeStream(current.solarLongitudeJ2000Deg)
      return season && season.id === shower.value.id
        ? season.id === 'PER'
          ? 'Perseids'
          : 'Geminids'
        : null
    },
    open: editor.ui.open,
    preview: editor.ui.preview,
    keep: editor.ui.keep,
    cancel: editor.ui.cancel,
  }

  function beginTravel() {
    if (
      !skyTime ||
      inspection.inspecting ||
      clouds.editing ||
      previewDraw ||
      composing ||
      !terrain.value ||
      mapRequest ||
      confirmation.value ||
      workspacePending
    )
      return
    const captured = captureScenario(null)
    if (!captured.ok) return
    const origin = skyTime
    const held = camera.pause()
    supersedeNavigation()
    clock.hold('travel', performance.now())
    const site = origin.observation.site
    const revision = observationRevision.value
    return {
      initial: { site, place: place.value, utcMs: origin.bookmark().utcMs },
      source: captured.scenario,
      terrain: terrain.value,
      authored: authored.value,
      view: { ...view },
      paint: paintTravel,
      present(paint: Parameters<typeof presentOpening>[1]) {
        if (revision !== observationRevision.value || skyTime !== origin)
          throw Error('Observation changed')
        presentOpening(undefined, paint)
      },
      commit: commitTravel,
      close(resumeTurn: boolean) {
        if (resumeTurn) held?.()
        else camera.cancel()
        clock.release('travel', performance.now())
        invalidateView()
      },
    }
  }

  function paintTravel(
    frame: TravelFrame['frame'],
    renderer: Parameters<TravelFrame['frame']['paint']>[0],
  ) {
    frame.paint(
      renderer,
      stars.twinkling,
      scenery.grassMotion,
      environmentalFlashes.value,
      auroraUI.display ?? aurora.value,
      undefined,
      previewDisks,
    )
  }

  function rebindStream(next: typeof shower.value, cut: number) {
    const { skyModel, profile, structure } = inspection
    const previous = installing
    installing = true
    try {
      shower.value = next
      minimumMg.value = cut
      inspection.skyModel = skyModel
      inspection.profile = profile
      inspection.structure = structure
    } finally {
      installing = previous
    }
  }

  function commitTravel({ frame, config, coverage, goToNow }: TravelFrame) {
    const saved = frame.controls
    if (!saved.observation || !skyTime) return
    // Keep the parked return path. A deliberate time or location change
    // leaves the calculated route, whose cues and Watch belong to one site.
    interruptWatch()
    moonCamera.following.value = false
    opportunity.value = null
    const relocated = !sameSettings(skyTime.observation.site, saved.observation.site)
    if (relocated) {
      pinned.value = null
      clouds.relocate(saved.observation)
      sampleWeather.reset()
    }
    // Apply only the new position. Keep the original anchor, visit, library
    // association, display settings, camera and private editor state.
    const now = performance.now()
    skyTime = new ObservationTime(clock, saved, now)
    if (goToNow) {
      playing.value = true
      rate.value = 1
      clock.setTransport(true, 1, now)
    }
    siteContext(saved.observation)
    inspection.dismiss()
    inspection.navigationRevision++
    hits = []
    lastViewed.value = null
    rebindStream(saved.shower, saved.minimumMg)
    configureSky()
    buffer.reset()
    if (coverage) buffer.install(coverage, config)
    resumeClock(now)
    entryWindow.value = frame.window
    sampleEntries = frame.sampleEntries
    flightView = frame.flightView
    points.value = []
    marker.value = null
    snapshot.value = frame.snapshot
    displayUtc.value = saved.utcMs
    stillUtc.value = saved.utcMs
    seconds.value = frame.tick
    // Opening or closing travel is not a workspace replacement. In particular,
    // keep folded controls and any parked editor drafts mounted.
    if (relocated) thumbnails.clear()
    // A temporary visit owns no personal site edit until it is named.
    // Traveling within it must not claim the parked sky's unnamed checkpoint.
    const changedLocation =
      (relocated || !sameSettings(editor.ui.initial?.place, place.value)) &&
      !links.current.value.temporary
    if (changedLocation && editor.ui.editor === 'location' && !research && !priorObservation.value)
      rememberSite({ site: saved.observation.site, place: place.value })
    checkpoint?.configured(changedLocation)
  }

  const {
    ready,
    schedule,
    flushFrame,
    activeRenderer,
    graphics,
    graphicsPhase,
    retryGraphics,
    canvasKey,
    maxTextureSize,
    publishLandscape,
    presentOpening,
    stageOpening,
  } = useSkyLifecycle(canvas, clock, {
    openingLandscape,
    openingTerrain: startInDemo ? null : horizons.load,
    landscapeReady(assets) {
      scenery.installed(assets)
    },
    firstFrame(sky) {
      terrain.value = sky.assets.landscape.mask
      recovery.catalog = sky.catalog
      nav.attach(sky.catalog)
      if (!startInDemo) {
        if (!terrain.value) throw new GraphicsError('horizon')
        installObservation(opening ?? startupObservation())
        links.start(underlyingSky())
        if (opening && !start) pinned.value = featuredMeteor(null, featuredFlight.value)
      }
      draw(sky)
    },
    invalidate: invalidateView,
    draw,
    suspend(graphicsLost) {
      camera.finish()
      galaxy.interrupt(graphicsLost)
      if (graphicsLost) {
        if (travel.editor) travel.cancel()
        clouds.cancel()
        authoring.interrupt()
        cancelMap()
        graphicsInterrupted()
        deferred.interrupt()
        scenery.interrupt()
        lunarSurface.interrupt()
      }
      if (graphicsLost && exampleStatus.value !== 'loading') cancelDeferredNavigation()
    },
  })

  const scenery = provideLandscape(
    {
      initialId: openingLandscape,
      view,
      reducedMotion: () => reducedMotion.value,
      terrain: () => terrain.value,
      meteor: () =>
        inspection.inspecting && !inspection.recoveryMode && !inspection.trainMode
          ? inspection.reading
          : null,
      aim(azimuth) {
        userNavigation()
        inspection.follow = false
        view.azimuth = wrap(azimuth)
      },
      maxSize: () => maxTextureSize() ?? 4096,
      hold(active) {
        if (active) {
          camera.finish()
          supersedeNavigation()
          clock.hold('landscape', performance.now())
        } else {
          clock.release('landscape', performance.now())
          invalidateView()
        }
      },
      apply(assets, mask) {
        publishLandscape(assets)
        // Replacing display pixels alone leaves every sighting, search,
        // observer history and camera tracking target intact.
        if (!mask) return invalidateView()
        terrain.value = mask
        hits = []
        lastViewed.value = null
        inspection.navigationRevision++
        heldDirectionAt = inspection.inspecting ? inspection.utcMs : null
        // A setup or navigation commit installs its own sky and terrain together.
        if (scenery.intent === 'live') configureSky()
        dirty = true
      },
    },
    horizons,
  )
  // A paused sky with the meteor layers off otherwise reuses the current
  // pixels when the rate changes. Update its fast-forward attenuation too.
  watch(
    [() => scenery.grassMotion, () => (stars.twinkling || scenery.grassMotion ? rate.value : null)],
    invalidateView,
  )
  // The guided calculation can finish before its inspector module loads.
  let workspacePending = false
  let guidedWorkspacePending = false
  function holdWorkspace(active: boolean, from?: WorkspaceRequest['from']) {
    workspacePending = active
    guidedWorkspacePending = active && from === 'guided'
    if (active) clock.hold('workspace', performance.now())
    else {
      clock.release('workspace', performance.now())
      schedule()
    }
  }

  // Controls can hand off to another surface before the first one closes.
  // Opening a view control must not consume an in-progress camera return.
  let continueTurn: (() => void) | undefined
  let composing = false
  let inExplore = false
  let previewDraw: (() => void) | undefined
  // A preview can borrow the surface and the existing decoded assets. Never
  // install the candidate as an observation or hand it the live clock.
  const thumbnails = eventFrames(canvas, invalidateView)
  function previewResources() {
    const renderer = activeRenderer()
    if (
      !renderer ||
      !terrain.value ||
      !skyTime ||
      scenery.pending ||
      (!composing && !inExplore) ||
      (inspection.inspecting && !inspection.replayOnly)
    )
      throw Error('The sky is not ready to preview.')
    return {
      terrain: terrain.value,
      landscapeId: scenery.id,
      quality: scenery.quality,
      limit: maxTextureSize() ?? 4096,
      loadTerrain: horizons.load,
      previous: authored.value,
      renderer,
      invalidate: invalidateView,
      prepareSurvey: (enabled: boolean) =>
        galaxy.prepare(renderer, performance.now(), enabled, false, reducedMotion.value),
      surveyPresented: galaxy.presented,
      moon: lunarSurface.frame,
      previewDisks,
      setFrame(frame?: () => void) {
        previewDraw = frame
        invalidateView()
      },
    }
  }
  let inLibrary = false
  function holdControls(
    reason:
      'authoring' | 'settings' | 'explore' | 'camera' | 'graphZoom' | 'library' | 'composition',
    active: boolean,
  ) {
    if (reason === 'composition') composing = active
    if (reason === 'explore') inExplore = active
    if (reason === 'library') inLibrary = active
    if (active) {
      if (reason === 'settings') camera.finish()
      if (reason === 'explore' || reason === 'composition' || reason === 'library')
        continueTurn ??= camera.pause()
      clock.hold(reason, performance.now())
    } else {
      if (!inExplore && !composing && !inLibrary) {
        continueTurn?.()
        continueTurn = undefined
      }
      clock.release(reason, performance.now())
      invalidateView()
    }
  }

  function prepareTerrain(next: () => void) {
    if (terrain.value) return true
    void deferred.prepare(scenery.id, next)
    return false
  }

  function invalidateView() {
    dirty = true
    schedule()
  }

  // Keep the physical flight clock at full precision. The static sky is
  // reoriented in whole-second steps and the entry readout refreshes at 10 Hz.
  function sampleMap(time: number, force = false) {
    if (!skyTime) return
    const utcMs = skyTime.utc(time)
    stillUtc.value = clock.running ? undefined : utcMs
    const tick = astronomyTick(skyTime.observation.epochUtcMs, utcMs, lunarRevision.value)
    // The civil clock can show the exact paused or newly presented instant.
    // Keep its ordinary playback updates at the sky's one-second cadence.
    if (force || !clock.running || tick !== seconds.value || !snapshot.value)
      displayUtc.value = utcMs
    if (force || tick !== seconds.value || !snapshot.value) {
      seconds.value = tick
      const sky = observeAt(skyTime.observation, tick, shower.value)
      snapshot.value = active.value ? streamSky(sky, shower.value) : sky
      dirty = true
    }
    const item = opportunity.value
    if (item?.eclipse && moonCamera.following.value && !inspection.inspecting && optics.value) {
      if (moonCamera.sample(item, optics.value, utcMs, rate.value <= 1)) dirty = true
    }
    const previous = entryWindow.value
    if (
      sampleEntries &&
      !inspection.trainMode &&
      !inspection.recoveryMode &&
      (force ||
        !previous ||
        !playing.value ||
        Math.floor(utcMs / 100) !== Math.floor(previous.utcMs / 100))
    ) {
      entryWindow.value = sampleEntries(
        Math.floor(utcMs),
        snapshot.value.solarLongitudeJ2000Deg,
        minimumMg.value,
        firstInstant,
      )
    }
    if (inspection.inspecting && flightView) {
      inspection.utcMs = utcMs
      const reading = inspection.subject
        ? flightView.observer.measureSolution(inspection.subject, utcMs)
        : null
      inspection.reading = reading
      inspection.trainSample = train.value
      inspection.flashField = flash.value?.combined ?? flash.value?.field ?? null
      inspection.flashActive = !!flash.value
      if (inspection.recoveryMode) recovery.beams = flash.value?.beams ?? noBeams
      if (heldDirectionAt !== utcMs) heldDirectionAt = null
      if (inspection.follow && heldDirectionAt === null) {
        const target = trackingDirection()
        if (target) {
          view.azimuth = target.azimuthDeg
          view.altitude = Math.max(0, target.altitudeDeg)
        }
        dirty = true
      }
    }
  }

  function configureSky() {
    service.configure(
      skyTime && terrain.value && inspection.flightsEnabled
        ? {
            site: skyTime.observation.site,
            ...configuration.value,
            excluded: authored.value.excluded,
            terrain: terrain.value,
          }
        : null,
      authored.value,
    )
  }
  // Keep fast playback and direct seeks on the same UTC-indexed stream.
  // Revisit the binding only when leaving the current UTC minute.
  let checkedMinute = NaN
  function bindSeason(utc: number) {
    if (!natural.value || inspection.inspecting) return
    const minute = Math.floor(utc / 60000)
    if (minute === checkedMinute) return
    checkedMinute = minute
    const next = streamForWindow(minute * 60000)
    if (next.id === shower.value.id) return
    rebindStream(
      withMeteorControls(next, shower.value.meteorControls),
      massForStream(shower.value, next, minimumMg.value),
    )
    buffer.reset()
    hits = []
    lastViewed.value = null
    inspection.navigationRevision++
    resetQueries()
  }

  function resetQueries() {
    configureSky()
    resumeClock(performance.now())
    entryWindow.value = null
    points.value = []
    sampleEntries =
      skyTime && active.value
        ? createEntryView(
            skyTime.observation.site,
            skyTime.observation.epochUtcMs,
            seed.value,
            !numerical.value,
            shower.value,
            authored.value,
          )
        : null
    flightView =
      skyTime && inspection.flightsEnabled
        ? createFlightView(skyTime.observation.site, seed.value, shower.value)
        : null
    snapshot.value = null
  }
  function refreshLayers() {
    resetQueries()
    if (skyTime) sampleMap(clock.seconds(performance.now()), true)
    invalidateView()
  }

  // Hold the wall-clock anchor during a missing interval. Waiting for a worker
  // must never advance the requested UTC, including after a seek while playing.
  function resumeClock(now: number) {
    skyFailure.value = null
    preparation.value = 'ready'
    clock.release('numerical', now)
  }
  function retrySky() {
    const stalled = buffer.timing.value === 'stalled'
    buffer.retry()
    if (stalled) service.restart()
    invalidateView()
  }

  function draw(renderer: Awaited<ReturnType<typeof createRenderer>>): number {
    try {
      return drawSky(renderer)
    } catch (cause) {
      if (!clouds.previewing || (cause instanceof GraphicsError && cause.issue === 'lost'))
        throw cause
      clouds.previewFailed()
      dirty = true
      return drawSky(renderer)
    }
  }
  function drawSky(renderer: Awaited<ReturnType<typeof createRenderer>>) {
    if (previewDraw) {
      previewDraw()
      return clock.presentedSeconds
    }
    if (editor.draw(renderer)) return clock.presentedSeconds
    const now = performance.now()
    let time = clock.seconds(now)
    if (skyTime && !inspection.inspecting) {
      let utc = skyTime.utc(time)
      const item = opportunity.value
      const end = item?.playback?.endUtcMs
      if (item?.eclipse && watchState.value === 'watching' && clock.running) {
        const paced = pacedUtc(item, skyTime.bookmark().utcMs, utc)
        const speed = eclipseRate(item, paced)
        if (paced !== utc || speed !== rate.value) {
          time = skyTime.seek(paced, now)
          utc = paced
          rate.value = speed
          clock.setTransport(true, speed, now)
        }
      }
      if (watchState.value === 'watching' && end !== undefined && utc >= end) {
        // Even a delayed frame lands on the actual end before resuming at 1×.
        time = skyTime.seek(end, now)
        utc = end
        watchState.value = 'finished'
        rate.value = 1
        clock.setTransport(true, 1, now)
      }
      if (utc > lastInstant && playing.value && skyTime.bookmark().utcMs <= lastInstant) {
        time = skyTime.seek(lastInstant, now)
        playing.value = false
        clock.setTransport(false, rate.value, now)
      }
      bindSeason(skyTime.utc(time))
    }
    if (skyTime && inspection.inspecting && playing.value) {
      const utcMs = skyTime.utc(time)
      const cursor = inspection.cursor(utcMs)
      if (cursor.utcMs !== utcMs || cursor.finished) {
        time = skyTime.seek(cursor.utcMs, now)
        if (cursor.finished) {
          clock.setTransport(false, rate.value, now)
          playing.value = false
        }
      }
    }

    let motions: readonly MotionSolution[] | null = null
    if (
      skyTime &&
      numerical.value &&
      !navigating.value &&
      !fastTrain.value &&
      !inspection.recoveryMode
    ) {
      motions = buffer.read(skyTime.utc(time), minimumMg.value, playing.value)
      if (!motions) {
        clock.hold('numerical', now)
        skyFailure.value = buffer.failed() ? buffer.issue() : null
        preparation.value = skyFailure.value ? 'failed' : 'waiting'
      } else resumeClock(now)
    } else resumeClock(now)

    const previous = entryWindow.value
    if (skyTime) sampleMap(time)
    else seconds.value = Math.floor(time)
    // Only the visual pass borrows uncommitted weather. Report workers,
    // identity, observation captures and checkpoints see the applied sky.
    const display = clouds.displayField
    if (
      thumbnails.needed &&
      skyTime &&
      terrain.value &&
      !inspection.inspecting &&
      !clock.running &&
      preparation.value === 'ready' &&
      !installing &&
      activation.value === 'idle' &&
      !clouds.editing &&
      !scenery.pending
    ) {
      const terrainNow = terrain.value
      thumbnails.sample(
        authored.value,
        skyTime.observation.site,
        terrainNow,
        (instant, view, rect) => {
          const source = captureScenario()
          if (!source.ok) throw new Error('Observation unavailable')
          const result = resolveScenario(source.scenario)
          if (!result.ok) throw new Error('Observation changed')
          const layers = openingLayers(result, terrainNow, authored.value, clouds.field)
          dirty = true
          layers.paint(
            renderer,
            false,
            false,
            environmentalFlashes.value,
            auroraUI.display ?? aurora.value,
            { instant, view, rect, playing: false, rate: 1, motions: [], thumbnail: true },
          )
        },
      )
    }
    renderer.setWeather(skyTime ? display : null, cloudQuality)
    const displayOptics =
      clouds.previewing && optics.value
        ? cloudEnvironment(optics.value, display, skyTime?.utc(time))
        : optics.value
    const surveyEnabled = !!skyTime && stars.milkyWay
    // An interrupted or hidden observation may still be held for this first
    // draw. Use the intended transport to protect the resumed crossing too.
    const protect =
      !!skyTime &&
      galaxy.status.value === 'loading' &&
      playing.value &&
      inspection.flightsEnabled &&
      !inspection.inspecting &&
      !!featuredFlight.value &&
      protectsCrossing(featuredFlight.value, skyTime.utc(time), rate.value, galaxy.remainingMs)
    const surveyChanged = galaxy.prepare(renderer, now, surveyEnabled, protect, reducedMotion.value)
    const updateDisks = dirty || diskPresenter.moving
    const displayView = clouds.aim?.view ?? view
    const preview = relationship.active
      ? null
      : opportunity.value?.eclipse && !inspection.inspecting && !clouds.aim
        ? moonCamera.rect()
        : inspection.preview
    if (dirty) {
      renderer.setView(displayView, snapshot.value, displayOptics, preview, terrain.value)
      lunarSurface.frame(optics.value, renderer)
      const surface = canvas.value
      if (surface && inspection.inspecting) {
        inspection.viewportHeight = preview?.height ?? surface.clientHeight
        inspection.resolutionScale = surface.width / Math.max(1, surface.clientWidth)
      }
    }
    if (updateDisks) {
      const distance = diskDistance()
      currentDisks.value =
        displayOptics && skyTime
          ? diskPresenter.sample(
              {
                env: displayOptics,
                terrain: terrain.value,
                planets: stars.planets,
                fov: displayView.fov,
                height: preview?.height ?? canvas.value?.clientHeight ?? 0,
              },
              distance,
              distance && !inspection.inspecting ? nav.selectedDirection() : null,
              now,
              reducedMotion.value,
            )
          : noDisks
      renderer.setDiskPresentation(currentDisks.value)
    }
    if (skyTime) {
      renderer.setSceneTime(
        skyTime.utc(time),
        rate.value,
        stars,
        scenery.grassMotion,
        auroraUI.display ?? aurora.value,
        playing.value,
      )
      const radiant = snapshot.value?.radiant
      if (radiant && !blocked(radiant)) {
        const point = renderer.project(radiant, true)
        if (marker.value?.x !== point?.x || marker.value?.y !== point?.y) marker.value = point
      } else marker.value = null
    } else {
      marker.value = null
    }
    if (skyTime && entryWindow.value && (dirty || previous !== entryWindow.value)) {
      const projected = []
      if (entriesEnabled.value && !inspection.inspecting) {
        for (const entry of entryWindow.value.recent) {
          const direction = directionOf(entry, skyTime.observation.site)
          const point = blocked(direction) ? null : renderer.project(direction)
          if (point) projected.push({ ...point, entry })
        }
      }
      points.value = projected
    }

    if (skyTime && flightView) {
      const utcMs = skyTime.utc(time)
      const generated =
        numerical.value || fastTrain.value || inspection.recoveryMode || !inspection.flightsEnabled
          ? {
              flights: motions ?? [],
              observer: flightView.observer,
              utcMs,
              enhanced: inspection.enhanced,
            }
          : flightView.sample(utcMs, minimumMg.value, inspection.enhanced)
      const suspended =
        !inspection.flightsEnabled || inspection.recoveryMode || (playing.value && rate.value > 1)
      const light = {
        ...generated,
        flights: composeFlights(authored.value, generated.flights, utcMs, suspended),
      }
      const illuminate = !inspection.inspecting && !suspended && environmentalFlashes.value
      const configured = !!clouds.saved || clouds.previewing
      if (illuminate && !configured && authored.value.events.length) observationUtc.value = utcMs
      const lighting = illuminate && !configured ? observationFlash.value : null
      const project = renderer.project
      const selected = inspection.active
      if (inspection.inspecting) {
        if (terrain.value) {
          const mask = terrain.value
          if (inspection.recoveryMode) {
            const target = recovery.readings?.target
            recovery.targetPoint =
              target && !target.blocked ? project(target.direction, target.hip !== null) : null
            if (dirty) {
              recovery.gazePoint = project(recovery.settings.gaze)
              recovery.ring = recovery.showGaze ? gazeField(recovery.settings.gaze, project) : ''
            }
          }
          const reading = inspection.reading
          if (dirty) {
            const probe = inspection.flashProbe
            inspection.flashPoint = probe && !blocked(probe) ? project(probe) : null
          }
          inspection.head =
            reading && !reading.occluded && !terrainBlocks(mask, reading) ? project(reading) : null
          if (inspection.showComponents && inspection.paths) {
            const system = selected?.system
            inspection.componentPoints = system
              ? system.branches.flatMap((branch) => {
                  const motion = branch.sampleMotion(utcMs)
                  if (!motion?.intensity) return []
                  const { enu, occluded } = light.observer.direction(motion.position)
                  const dir = enuToHorizontal(enu)
                  const point = occluded || blocked(dir) ? null : project(dir)
                  return point
                    ? [{ ...point, id: branch.id, name: branchName(branch, system) }]
                    : []
                })
              : []
          }
          if (dirty && inspection.paths && !(inspection.showComponents && selected?.system)) {
            const guide =
              inspection.compare && !inspection.trainMode
                ? longestTrack(inspection.solutions)
                : selected
            inspection.guides = guide
              ? [solutionPath(guide, light.observer, project, mask, view.fov)]
              : []
            inspection.peakPoints = inspection.trainMode
              ? []
              : inspection.graphSolutions.flatMap((solution) => {
                  if (!solution.light.peak) return []
                  const dir = flightDirection(solution, light.observer, solution.peakMs, (d) =>
                    terrainBlocks(mask, d),
                  )
                  const point = dir && !terrainBlocks(mask, dir) && project(dir)
                  return point ? [{ ...point, model: solution.model, utcMs: solution.peakMs }] : []
                })
          }
        }
      } else {
        if (inspection.paths)
          inspection.guides = light.flights.map((f) =>
            projectGuide(
              f,
              light.observer,
              (dir) => (blocked(dir) ? null : project(dir)),
              false,
              view.fov,
            ),
          )
        if (!clouds.editing && !travel.editor) {
          hits = viewedFlights(
            light.flights,
            light.observer,
            project,
            terrain.value!,
            optics.value!,
            utcMs,
          )
          const hit = hits[0]
          if (
            hit &&
            (lastViewed.value?.flight.entry.id !== hit.flight.entry.id ||
              lastViewed.value.mag === undefined ||
              hit.mag < lastViewed.value.mag)
          )
            lastViewed.value = hit
        }
      }
      nav.render(
        renderer,
        inspection.inspecting || !canvas.value
          ? []
          : hits.map((p) => ({
              x: (p.x * canvas.value!.clientWidth) / 100,
              y: (p.y * canvas.value!.clientHeight) / 100,
            })),
        relationship.trace,
      )
      const frame = {
        ...light,
        displayGain: adjustments.value.brightness,
        // A pending or failed trial has no valid foreground. Suppress the
        // corresponding original as well, so it cannot pass for that trial.
        flights:
          inspection.inspecting && !selected
            ? light.flights.filter((flight) => flight.entry.id !== inspection.selected?.id)
            : light.flights,
        selected,
        emission: inspection.skyEmission,
        emissionFor: inspection.skyEmissionFor,
        eventEmission: (id: string) => authored.value.find(id)?.emission,
        eventOptics: (id: string) => authored.value.find(id)?.definition.appearance,
        selectedEmission: inspection.selectedEmission,
        appearance: inspection.inspecting ? inspection.appearance : inspection.skyAppearance,
        blocked: obstruction.value,
      }
      const combined =
        illuminate && configured && displayOptics ? sampleWeather(frame, displayOptics) : null
      renderer.render(
        [],
        frame,
        inspection.trainSample,
        inspection.inspecting
          ? (flash.value?.field ?? null)
          : (combined?.field ?? lighting?.field ?? null),
        inspection.inspecting
          ? landscape.value
          : (combined?.landscape ?? lighting?.landscape ?? null),
        recovery.preview,
        inspection.inspecting ? (flash.value?.cloud ?? null) : (combined?.cloud ?? null),
      )
    } else if (!skyTime || updateDisks || clock.running || surveyChanged) {
      nav.render(renderer, [], null)
      renderer.render(skyTime ? [] : sampleMeteors(time))
    }
    if (exampleStatus.value === 'loading' && !pendingAction && !winterRequest) {
      if (preparation.value === 'failed') failExample('The example sky could not be calculated.')
      else if (preparation.value === 'ready') {
        history.begin()
        exampleStatus.value = 'ready'
      }
    }
    dirty = false
    const blending = galaxy.presented(surveyEnabled, surveyChanged)
    if (clock.running || blending || (skyTime && diskPresenter.moving)) schedule()
    return time
  }

  function skip(delta: number) {
    interruptWatch()
    if (inspection.inspecting) {
      seekFlight(inspection.utcMs + delta)
      return
    }
    inspection.navigationRevision++
    inspection.dismiss()
    lastViewed.value = null
    hits = []
    const now = performance.now()
    if (skyTime) {
      skyTime.skip(delta, now)
      bindSeason(skyTime.utc(clock.seconds(now)))
      sampleMap(clock.seconds(now), true)
    } else clock.seek(clock.seconds(now) + delta, now)
    schedule()
    checkpoint?.position?.()
  }

  function watchAgain(target = featured.value) {
    if (!skyTime || !target || target !== featured.value) return false
    // Seek within this observation. Installing a new one would retire drafts,
    // the saved experiment and the original sky behind a guided visit.
    camera.cancel()
    nav.restore()
    inspection.dismiss()
    hits = []
    lastViewed.value = null
    Object.assign(view, examples[target.id].view)
    rate.value = 1
    seek(Math.max(skyTime.observation.epochUtcMs, target.onsetMs - 3000), true)
    return true
  }

  function applyOpening(opening: ScenarioOpening) {
    if (!skyTime || inspection.inspecting) return false
    const result = captureScenario(opening)
    if (!result.ok) return false
    const link = links.current.value
    scenarioOpening.value = result.scenario.opening
    const saved = link.record?.scenario ?? link.baseline
    link.openingEdited = !saved || !sameSettings(saved.opening, result.scenario.opening)
    checkpoint?.configured(true)
    return true
  }

  function replayOpening() {
    const opening = scenarioOpening.value
    if (!skyTime || !opening || inspection.inspecting || !captureScenario().ok) return false
    camera.cancel()
    nav.restore()
    inspection.dismiss()
    hits = []
    lastViewed.value = null
    Object.assign(view, opening.view)
    rate.value = opening.rate
    seek(resolveTime(skyTime.observation.epochUtcMs, opening.time), true)
    return true
  }

  function inspectFeatured(target = featured.value) {
    if (!skyTime || !target || target !== featured.value) return false
    inspectEntry(target.entry, true, target.peakMs)
    // A Featured replay seeks the best received light at this site. Direct
    // selection and Last meteor keep the instant actually witnessed.
    if (inspection.replayOnly && inspection.active?.entry.id === target.entry.id) {
      const best = flightAssessment.value
      if (best && Number.isFinite(best.receivedMag)) seekFlight(best.receivedMs)
    }
    return true
  }

  function seekFlight(utcMs: number, play = false) {
    if (play && inspection.activeBlocked) return
    if (inspection.inspecting) utcMs = Math.min(inspection.stop, Math.max(inspection.start, utcMs))
    seek(utcMs, play)
  }

  function seek(utcMs: number, play: boolean) {
    cancelDeferredNavigation()
    inspection.navigationRevision++
    if (!skyTime) return
    const now = performance.now()
    playing.value = play
    clock.setTransport(play, rate.value, now)
    skyTime.seek(utcMs, now)
    bindSeason(utcMs)
    sampleMap(clock.seconds(now), true)
    invalidateView()
    if (!inspection.inspecting) checkpoint?.position?.()
  }

  function flightEditor(): FlightEditor {
    return surface?.flightEditor() ?? { metric: 'power', graphRange: null, folded: false }
  }

  function investigation(landscapeId = scenery.id): CapturedInvestigation | null {
    if (!inspection.inspecting) return null
    const saved = flightBookmark
    const flight = history.capture({
      ...(saved?.editor ?? flightEditor()),
      utcMs: saved?.utcMs ?? inspection.utcMs,
      view: saved?.view ?? view,
      rate: saved?.rate ?? rate.value,
      paths: saved?.paths ?? inspection.paths,
      showComponents: saved?.components ?? inspection.showComponents,
      follow: saved?.follow ?? inspection.follow,
      loop: saved?.loop ?? inspection.loop,
      panel: saved ? saved.panel : inspection.panel,
      landscapeId,
      conditions: conditions.value,
    })
    if (!flight) return null
    const studies = captureStudies(
      inspection,
      recovery,
      view,
      rate.value,
      recoverySession,
      trainOffset,
    )
    const parkedDrafts = studyText.filter((d) =>
      d.editor === 'train'
        ? !!studies.train && !inspection.trainMode
        : !!studies.recovery && !inspection.recoveryMode,
    )
    return {
      flight,
      ...studies,
      drafts: studyDrafts([...(saved?.drafts ?? []), ...parkedDrafts], drafts('investigation')),
    }
  }

  function rememberExperiment(landscapeId = scenery.id) {
    if (!inspection.inspecting) return
    if (inspection.recoveryMode) recoverySession = recovery.save(rate.value)
    if (inspection.trainMode) trainOffset = inspection.utcMs - inspection.thermal!.endMs
    const current = history.changed() || recoverySession?.edited ? investigation(landscapeId) : null
    history.remember(
      flightBookmark?.utcMs ?? inspection.utcMs,
      flightBookmark?.view ?? view,
      recoverySession,
      trainOffset,
      current && retainInvestigation(current),
    )
  }

  function restoreExperiment() {
    const saved = history.last.value
    if (!saved || !skyTime || !history.compatible(saved)) return
    const target = reconstructed && saved.investigation?.flight
    const source = scenery.id
    const visit = () => {
      if (saved === history.last.value) inspectEntry(saved.entry, true, saved.utcMs, saved, source)
    }
    if (target && target.landscapeId !== source) scenery.navigate(target.landscapeId, visit)
    else visit()
  }

  function inspectEntry(
    entry: Entry,
    asFlight = inspection.flightsEnabled,
    targetMs?: number,
    saved?: SavedExperiment,
    sourceLandscape = scenery.id,
  ) {
    if (activation.value !== 'idle') return
    const identity = showerKey(shower.value)
    const authoredEvent = authored.value.find(entry.id)
    const visit = () => {
      if (
        identity !== showerKey(shower.value) ||
        authored.value.excluded.includes(entry.id) ||
        authored.value.find(entry.id) !== authoredEvent ||
        (!authoredEvent &&
          (entry.draws ||
            entry.showerId !== shower.value.id ||
            entry.showerVersion !== shower.value.version)) ||
        (saved && !history.compatible(saved))
      )
        return
      visitEntry(
        authoredEvent ? (asFlight ? authoredEvent.incident : authoredEvent.entry) : entry,
        asFlight,
        targetMs,
        saved,
        sourceLandscape,
      )
    }
    // Restore swaps the two records. Neither edit is lost.
    if (saved || !inspection.inspecting) visit()
    else beforeLeavingEntry(visit)
  }
  function visitEntry(
    entry: Entry,
    asFlight = inspection.flightsEnabled,
    targetMs?: number,
    saved?: SavedExperiment,
    sourceLandscape = scenery.id,
  ) {
    if (!skyTime) return
    cancelAction()
    camera.finish()
    const from = asFlight && !parked && playing.value ? { ...view } : null
    if (asFlight && !parked) {
      parked = {
        ...observationControls(),
        landscapeId: sourceLandscape,
        ...skyTime.bookmark(),
        navigation: observationNavigation(),
        recent: lastViewed.value,
      }
      rate.value = 0.1
      view.fov = 30
      inspection.paths = !surface?.guided || !!saved
    }
    focusOnLoad = null
    rememberExperiment(sourceLandscape)
    const text = saved?.investigation?.drafts ?? []
    // In-tab swaps still discard invalid trial text. Only a reconstructed
    // investigation carries pending fields into its next editor.
    studyText = reconstructed
      ? []
      : text.filter((d) => d.editor === 'train' || d.editor === 'recovery')
    drafts.restore('investigation', reconstructed ? text : [])
    if (reconstructed && saved) inspection.editorRevision++
    recoverySession = null
    restoring = null
    trainOffset = 60_000
    inspection.replayOnly = !!surface?.guided && !saved && asFlight
    if (saved) {
      history.apply(saved)
      if (reconstructed && saved.investigation) {
        const { flight, train } = saved.investigation
        rate.value = flight.rate
        conditions.value = flight.conditions
        inspection.trainReopen = !!train
        if (sourceLandscape !== scenery.id) configureSky()
      }
    } else {
      inspection.select(entry, asFlight)
      history.begin()
    }
    restoreNeighbors(entry)
    if (saved) {
      inspection.follow = inspection.loop = false
      recoverySession = saved.recovery
      trainOffset = saved.trainOffsetMs
      restoring = saved
      // Do not clamp to a shorter reference trajectory while the trial solves.
      playing.value = false
      const now = performance.now()
      clock.setTransport(false, rate.value, now)
      skyTime.seek(saved.utcMs, now)
      sampleMap(clock.seconds(now), true)
      invalidateView()
      finishRestoration()
      return
    }
    if (asFlight && !inspection.active && inspection.pending.length) {
      // A later numerical sighting may be outside the empirical interval.
      // Do not clamp or recenter against a different solution while loading.
      focusOnLoad = { entry, targetMs, from }
      const now = performance.now()
      playing.value = false
      clock.setTransport(false, rate.value, now)
      skyTime.seek(targetMs ?? entry.utcMs, now)
      sampleMap(clock.seconds(now), true)
      invalidateView()
      return
    }
    focusFlight(entry, targetMs, from)
  }
  // A crossing just before a minute boundary can peak in the next minute.
  // Keep its original neighbors while the live clock and markers advance.
  function restoreNeighbors(entry: Entry) {
    if (!skyTime || !inspection.inspecting) return
    if (sampleEntries && snapshot.value) {
      inspection.entryMinute = sampleEntries(
        entry.utcMs,
        snapshot.value.solarLongitudeJ2000Deg,
        minimumMg.value,
        Math.min(entry.utcMs, skyTime.bookmark().earliestUtcMs),
      ).timeline
    }
    flightView ??= createFlightView(skyTime.observation.site, seed.value, shower.value)
  }
  function finishRestoration() {
    const saved = restoring
    if (
      !saved ||
      !history.compatible(saved) ||
      history.restorationPending(saved) ||
      (saved.utcMs > inspection.stop && inspection.pending.length > 0) ||
      inspection.selected?.id !== saved.entry.id
    )
      return
    restoring = null
    const restoredFlight = reconstructed && saved.investigation?.flight
    if (restoredFlight) {
      restoreFlightControls(inspection, restoredFlight)
      heldDirectionAt = saved.utcMs
      restoreEditorOnMount(savedEditor(restoredFlight))
    }
    const failure = history.restorationFailure(saved)
    if (failure) inspection.panel = failure === 'experiment' ? 'experiment' : 'info'
    else {
      inspection.activate(saved.model)
      restored('Experiment restored')
    }
    Object.assign(view, saved.view)
    seekFlight(saved.utcMs)
  }
  watch(() => inspection.pending, finishRestoration)
  watch(() => inspection.activationRevision, cancelDeferredNavigation, { flush: 'sync' })
  // A newly opened Flight tool can immediately write the lens or bookmark
  // the pointing. Give it the final view before accepting either action.
  watch(
    () => inspection.panel,
    (panel) => {
      if (panel && inspection.inspecting) camera.finish()
    },
    { flush: 'sync' },
  )
  watch(
    [
      () => inspection.panel,
      () => inspection.trial,
      () => inspection.camo,
      () => inspection.shell,
      conditions,
    ],
    () => {
      if (inspection.inspecting && (focusOnLoad || restoring)) cancelDeferredNavigation()
    },
    { flush: 'sync' },
  )

  function focusFlight(entry: Entry, targetMs: number | undefined, from: View | null) {
    if (!skyTime) return
    seekFlight(targetMs ?? inspection.active?.peakMs ?? entry.utcMs)
    const mask = terrain.value
    const visible =
      inspection.active?.system && flightView
        ? flightDirection(
            inspection.active,
            flightView.observer,
            inspection.utcMs,
            mask ? (d) => terrainBlocks(mask, d) : undefined,
          )
        : null
    const direction = visible ?? inspection.reading ?? directionOf(entry, skyTime.observation.site)
    view.azimuth = direction.azimuthDeg
    view.altitude = Math.max(0, direction.altitudeDeg)
    if (from) camera.enterFlight(from)
  }

  watch(
    () => inspection.active,
    (solution) => {
      const waiting = focusOnLoad
      if (!waiting || !solution || solution.entry.id !== waiting.entry.id) return
      focusOnLoad = null
      focusFlight(waiting.entry, waiting.targetMs, waiting.from)
    },
  )

  function inspectRecent(hit = lastViewed.value) {
    if (!hit || !inspection.flightsEnabled || inspection.inspecting) return false
    inspectEntry(hit.flight.entry, true, hit.instant)
    return true
  }

  function pick(x: number, y: number, touch = false) {
    if (!canvas.value || inspection.inspecting || !skyTime) return
    // A return from inspection or a new bearing can precede its scheduled
    // draw. Resolve that frame before testing the projected sky positions.
    if (dirty) flushFrame()
    const currentRenderer = activeRenderer()
    if (!currentRenderer) return
    const { clientWidth: w, clientHeight: h } = canvas.value
    const hit = pickFlight(hits, x, y, w, h)
    if (hit && inspection.flightsEnabled && !nav.identifying) {
      inspectRecent(hit)
      return
    }
    nav.pick(currentRenderer, x, y, touch)
  }

  function exitFlight(destination: InspectionExit, after?: () => void) {
    beforeLeavingEntry(() => {
      const original = parked
      if (!original) return
      // The return landscape may finish loading before we retain this edit.
      const studyLandscape = scenery.id
      const commit = () => {
        if (parked === original) {
          finishExit(destination, original, studyLandscape)
          after?.()
        }
      }
      if (destination === 'return') scenery.navigate(original.landscapeId, commit)
      else {
        scenery.cancel()
        commit()
      }
    })
  }

  function finishExit(
    destination: InspectionExit,
    saved: InspectionBookmark,
    studyLandscape: typeof scenery.id,
  ) {
    const restore = destination === 'return'
    const cursor = inspection.utcMs
    cancelAction()
    focusOnLoad = null
    camera.finish()
    parked = null
    rememberExperiment(studyLandscape)
    drafts.clear('investigation')
    restoring = recoverySession = flightBookmark = null
    studyText = []
    inspection.dismiss()
    const now = performance.now()
    if (restore) {
      skyTime = new ObservationTime(clock, saved, now)
      Object.assign(view, saved.view)
      conditions.value = saved.conditions
      entriesEnabled.value = saved.entries
      inspection.flightsEnabled = saved.flights
      inspection.selected = saved.selected
      lastViewed.value = saved.recent
    } else {
      // Discard any extra study pre-roll beyond the chosen instant.
      skyTime?.seek(cursor, now)
      view.fov = saved.view.fov
      lastViewed.value = null
    }
    inspection.paths = saved.paths
    inspection.enhanced = saved.enhanced
    rate.value = saved.rate
    playing.value = restore && saved.playing
    clock.setTransport(playing.value, rate.value, now)
    refreshLayers()
  }

  function eventVisibility(flight: FlightSolution) {
    const location = site.value
    if (!flight.light.peak || !location)
      return { reason: 'This meteor produces no visible light.', warning: '', mag: null }
    const observer = flightObserver(location)
    const env = environmentAtPeak(
      flight,
      location,
      parked ? observingConditions(parked, auroraUI.science, clouds.field) : observing.value,
      shower.value,
    )
    const assessment = assessSolution(flight, observer, env, obstruction.value)
    if (assessment.cloudObscured)
      return { reason: 'Clouds hide this meteor.', warning: '', mag: null }
    if (!Number.isFinite(assessment.receivedMag)) {
      const clear = assessSolution(flight, observer, env)
      return {
        reason: Number.isFinite(clear.receivedMag)
          ? 'The landscape hides this meteor.'
          : 'Below the horizon from this site.',
        warning: '',
        mag: null,
      }
    }
    return {
      reason: '',
      warning:
        assessment.probability < 0.1
          ? env.conditions.sunlight && env.sky.sun.altitudeDeg > 0
            ? 'Difficult to detect in daylight.'
            : 'Very faint under these conditions.'
          : '',
      mag: assessment.receivedMag,
      candidate: assessment.probability > 0,
      receivedMs: assessment.receivedMs,
      direction: flightDirection(flight, observer, assessment.receivedMs, blocked),
    }
  }

  function watchAuthored(event: AppliedMeteor) {
    const play = () => {
      if (!skyTime || authored.value.find(event.entry.id) !== event) return
      camera.cancel()
      nav.restore()
      inspection.dismiss()
      hits = []
      lastViewed.value = null
      inspection.flightsEnabled = true
      const observer = flightObserver(skyTime.observation.site)
      const { solution } = event
      const aspect = (canvas.value?.clientWidth ?? 1) / Math.max(1, canvas.value?.clientHeight ?? 1)
      const environment = environmentAtPeak(
        solution,
        skyTime.observation.site,
        observing.value,
        event.shower,
      )
      const { receivedMs } = assessSolution(solution, observer, environment, obstruction.value)
      const { fit, start } = watchFraming(solution, observer, aspect, view.fov, blocked, receivedMs)
      if (fit) Object.assign(view, fit)
      rate.value = 1
      seek(start, true)
    }
    if (inspection.inspecting) exitFlight('return', play)
    else play()
  }

  function sourcePresent(event: AppliedMeteor) {
    const { original, definition } = event
    return (
      original.showerId === shower.value.id &&
      original.showerVersion === shower.value.version &&
      definition.source.seed === seed.value &&
      original.massMg >= minimumMg.value
    )
  }

  function commitMeteors(next: AuthoredSky, id: string, undo: boolean) {
    if (!skyTime) throw Error('No active observation.')
    const prior = authored.value.find(id)
    const event = next.find(id)
    if (prior && event && prior.solution === event.solution) {
      // A label change keeps the witnessed sample, navigation and private trial.
      authored.value = next
      refreshLayers()
      return
    }
    const was = inspection.selected
    const changing =
      inspection.inspecting && was && (was.id === id || (!prior && event?.original.id === was.id))
    const at = inspection.utcMs
    const editor = flightEditor()
    const component = inspection.componentId
    const tracking = inspection.tracking
    const old = authored.value
    const affected = (key?: string) =>
      !!key && (key === id || next.excluded.includes(key) || old.excluded.includes(key))
    userNavigation()
    playing.value = false
    const savedTrial = history.last.value
    if (savedTrial && affected(savedTrial.entry.id)) {
      history.last.value =
        prior && event && savedTrial.entry.id === id ? rebindExperiment(savedTrial, event) : null
    }
    if (affected(lastViewed.value?.flight.entry.id)) lastViewed.value = null
    if (parked) {
      if (affected(parked.selected?.id)) parked.selected = null
      if (affected(parked.recent?.flight.entry.id)) parked.recent = null
      if (parked.navigation) {
        const n = parked.navigation
        parked.navigation = {
          ...n,
          selected: affected(n.selected?.id) ? null : n.selected,
          recent: affected(n.recent?.id) ? null : n.recent,
          ...(affected(n.recent?.id) && { sighting: undefined }),
          featured: affected(n.featured?.id) ? null : n.featured,
        }
      }
    }
    if (!inspection.inspecting && affected(was?.id)) inspection.selected = null
    hits = []
    buffer.reset()
    authored.value = next
    if (changing && event) {
      const time = event.entry.utcMs + (at - was.utcMs)
      if (undo) {
        drafts.clear('investigation')
        inspection.editorRevision++
        inspection.resetEmission()
        inspection.beginAppearance()
      }
      inspection.loadApplied(event, undefined, undefined, !undo)
      const branch = component.replace(was.id + '/', event.entry.id + '/')
      if (event.solution.system?.branches.some((b) => b.id === branch))
        inspection.componentId = branch
      inspection.tracking = tracking
      if (recoverySession) recoverySession = { ...recoverySession, entryId: event.entry.id }
      if (inspection.parkedTrain)
        inspection.parkedTrain = { ...inspection.parkedTrain, entryId: event.entry.id }
      history.begin()
      heldDirectionAt = time
      seekFlight(time)
      const shift = event.entry.utcMs - was.utcMs
      const range = editor.graphRange
      void nextTick(() => {
        if (inspection.selected?.id === event.entry.id)
          surface?.restoreEditor?.({
            ...editor,
            graphRange: range ? [range[0] + shift, range[1] + shift] : null,
          })
      })
    } else if (changing && prior && parked) {
      // Leave no dangling study or sighting pointing at a deleted event.
      recoverySession = null
      inspection.clearTrain()
      studyText = []
      drafts.clear('investigation')
      inspection.editorRevision++
      const source = prior.original
      const available = prior.definition.role === 'replacement' && sourcePresent(prior)
      history.begin()
      if (available) {
        inspection.beginAppearance()
        inspection.select(source, true)
        inspection.panel = 'experiment'
        history.begin()
        seekFlight(at)
      } else {
        const saved = parked
        finishExit('return', saved, scenery.id)
        playing.value = false
      }
    }
    refreshLayers()
    if (inspection.inspecting && inspection.selected) restoreNeighbors(inspection.selected)
  }

  const authoring = useMeteorActions({
    sky: authored,
    savedId: () => history.last.value?.entry.id,
    epoch: () => skyTime?.observation.epochUtcMs,
    cursor: () => skyTime!.bookmark().utcMs,
    ui: inspection,
    capture: () => captureScenario(),
    hasDrafts: () =>
      drafts('investigation').some((d) => d.editor === 'experiment' || d.editor === 'breakup'),
    hold: (active) => {
      if (active) userNavigation()
      holdControls('authoring', active)
    },
    watch: watchAuthored,
    visible: eventVisibility,
    sourcePresent,
    flights: () => parked?.flights ?? inspection.flightsEnabled,
    inspect: (event) => inspectEntry(event.incident, true, event.solution.peakMs),
    commit: commitMeteors,
  })

  function jumpPeak(model: Model = inspection.current) {
    if (model === 'thermal' && inspection.thermalUnapplied) return
    const target = inspection.graphSolutions.find((s) => s.model === model)
    if (!target?.light.peak) return
    inspection.activate(model)
    seekFlight(target.peakMs)
  }

  function trackingDirection() {
    if (inspection.trainMode) return inspection.trainSample?.[inspection.trainTarget]
    const system = inspection.subject?.system
    if (!system || !flightView || inspection.tracking === 'leader') return inspection.reading
    const mask = terrain.value
    return systemTarget(
      system,
      inspection.tracking,
      flightView.observer,
      inspection.utcMs,
      conditions.value.extinction,
      mask ? (p) => terrainBlocks(mask, p) : undefined,
      optics.value?.clouds?.optics.beam,
    )
  }

  function centerMeteor() {
    userNavigation()
    const reading = trackingDirection()
    if (reading)
      Object.assign(view, {
        azimuth: reading.azimuthDeg,
        altitude: Math.max(0, reading.altitudeDeg),
      })
  }

  function frameFlight() {
    userNavigation()
    if (!flightView || !canvas.value) return
    const h = inspection.preview?.height ?? canvas.value.clientHeight
    const w = inspection.preview?.width ?? canvas.value.clientWidth
    if (inspection.trainMode) {
      const sample = inspection.trainSample
      if (!sample) return
      const width = w >= 960 ? Math.max(0.36 * w, w - 650) : w * 0.92
      const fit = fitTrain(sample, width, h)
      if (fit) {
        inspection.trainTarget = 'centroid'
        Object.assign(view, fit)
      }
      return
    }
    const aspect = (w > 760 && !inspection.preview?.left ? w - 540 : w * 0.85) / Math.max(1, h)
    const framed = fitTrajectory(
      inspection.compare || !inspection.active ? inspection.solutions : [inspection.active],
      flightView.observer,
      aspect,
    )
    inspection.follow = false
    if (framed) Object.assign(view, framed)
  }

  // All three inspectors use a single UTC clock.
  // Preserve the sub-second cursor when inspecting a much later atmosphere.
  interface FlightBookmark {
    editor: FlightEditor
    drafts: readonly EditorDraft[]
    utcMs: number
    view: View
    rate: number
    playing: boolean
    trainEnabled: boolean
    trainZoom: boolean
    trainTarget: typeof inspection.trainTarget
    trainOffset: number
    recoveryWindow: typeof inspection.recoveryWindow
    paths: boolean
    components: boolean
    follow: boolean
    loop: boolean
    panel: typeof inspection.panel
  }
  let flightBookmark: FlightBookmark | null = null
  let trainOffset = 60_000
  function restoreEditorOnMount(editor: FlightEditor) {
    const entry = inspection.selected
    void nextTick(() => {
      if (entry === inspection.selected && inspection.inspecting) surface?.restoreEditor?.(editor)
    })
  }
  function bookmarkFlight(editor = flightEditor(), text = drafts('investigation')) {
    camera.finish()
    flightBookmark = {
      editor,
      drafts: text.filter((d) => d.editor !== 'train' && d.editor !== 'recovery'),
      utcMs: inspection.utcMs,
      view: { ...view },
      rate: rate.value,
      playing: playing.value,
      trainEnabled: inspection.trainEnabled,
      trainZoom: inspection.trainZoom,
      trainTarget: inspection.trainTarget,
      trainOffset,
      recoveryWindow: inspection.recoveryWindow,
      paths: inspection.paths,
      components: inspection.showComponents,
      follow: inspection.follow,
      loop: inspection.loop,
      panel: inspection.panel,
    }
  }

  // A study can extend either side of the short Flight timeline. Keep its
  // cursor only inside the flight's interval, otherwise resume the parked one.
  function resumeFlight(saved: FlightBookmark, source: 'train' | 'recovery' | 'cancel') {
    flightBookmark = null
    // Direct study launches park the editor in use. The dedicated After
    // flight launcher still returns to Watch once a study has opened.
    inspection.panel = source !== 'cancel' && saved.panel === 'after' ? null : saved.panel
    inspection.follow = saved.follow
    inspection.paths = saved.paths
    inspection.showComponents = saved.components
    inspection.loop = saved.loop
    rate.value = saved.rate
    Object.assign(view, saved.view)
    const at = inspection.utcMs
    const useCursor = source !== 'cancel' && returnsAtStudyCursor(inspection)
    const utcMs = useCursor ? at : saved.utcMs
    if (reconstructed) {
      heldDirectionAt = utcMs
      restoreEditorOnMount(saved.editor)
      drafts.restore('investigation', studyDrafts(saved.drafts, studyText))
    }
    seekFlight(utcMs, source === 'cancel' && saved.playing)
  }

  // A failed or cancelled import never opened a usable study. Roll back its
  // preparation without saving a new Recovery session or retaining a new train.
  function cancelStudyLaunch() {
    const saved = flightBookmark
    if (!saved) return
    inspection.trainMode = inspection.recoveryMode = false
    inspection.trainEnabled = saved.trainEnabled
    inspection.trainZoom = saved.trainZoom
    inspection.trainTarget = saved.trainTarget
    trainOffset = saved.trainOffset
    inspection.recoveryWindow = saved.recoveryWindow
    recovery.beams = noBeams
    resumeFlight(saved, 'cancel')
  }

  function beginTrain() {
    if (!inspection.canStudy) return
    if (!inspection.thermal || inspection.trainMode || inspection.recoveryMode) return
    bookmarkFlight()
    // Re-entering a study uses the same camera and transport contract as
    // Resume work, including the offset from a recalculated flight end.
    if (inspection.parkedTrain?.entryId === inspection.thermal.entry.id) {
      inspection.trainReopen = true
      const position = restoreTrain(inspection, view, inspection.parkedTrain)
      rate.value = position.rate
      heldDirectionAt = position.utcMs
      seekFlight(position.utcMs)
      return
    }
    if (!inspection.trainEnabled) {
      trainOffset = 60_000
      inspection.trainZoom = false
      inspection.trainTarget = 'centroid'
    }
    inspection.trainPanelOpen = null
    inspection.trainEnabled = true
    inspection.trainMode = true
    inspection.panel = null
    inspection.paths = inspection.showComponents = inspection.loop = false
    inspection.follow = true
    rate.value = 10
    seekFlight(inspection.thermal.endMs + trainOffset)
  }
  function leaveTrain(remove = false) {
    ask(
      remove && !sameSettings(inspection.trainSettings, defaultTrain),
      {
        title: 'End the train experiment?',
        detail:
          'Discard the train’s edited wind, deposits and light settings. Your physical flight stays unchanged.',
        action: 'End train experiment',
      },
      () => finishTrain(remove),
    )
  }
  function finishTrain(remove: boolean) {
    const saved = flightBookmark
    if (!saved || !inspection.trainMode) return
    trainOffset = inspection.utcMs - inspection.thermal!.endMs
    parkText('train', remove)
    if (!remove) inspection.parkedTrain = captureTrain(inspection, view, rate.value, trainOffset)
    inspection.trainMode = false
    if (remove) inspection.clearTrain()
    resumeFlight(saved, 'train')
  }
  function beginRecovery() {
    if (!inspection.canStudy) return
    if (!skyTime || inspection.recoveryMode || inspection.trainMode || !inspection.thermal) return
    bookmarkFlight()
    inspection.recoveryMode = true
    buffer.cancel()
    inspection.panel = null
    inspection.paths = inspection.showComponents = inspection.loop = inspection.follow = false
    if (
      recoverySession?.entryId === inspection.thermal.entry.id &&
      recoverySession.showerKey === showerKey(inspection.shower)
    ) {
      rate.value = recoverySession.rate
      seekFlight(recovery.restore(recoverySession))
    } else resetStudy()
  }
  function resetStudy() {
    parkText('recovery', true)
    if (!inspection.recoveryMode || !inspection.thermal) return
    recoverySession = null
    recovery.initialize()
    rate.value = 1
    seekFlight(inspection.thermal.peakMs)
  }
  function leaveRecovery() {
    const saved = flightBookmark
    if (!saved || !inspection.recoveryMode) return
    parkText('recovery')
    recoverySession = recovery.save(rate.value)
    inspection.recoveryMode = false
    recovery.beams = noBeams
    resumeFlight(saved, 'recovery')
  }
  function switchObserver(slot: RecoverySlot) {
    seekFlight(inspection.utcMs)
    recovery.slot = slot
  }
  function toggleTrain() {
    if (inspection.trainMode) leaveTrain()
    else if (inspection.trainEnabled && inspection.canStudy) beginTrain()
    else inspection.panel = inspection.panel === 'after' ? null : 'after'
  }

  function centerRadiant() {
    const radiant = snapshot.value?.radiant
    if (!radiant || radiant.altitudeDeg < 0) return
    userNavigation()
    inspection.follow = false
    nav.centeredRadiant = true
    view.azimuth = radiant.azimuthDeg
    view.altitude = radiant.altitudeDeg
  }

  function observationControls(): ObservationControls {
    return {
      ...opticalRevisions(),
      landscapeId: scenery.id,
      playing: playing.value,
      rate: rate.value,
      view: { ...view },
      conditions: conditions.value,
      entries: entriesEnabled.value,
      flights: inspection.flightsEnabled,
      selected: inspection.selected,
      paths: inspection.paths,
      enhanced: inspection.enhanced,
    }
  }

  function observationNavigation(): ObservationState['navigation'] {
    const controls = surface?.panels()
    const position = nav.save()
    return {
      allSky: allSky.value && !controls?.returnLocal,
      skyExpanded: controls?.skyExpanded ?? false,
      entriesExpanded: controls?.entriesExpanded ?? false,
      selected: meteorReference(inspection.selected),
      recent: meteorReference(lastViewed.value?.flight.entry),
      ...(lastViewed.value?.mag !== undefined && {
        sighting: { instant: lastViewed.value.instant, mag: lastViewed.value.mag },
      }),
      featured: meteorReference(featured.value?.entry),
      celestial: position.selected,
      ...(openingComet.value && { openingComet: openingComet.value }),
      previousView: position.previous && { ...position.previous },
      marker: position.marker,
      framed: position.framed,
      centeredRadiant: nav.centeredRadiant,
      guides: { ...nav.guides },
    }
  }

  // Share the committed sky and its eligibility checks with portable capture.
  // Never call a navigation bookmark, finish a camera turn or mutate history.
  async function captureWorkspace(): Promise<WorkspaceCapture> {
    const sky = captureScenario()
    if (!sky.ok) return sky
    const transition = {
      ok: false,
      reason: 'transition',
      message: 'Finish opening or leaving the study before capturing this workspace.',
    } as const
    const kind = inspection.recoveryMode
      ? 'recovery'
      : inspection.trainMode
        ? 'train'
        : inspection.inspecting
          ? 'flight'
          : 'observation'
    if (
      !skyTime ||
      workspacePending ||
      restoring ||
      focusOnLoad ||
      (surface && surface.mounted() !== kind)
    )
      return transition
    const primary = parked ?? {
      ...observationControls(),
      ...skyTime.bookmark(),
      navigation: observationNavigation(),
    }
    const current = investigation()
    if (
      (inspection.inspecting && !current) ||
      (inspection.trainMode && !current?.train) ||
      (inspection.recoveryMode && !current?.recovery)
    )
      return transition
    return captureInputs({
      kind,
      scenario: sky.scenario,
      observation: {
        utcMs: primary.utcMs,
        earliestUtcMs: primary.earliestUtcMs,
        view: primary.view,
        rate: primary.rate,
        navigation: primary.navigation,
        drafts: drafts('observation'),
      },
      investigation: current,
      previous: history.last.value?.investigation ?? null,
    })
  }

  function captureScenario(chosenOpening?: ScenarioOpening | null): ObservationCapture {
    if (
      activation.value !== 'idle' ||
      installing ||
      clouds.pending ||
      deferred.status.value !== 'idle' ||
      ((scenery.pending || scenery.failure) && !scenery.qualityChange) ||
      exampleStatus.value === 'loading' ||
      exampleStatus.value === 'failed' ||
      guidedWorkspacePending
    ) {
      return {
        ok: false,
        reason: 'transition',
        message: 'Finish or cancel the observation change before capturing.',
      }
    }
    if (!ready.value || !activeRenderer())
      return { ok: false, reason: 'not-ready', message: 'The sky is not ready to capture.' }
    return readSky(chosenOpening)
  }

  // Installation and guided handoff already own a committed source. Read it
  // before switching layers, independently of the readiness of the next sky.
  function underlyingSky() {
    const result = readSky()
    return result.ok ? result.scenario : null
  }

  function readSky(chosenOpening?: ScenarioOpening | null): ObservationCapture {
    if (!skyTime)
      return {
        ok: false,
        reason: 'demo',
        message: 'Start an astronomical observation to capture a scenario.',
      }

    // Match Back to observation without leaving the study or completing a
    // camera turn. priorObservation belongs to the visit's private return path.
    // A saved view has no Watch endpoint. Capture the held instant and
    // framing, but only inherit a speed the observer chose themselves.
    const source = parked ?? {
      ...observationControls(),
      ...skyTime.bookmark(),
      ...(watchState.value === 'watching' && { rate: 1 }),
    }
    return captureObservation(
      source,
      configuration.value,
      {
        spectral: inspection.skySpectral,
        optics: inspection.skyOptics,
        appearance: stars.appearance,
        milkyWay: stars.milkyWay,
        planets: stars.planets,
        twinkling: stars.twinklingIntent,
        grassMotion: scenery.grassMotionIntent,
      },
      (chosenOpening === undefined ? scenarioOpening.value : chosenOpening) ?? undefined,
      authored.value.definitions,
      auroraUI.saved,
      clouds.saved,
    )
  }

  function bookmarkObservation(): ObservationBookmark {
    camera.finish()
    return {
      ...observationControls(),
      ...(openingComet.value && { openingComet: openingComet.value }),
      ...(skyTime?.bookmark() ?? { observation: null, elapsedSeconds: clock.presentedSeconds }),
      ...configuration.value,
      allSky: allSky.value,
      authored: authored.value,
      ...(auroraUI.saved && { aurora: auroraUI.saved }),
      ...(clouds.saved && { clouds: clouds.saved }),
      featured: pinned.value,
      recent: lastViewed.value,
      spectral: inspection.skySpectral,
      optics: inspection.skyOptics,
      experiment: history.last.value,
      ...(scenarioOpening.value && {
        scenario: {
          opening: scenarioOpening.value,
          display: {
            appearance: stars.appearance,
            milkyWay: stars.milkyWay,
            planets: stars.planets,
            twinkling: stars.twinklingIntent,
            grassMotion: scenery.grassMotionIntent,
          },
        },
      }),
    }
  }

  // Replace all fields as one transaction. Layer and population watchers
  // must not clear a just-restored experiment or start an intermediate sky.
  function installObservation(saved: ObservationBookmark, prepared?: OpeningLayers) {
    if (travel.editor) travel.cancel()
    siteContext(saved.observation)
    cancelMap()
    const unsupported = modelReason(saved.shower, saved.model)
    if (unsupported) throw new RangeError(unsupported)
    camera.cancel()
    nav.restore()
    pendingAction = null
    parked = focusOnLoad = flightBookmark = null
    clearRestoration()
    reconstructed = false
    drafts.clear('observation')
    drafts.clear('investigation')
    inspection.navigationRevision++
    inspection.dismiss()
    hits = []
    buffer.reset()
    installing = true
    try {
      authoring.reset()
      authored.value = saved.authored ?? emptyAuthored
      auroraUI.install(saved.aurora)
      sampleWeather.reset()
      clouds.install(saved.clouds, saved.observation)
      stillUtc.value = saved.observation && !saved.playing ? saved.utcMs : undefined
      scenarioOpening.value = saved.scenario?.opening ?? null
      const display = saved.scenario?.display
      stars.setTwinklingSuggestion(display?.twinkling)
      scenery.setGrassMotionSuggestion(display?.grassMotion)
      if (display) {
        stars.appearance = display.appearance
        stars.milkyWay = display.milkyWay
        stars.planets = display.planets
      }
      skyAtmosphere.value = saved.atmosphere
      lunarRevision.value = saved.lunarEclipses
      openingComet.value = saved.openingComet
      shower.value = saved.shower
      conditions.value = saved.conditions
      seed.value = saved.seed
      minimumMg.value = saved.minimumMg
      entriesEnabled.value = saved.entries
      inspection.flightsEnabled = saved.flights
      inspection.skyModel = saved.model
      inspection.profile = saved.profile
      inspection.structure = saved.structure
      inspection.skySpectral = saved.spectral
      inspection.skyOptics = saved.optics
      inspection.paths = saved.paths
      inspection.enhanced = saved.enhanced
      inspection.selected = saved.selected
      allSky.value = saved.allSky
      pinned.value = saved.featured
      lastViewed.value = saved.recent
      history.last.value =
        saved.experiment && (history.compatible(saved.experiment) || natural.value)
          ? saved.experiment
          : null
      Object.assign(view, saved.view)
      playing.value = saved.playing
      rate.value = saved.rate
      const now = performance.now()
      clock.setTransport(saved.playing, saved.rate, now)
      if (saved.observation) skyTime = new ObservationTime(clock, saved, now)
      else {
        skyTime = null
        clock.seek(saved.elapsedSeconds, now)
        seconds.value = Math.floor(saved.elapsedSeconds)
      }
      if (prepared) {
        // Transfer the verified opening page before live playback requests lookahead.
        service.close()
        configureSky()
        if (prepared.coverage) buffer.install(prepared.coverage, prepared.config)
        resumeClock(now)
        entryWindow.value = prepared.window
        nav.overlay = null
        sampleEntries = prepared.sampleEntries
        flightView = prepared.flightView
        snapshot.value = prepared.snapshot
        if (saved.observation) displayUtc.value = saved.utcMs
        seconds.value = prepared.tick
        points.value = []
        marker.value = null
        invalidateView()
      } else {
        snapshot.value = null
        refreshLayers()
      }
      observationRevision.value++
    } finally {
      installing = false
    }
  }

  function observationSetup(): ObservationSetup {
    const fallback = exampleObservation('watch')
    return {
      ...configuration.value,
      ...(!skyTime ? { atmosphere: 2 as const, lunarEclipses: 1 as const } : opticalRevisions()),
      observation: skyTime?.observation ?? {
        ...fallback,
        epochUtcMs: shower.value.guide.chicagoUtcMs ?? fallback.epochUtcMs,
      },
      landscapeId: scenery.id,
      conditions: conditions.value,
      entries: entriesEnabled.value,
      flights: !skyTime || inspection.flightsEnabled,
      paths: inspection.paths,
      enhanced: inspection.enhanced,
      spectral: inspection.skySpectral,
      optics: inspection.skyOptics,
    }
  }

  // Applying a custom sky ends the visit directly. leaveExample would also
  // start a competing landscape request for the suspended observation.
  function endVisit() {
    priorObservation.value = null
    parkedNavigation = undefined
    selectExample(null)
    exampleStatus.value = 'idle'
    exampleError.value = ''
  }

  const setupHasSavedWork = computed(
    () => !!history.last.value || !!priorObservation.value?.experiment || edited(),
  )
  // Configuring a sky carries its own authored events forward. A private
  // trial attached to one of them can be rebound even across shower changes.
  const retainedStudy = computed(() => {
    const saved = history.last.value
    return saved && authored.value.find(saved.entry.id) ? saved : null
  })
  const setupDiscardsWork = computed(
    () =>
      (!!history.last.value && !retainedStudy.value) ||
      !!priorObservation.value?.experiment ||
      edited(),
  )
  function replacementPrompt(next: string, keepAuthored = false) {
    const lost: string[] = []
    if (history.last.value && !(keepAuthored && retainedStudy.value))
      lost.push('your saved ' + describeExperiment(shower.value, history.last.value.entry))
    if (edited() && inspection.selected)
      lost.push('your current ' + describeExperiment(shower.value, inspection.selected))
    if (priorObservation.value?.experiment)
      lost.push(
        'the saved ' +
          describeExperiment(
            priorObservation.value.shower,
            priorObservation.value.experiment.entry,
          ) +
          ' in your previous observation',
      )
    return {
      title: 'Change the observation?',
      detail:
        'Opening ' + next + ' will discard ' + lost.join(' and ') + '. This cannot be undone.',
      action: 'Open ' + next,
    }
  }
  function installWorkspace(
    work: RestorableWorkspace,
    ready: PreparedWorkspace,
    layers: OpeningLayers,
  ) {
    const { snapshot: source } = work
    const { current, solutions, study, controls } = ready
    const { navigation } = source.observation
    terrain.value = layers.config.terrain
    endVisit()
    installObservation(controls, layers)
    reconstructed = true
    drafts.restore('observation', source.observation.drafts, work.setup)
    if (navigation) {
      nav.restore({
        selected: navigation.celestial,
        previous: navigation.previousView,
        marker: navigation.marker,
        framed: navigation.framed,
      })
      if (navigation.celestial && !nav.selected)
        throw new Error('The selected celestial object is unavailable.')
      Object.assign(nav.guides, navigation.guides)
      nav.centeredRadiant = navigation.centeredRadiant
    }
    if (!current || !solutions || !source.investigation || !skyTime) return
    const { flight, train, recovery: session, drafts: text } = source.investigation
    parked = {
      ...observationControls(),
      ...skyTime.bookmark(),
      landscapeId: controls.landscapeId,
      navigation,
      recent: controls.recent,
    }
    drafts.restore('investigation', text)
    conditions.value = flight.conditions
    // Selection can turn a previously disabled sky layer on for inspection.
    // Install its prepared coverage before asking for the first paused draw.
    installing = true
    try {
      // Records made by the old editors have no Guided tag. Preserve their
      // controls, pending trials, and child study when reopening privately.
      inspection.replayOnly = !!surface?.guided && !!flight.guided && !study
      history.apply(current, solutions)
    } finally {
      installing = false
    }
    if (!controls.flights) configureSky()
    restoreNeighbors(current.entry)
    restoreFlightControls(inspection, flight)
    recoverySession = session
    trainOffset = current.trainOffsetMs
    ready.parkTrain(inspection, train, study)
    Object.assign(view, flight.view)
    rate.value = flight.rate
    heldDirectionAt = Math.min(inspection.flightStop, flight.utcMs)
    seekFlight(heldDirectionAt)
    if (study) {
      bookmarkFlight(savedEditor(flight), text)
      const position = ready.restoreStudy(inspection, recovery, view, source, study)
      rate.value = position.rate
      heldDirectionAt = position.utcMs
      seekFlight(position.utcMs)
    } else {
      if (history.restorationFailure(current))
        inspection.panel = inspection.errors.experiment ? 'experiment' : 'info'
    }
  }

  // The old visit owns its experiment, library link and panorama until both
  // Vue and the GPU have accepted the destination. Only Vue flushes can yield
  // here. All worker jobs, downloads and lazy component imports have finished.
  async function presentWorkspace(
    work: RestorableWorkspace,
    ready: PreparedWorkspace,
    layers: OpeningLayers,
    assets: InstalledLandscape | undefined,
    signal: AbortSignal,
    complete: () => void,
  ) {
    signal.throwIfAborted()
    const old = bookmarkObservation()
    const oldTerrain = terrain.value
    const oldVisit = {
      opportunity: opportunity.value,
      watchState: watchState.value,
      lunarFollow: moonCamera.following.value,
      example: example.value,
      status: exampleStatus.value,
      origin: priorObservation.value,
      parkedNavigation,
      priorMilkyWay,
      priorWinterDisplay,
      reconstructed,
      revision: observationRevision.value,
    }
    const navigation = observationNavigation()
    const undoDrafts = drafts.backup()
    const undoPanels = surface?.backupPanels?.()
    const display = {
      appearance: stars.appearance,
      milkyWay: stars.milkyWay,
      planets: stars.planets,
    }
    const panorama = { id: scenery.id, tier: scenery.activeQuality, fallback: scenery.fallback }
    const frame = stageOpening(assets)
    let reverted = false
    function undo() {
      if (reverted) return
      reverted = true
      frame.rollback()
      if (assets) scenery.adopt(panorama)
      terrain.value = oldTerrain
      installObservation(old)
      observationRevision.value = oldVisit.revision
      reconstructed = oldVisit.reconstructed
      priorObservation.value = oldVisit.origin
      example.value = oldVisit.example
      opportunity.value = oldVisit.opportunity
      watchState.value = oldVisit.watchState
      moonCamera.following.value = oldVisit.lunarFollow
      exampleStatus.value = oldVisit.status
      parkedNavigation = oldVisit.parkedNavigation
      priorMilkyWay = oldVisit.priorMilkyWay
      priorWinterDisplay = oldVisit.priorWinterDisplay
      Object.assign(stars, display)
      if (navigation) {
        nav.restore({
          selected: navigation.celestial,
          previous: navigation.previousView,
          marker: navigation.marker,
          framed: navigation.framed,
        })
        Object.assign(nav.guides, navigation.guides)
      }
      undoDrafts()
      void nextTick(() => undoPanels?.())
    }
    signal.addEventListener('abort', undo, { once: true })
    try {
      if (assets) scenery.adopt(assets)
      installWorkspace(work, ready, layers)
      await nextTick()
      signal.throwIfAborted()
      const { kind, observation, investigation } = work.snapshot
      if (surface && surface.mounted() !== kind)
        throw new Error('The saved inspector could not be opened.')
      surface?.restorePanels?.(observation.navigation)
      if (kind === 'flight') surface?.restoreEditor?.(savedEditor(investigation.flight))
      await nextTick()
      signal.throwIfAborted()
      frame.present((renderer) => {
        dirty = true
        draw(renderer)
        if (preparation.value !== 'ready')
          throw new Error('The saved sky is missing its trajectories.')
        signal.throwIfAborted()
      }, undo)
      links.start(work.snapshot.scenario, true)
      complete()
    } catch (error) {
      undo()
      throw error
    } finally {
      signal.removeEventListener('abort', undo)
    }
  }

  const openingProgress = ref('')
  const {
    activation,
    activateScenario,
    restoreWorkspace,
    restoreReviewedWorkspace,
    cancelActivation,
    graphicsInterrupted,
  } = useScenarioActivation(clock, {
    beforeChange: () => {
      openingProgress.value = ''
      checkpoint?.depart()
    },
    available: () =>
      !!(
        skyTime &&
        ready.value &&
        activeRenderer() &&
        terrain.value &&
        !installing &&
        !composing &&
        !inspection.inspecting &&
        !confirmation.value &&
        !guidedWorkspacePending &&
        !scenery.pending &&
        !scenery.failure &&
        deferred.status.value === 'idle' &&
        preparation.value === 'ready' &&
        (exampleStatus.value === 'idle' || exampleStatus.value === 'ready')
      ),
    confirm(destination, accept, decline, workspace) {
      // Retire pending search callbacks as well as camera movement. A
      // delayed sighting cannot enter Flight behind a replacement prompt.
      userNavigation()
      const link = links.current.value
      const sky = workspace && underlyingSky()
      const origin = links.origin()
      const protect =
        sky &&
        (changedSky(link, sky) ||
          (origin?.sky && (origin.hasDrafts || changedSky(origin.link, origin.sky))) ||
          drafts('observation').length > 0 ||
          checkpoint?.unprotected())
      ask(
        setupHasSavedWork.value || !!protect,
        workspace
          ? {
              title: 'Resume this workspace?',
              detail:
                'This replaces the current observation, including unsaved changes and experiments in this visit.',
              action: 'Resume work',
            }
          : replacementPrompt(
              destination.scenario.sky.exploration?.name ?? destination.resolved.shower.name,
            ),
        accept,
        decline,
      )
    },
    dismiss: () => resolveConfirmation(false),
    invalidate: invalidateView,
    prepare(destination, signal, complete, work, review) {
      const { opening, presentation, sky } = destination.scenario
      const revision = observationRevision.value
      const current = terrain.value!
      const request = {
        signal,
        progress(completed: number, total: number) {
          if (!signal.aborted)
            openingProgress.value =
              completed < total
                ? 'Preparing authored meteors · ' + (completed + 1) + ' of ' + total
                : ''
        },
        terrain: current,
        landscapeId: scenery.id,
        quality: scenery.quality,
        loadTerrain: horizons.load,
        limit: maxTextureSize() ?? 4096,
      }
      function checkVisit() {
        signal.throwIfAborted()
        if (
          revision !== observationRevision.value ||
          current !== terrain.value ||
          scenery.pending ||
          inspection.inspecting
        )
          throw new Error('The observation changed during preparation.')
      }
      if (work) {
        const target = work.snapshot.observation.navigation?.celestial
        if (
          target &&
          (target.startsWith('star:') || target.startsWith('constellation:')) &&
          !nav.knowsTarget(target)
        )
          return Promise.reject(new Error('The selected celestial object is unavailable.'))
        // The calculations and downloads can outlast the review in another
        // tab. Recheck both records before changing any live controls.
        let reviewed = false
        return work.prepare(work, recovery.ids, surface, request, async (ready, layers, assets) => {
          checkVisit()
          if (review && !reviewed) {
            await review(signal)
            reviewed = true
            checkVisit()
          }
          return presentWorkspace(work, ready, layers, assets, signal, complete)
        })
      }
      return prepareOpening(destination, {
        ...request,
        present(layers, assets) {
          checkVisit()
          presentOpening(assets, (renderer) => {
            layers.paint(
              renderer,
              stars.twinklingFor(presentation.twinkling),
              scenery.grassMotionFor(sky.landscapeId, presentation.grassMotion),
              environmentalFlashes.value,
              withAurora(destination.scenario.aurora, auroraUI.quality) ?? aurora.value,
              undefined,
              previewDisks,
            )
            signal.throwIfAborted()
          })
          // Discard private work only once the GPU accepts the exact opening.
          if (assets) scenery.adopt(assets)
          terrain.value = layers.config.terrain
          endVisit()
          installObservation(
            { ...layers.controls, scenario: { opening, display: presentation } },
            layers,
          )
          links.start(destination.scenario)
          complete()
        },
      })
    },
  })

  const mapPreparation = shallowRef<{ error: string; progress?: string } | null>(null)
  let mapRequest: AbortController | undefined
  let retryMap: (() => void) | undefined
  function cancelMap() {
    mapRequest?.abort()
    mapRequest = undefined
    mapPreparation.value = null
    retryMap = undefined
  }
  onBeforeUnmount(cancelMap)

  function openMap(settings: ObservationSetup, committed?: () => void, comet?: CometAim) {
    if (activation.value !== 'idle' || mapRequest) return
    if (!prepareTerrain(() => openMap(settings, committed, comet))) return
    const unsupported = modelReason(settings.shower, settings.model)
    if (unsupported) throw new RangeError(unsupported)
    if (!settings.shower.massThresholds.includes(settings.minimumMg))
      throw new RangeError('Invalid minimum mass for this shower')
    const nextName = cometName(comet?.id) ?? settings.shower.name
    ask(setupDiscardsWork.value, replacementPrompt(nextName, true), () => {
      const custom =
        !!example.value ||
        !skyTime ||
        links.current.value.custom ||
        !sameSettings(observationSetup(), settings)
      const before = authored.value
      const epoch = settings.observation.epochUtcMs
      const install = (events: AuthoredSky) => {
        const previous = bookmarkObservation()
        const original = priorObservation.value ?? previous
        const study = retainedStudy.value
        const event = study && events.find(study.entry.id)
        const experiment = study && event ? rebindExperiment(study, event) : null
        scenery.switchTo(settings.landscapeId, () => {
          if (links.current.value.record) checkpoint?.depart()
          if (!original.observation && startInDemo) demo = original
          endVisit()
          installObservation({
            ...settings,
            ...(comet && { openingComet: comet.id }),
            ...(auroraUI.saved && { aurora: auroraUI.saved }),
            ...(clouds.saved && settings.atmosphere && { clouds: clouds.saved }),
            ...skyStart(settings.observation),
            authored: events,
            rate: 1,
            playing: previous.playing,
            view: previous.view,
            allSky: false,
            featured: null,
            selected: null,
            recent: null,
            experiment,
          })
          if (comet) {
            // A dedicated comet setup has its own explicit opening target.
            // Preserve zoom and do not continue tracking once playback starts.
            view.azimuth = comet.azimuthDeg
            view.altitude = comet.altitudeDeg
            nav.select('comet:' + comet.id)
          } else centerRadiant()
          links.configure(underlyingSky(), custom)
          committed?.()
          checkpoint?.configured(custom)
        })
      }
      // Stage the new UTCs and solutions before starting a landscape change,
      // retiring a checkpoint or replacing the clock. Retry keeps this draft.
      if (
        epoch === skyTime?.observation.epochUtcMs ||
        !before.definitions.some((d) => d.time.kind === 'relative')
      )
        return install(before)
      const prepare = async () => {
        const request = new AbortController()
        mapRequest = request
        mapPreparation.value = { error: '' }
        let events: AuthoredSky
        try {
          events = await prepareAuthored(
            before.definitions,
            epoch,
            request.signal,
            before,
            (completed, total) => {
              if (request === mapRequest && total > 1)
                mapPreparation.value = { error: '', progress: completed + ' of ' + total }
            },
          )
          if (request.signal.aborted) return
          if (authored.value !== before || activation.value !== 'idle' || !activeRenderer())
            throw Error('The observation changed. Review the settings again.')
        } catch (error) {
          if (!request.signal.aborted) {
            mapPreparation.value = {
              error: error instanceof Error ? error.message : 'Could not reschedule the meteors.',
            }
          }
          return
        }
        cancelMap()
        install(events)
      }
      retryMap = () => void prepare()
      retryMap()
    })
  }

  function returnToDemo() {
    if (activation.value !== 'idle') return
    ask(
      setupHasSavedWork.value,
      {
        title: 'Return to the demo?',
        detail:
          'Leaving this observation will discard your saved ' +
          (restoreLabel.value || 'experiment') +
          '.',
        action: 'Discard saved experiment',
      },
      finishReturnToDemo,
    )
  }
  function finishReturnToDemo() {
    checkpoint?.depart()
    scenery.navigate(defaultLandscape, restoreDemo)
  }
  function restoreDemo() {
    const original = priorObservation.value
    const destination = original && !original.observation ? original : demo
    if (!destination) return
    endVisit()
    installObservation(destination)
    links.start(null)
    demo = undefined
  }

  // The worker queue already rejects stale results. A separate guard is
  // needed for deferred camera motion, seeking and entry into Train.
  type Action = 'inspect' | 'fireball' | 'train' | 'trial' | 'split' | 'erosion'
  let pendingAction: {
    action: Action
    revision: number
    entry: Entry
    trial: typeof inspection.trial
    slot: typeof inspection.appearanceSlot
    panel: typeof inspection.panel
    tab: typeof inspection.illuminationTab
    conditions: Conditions
    view: View
  } | null = null

  function cancelAction() {
    if (!pendingAction) return
    pendingAction = null
    if (exampleStatus.value === 'loading') exampleStatus.value = 'ready'
  }

  function failExample(reason: string) {
    pendingAction = null
    exampleError.value = reason
    exampleStatus.value = 'failed'
  }

  function whenSolved(action: Action, entry: Entry) {
    pendingAction = {
      action,
      entry,
      trial: inspection.trial,
      revision: inspection.navigationRevision,
      slot: inspection.appearanceSlot,
      panel: inspection.panel,
      tab: inspection.illuminationTab,
      conditions: conditions.value,
      view: { ...view },
    }
    finishAction()
  }

  function tryFireball() {
    if (!inspection.canStudy || inspection.experimentReason) return
    const entry = inspection.selected
    if (
      !entry ||
      !inspection.thermal ||
      inspection.trial ||
      inspection.trainMode ||
      inspection.recoveryMode
    )
      return
    camera.finish()
    seekFlight(inspection.utcMs)
    inspection.experiment({ ...initialExperiment(entry, inspection.resolvedProfile), massMg: 1e6 })
    whenSolved('trial', entry)
  }

  function showFireball(landscape: boolean) {
    const solution = inspection.thermal
    if (!solution || !flightView) return
    if (inspection.appearance.illumination.mode === 'off')
      inspection.editFlash({ mode: 'physical' })
    // Only the guided launch owns both slots. A manual 1 kg trial must
    // preserve the observer's other lens, shutter and illumination settings.
    if (example.value === 'fireball' && exampleStatus.value === 'loading') {
      inspection.editSurface({ mode: 'both' })
      const a = inspection.appearanceA
      inspection.appearanceB = { ...a, illumination: { ...a.illumination, mode: 'off' } }
    }
    seekFlight(solution.peakMs)
    const direction = sampleFlash(
      solution,
      solution.peakMs,
      flightView.observer,
      inspection.appearance.illumination,
      conditions.value.extinction,
      undefined,
      null,
      blocked,
    ).direction
    if (landscape) {
      inspection.editSurface({ mode: 'both' })
      if (inspection.landscapeBookmark) return
      toggleLandscapeView(inspection, view, direction, scenery.id)
    } else {
      if (direction) {
        view.azimuth = wrap(direction.azimuthDeg)
        view.altitude = Math.max(0, direction.altitudeDeg)
      }
      view.fov = 72
    }
    inspection.follow = inspection.paths = false
  }

  function showLagComparison(utcMs: number) {
    // The camera stays on the same leading ray. B compensates only for
    // motion during the shutter, independently of the Follow control.
    inspection.follow = inspection.paths = inspection.enhanced = false
    seekFlight(utcMs)
    if (!inspection.reading || inspection.utcMs !== utcMs) {
      failExample('The example meteor could not be located at the comparison time.')
      return
    }
    centerMeteor()
    view.fov = minInspectionFov
    const exposure = exposurePresets.video
    inspection.appearanceA = { ...inspection.skyAppearance, exposure }
    inspection.appearanceB = {
      ...inspection.skyAppearance,
      exposure: { ...exposure, tracking: true },
    }
    inspection.appearanceSlot = 'A'
    inspection.appearanceTab = 'inspect'
    inspection.panel = 'appearance'
  }

  function finishAction() {
    const request = pendingAction
    if (!request) return
    if (
      request.entry.id !== inspection.selected?.id ||
      request.revision !== inspection.navigationRevision ||
      request.trial !== inspection.trial ||
      request.slot !== inspection.appearanceSlot ||
      request.panel !== inspection.panel ||
      request.tab !== inspection.illuminationTab ||
      request.conditions !== conditions.value ||
      request.view.azimuth !== view.azimuth ||
      request.view.altitude !== view.altitude ||
      request.view.fov !== view.fov ||
      playing.value
    ) {
      cancelAction()
      return
    }
    if (inspection.pending.length) return
    pendingAction = null
    if (request.action === 'trial') {
      if (inspection.errors.experiment) {
        if (exampleStatus.value === 'loading')
          failExample('The 1 kg experiment could not be calculated.')
        return
      }
      if (inspection.thermal?.model === 'experiment') showFireball(request.tab === 'landscape')
      return
    }
    if (inspection.errors.thermal || !inspection.thermal) {
      failExample('The Thermal flight could not be calculated.')
      return
    }
    if (request.action === 'split') {
      if (inspection.thermal.model !== 'experiment')
        failExample('The timed split could not be calculated.')
      else showLagComparison(inspection.thermal.peakMs)
      return
    }
    if (request.action === 'erosion') {
      showLagComparison(request.entry.utcMs + erosionExampleOffsetMs)
      return
    }
    focusFlight(request.entry, inspection.thermal.peakMs, null)
    if (request.action === 'fireball') tryFireball()
    if (request.action === 'train') {
      inspection.enhanced = true
      beginTrain()
    }
  }
  watch(
    () => [
      inspection.pending,
      inspection.navigationRevision,
      inspection.panel,
      inspection.illuminationTab,
    ],
    finishAction,
  )

  function beginVisit(settings: ObservationBookmark, start: () => void) {
    checkpoint?.depart()
    const saved = priorObservation.value ?? bookmarkObservation()
    const previous = priorObservation.value ? null : underlyingSky()
    scenery.navigate(settings.landscapeId, () => {
      const hasDrafts = !priorObservation.value && drafts('observation').length > 0
      if (!priorObservation.value)
        parkedNavigation = {
          ...nav.save(),
          ...((reconstructed || hasDrafts) && { restoreDrafts: drafts.backup() }),
        }
      priorObservation.value = saved
      links.visit(previous, hasDrafts)
      start()
    })
  }

  function guideSource(): GuideSource | null {
    if (!skyTime || inspection.inspecting || !terrain.value) return null
    const setup = observationSetup()
    return {
      setup,
      request: {
        site: setup.observation.site,
        place: place.value,
        utcMs: skyTime.bookmark().utcMs,
        landscapeId: scenery.id,
        terrain: terrain.value,
        conditions: observing.value,
        layers: { milkyWay: stars.milkyWay, planets: stars.planets, meteors: setup.flights },
      },
      display: {
        appearance: stars.appearance,
        milkyWay: stars.milkyWay,
        planets: stars.planets,
        twinkling: stars.twinklingIntent,
        grassMotion: scenery.grassMotionIntent,
      },
      environment: {
        ...(auroraUI.saved && { aurora: auroraUI.saved }),
        ...(clouds.saved && { clouds: clouds.saved }),
        authored: authored.value,
      },
    }
  }

  const visitMissing = computed(() =>
    opportunity.value
      ? missingLayers(opportunity.value, {
          conditions: conditions.value,
          layers: {
            planets: stars.planets,
            milkyWay: stars.milkyWay,
            meteors: inspection.flightsEnabled,
          },
        })
      : [],
  )
  function enableSubject() {
    if (inspection.inspecting || !opportunity.value) return
    for (const layer of visitMissing.value) {
      if (layer === 'sunlight' || layer === 'moonlight')
        conditions.value = { ...conditions.value, [layer]: true }
      else if (layer === 'meteors') inspection.flightsEnabled = true
      else stars[layer] = true
    }
  }
  watch([opportunity, visitMissing], ([item, missing], [before, previous]) => {
    if (!item || item !== before) return
    if (missing.length && (item.eclipse || watchState.value === 'watching')) {
      const here = skyTime?.bookmark().utcMs
      interruptWatch()
      if (here !== undefined) seek(here, false)
    }
    // A restored switch can clear the original obstruction. Keep real
    // terrain, illumination and cloud limits on that exact opening.
    if (!missing.length && previous?.length && item.visibility !== 'clear') {
      const report = assessConditions(item, sampleOpportunity(item.site, item.utcMs), {
        site: item.site,
        place: item.place,
        utcMs: item.utcMs,
        horizon: 'night',
        conditions: observing.value,
        terrain: terrain.value,
        landscapeId: scenery.id,
      })
      opportunity.value = { ...item, ...report }
    }
  })
  function interruptWatch() {
    if (watchState.value === 'watching') rate.value = 1
    watchState.value = 'idle'
  }
  function pointMoon(fov = view.fov) {
    const item = opportunity.value
    if (!item?.eclipse || !skyTime || !optics.value || inspection.inspecting) return
    camera.cancel()
    moonCamera.following.value = true
    view.fov = fov
    moonCamera.sample(item, optics.value, skyTime.bookmark().utcMs, rate.value <= 1)
    invalidateView()
  }
  function startEclipse() {
    const item = opportunity.value
    if (
      !item?.eclipse ||
      !item.playback ||
      !skyTime ||
      inspection.inspecting ||
      visitMissing.value.length
    )
      return
    const start = item.playback.startUtcMs ?? item.utcMs
    pointMoon()
    watchState.value = 'watching'
    rate.value = eclipseRate(item, start)
    seek(start, true)
  }
  // Keep photographic jumps, both clock scales and Replay inside the
  // existing visit. Ordinary Keep time still retires the current route.
  const lunarVisit = {
    get following() {
      return moonCamera.following.value
    },
    get close() {
      return view.fov <= 10
    },
    get guided() {
      return !!opportunity.value?.eclipse && watchState.value === 'watching'
    },
    setViewport: moonCamera.setViewport,
    reset() {
      pointMoon(moonCamera.wide())
    },
    zoom() {
      pointMoon(view.fov <= 10 ? moonCamera.wide() : lunarCloseFov)
    },
    release() {
      moonCamera.following.value = false
      invalidateView()
    },
    follow() {
      if (moonCamera.following.value) lunarVisit.release()
      else pointMoon()
    },
    seek(utcMs: number) {
      const item = opportunity.value
      if (!item?.eclipse || !skyTime || inspection.inspecting || !Number.isFinite(utcMs)) return
      const target = Math.max(firstInstant, Math.min(lastInstant, utcMs))
      const sequence = item.playback
      if (
        watchState.value === 'watching' &&
        sequence &&
        target >= (sequence.startUtcMs ?? item.utcMs) &&
        target < sequence.endUtcMs
      )
        rate.value = eclipseRate(item, target)
      else interruptWatch()
      camera.cancel()
      lastViewed.value = null
      hits = []
      seek(target, false)
    },
    manualRate(speed: number) {
      if (
        !opportunity.value?.eclipse ||
        inspection.inspecting ||
        !(speed > 0 && Number.isFinite(speed))
      )
        return
      watchState.value = 'idle'
      rate.value = speed
    },
    watch: startEclipse,
  }
  function watchOpportunity() {
    const item = opportunity.value
    if (!item?.playback || inspection.inspecting) return
    if (watchState.value === 'watching') {
      const here = skyTime?.bookmark().utcMs
      interruptWatch()
      if (here !== undefined) seek(here, false)
      return
    }
    if (item.eclipse) return startEclipse()
    if (visitMissing.value.length || item.visibility === 'blocked') return
    camera.cancel()
    Object.assign(view, item.view)
    watchState.value = 'watching'
    rate.value = item.playback.speed
    seek(item.utcMs, true)
  }

  function launchOpportunity(
    item: Opportunity,
    source: GuideSource,
    play: boolean,
    started: () => void,
  ) {
    if (activation.value !== 'idle' || !ready.value || inspection.inspecting || !skyTime) return
    const settings = visitSky(item, source)
    beginVisit(settings, () => {
      cancelWinter()
      selectExample(null)
      priorWinterDisplay = {
        appearance: stars.appearance,
        milkyWay: stars.milkyWay,
        planets: stars.planets,
      }
      applyVisitDisplay(stars, item.origin, source.display)
      exampleStatus.value = 'idle'
      exampleError.value = ''
      opportunity.value = item
      installObservation(settings)
      if (item.eclipse) pointMoon(item.view.fov <= 10 ? item.view.fov : moonCamera.wide())
      if (item.origin === 'local') {
        stars.setTwinklingSuggestion(source.display.twinkling)
        scenery.setGrassMotionSuggestion(source.display.grassMotion)
      }
      links.current.value.baseline = underlyingSky()
      started()
      if (play) watchOpportunity()
    })
  }

  function launchExample(id: ExampleId, onStart?: () => void) {
    if (activation.value !== 'idle') return
    if (!ready.value || (inspection.inspecting && !priorObservation.value)) return
    if (id !== 'demo' && !prepareTerrain(() => launchExample(id, onStart))) return
    const settings = initialObservation(id)
    beginVisit(settings, () => {
      onStart?.()
      startExample(id, settings)
    })
  }
  // The Galactic tour temporarily shows its subject even if it was hidden.
  // Switching examples restores the session preference just like leaving.
  let priorMilkyWay: boolean | null = null
  let priorWinterDisplay: Pick<typeof stars, 'appearance' | 'milkyWay' | 'planets'> | null = null
  function selectExample(id: ExampleId | null) {
    moonCamera.following.value = false
    opportunity.value = null
    watchState.value = 'idle'
    // The composed guide also supplies its own display choices. An ordinary
    // unnamed origin has no scenario display in its return bookmark.
    if (priorWinterDisplay && id !== 'winter') {
      Object.assign(stars, priorWinterDisplay)
      priorWinterDisplay = null
    }
    if (id === 'galaxy') {
      priorMilkyWay ??= stars.milkyWay
      stars.milkyWay = true
    } else if (priorMilkyWay !== null) {
      stars.milkyWay = priorMilkyWay
      priorMilkyWay = null
    }
    if (id === 'winter') {
      priorWinterDisplay ??= {
        appearance: stars.appearance,
        milkyWay: stars.milkyWay,
        planets: stars.planets,
      }
    }
    example.value = id
  }
  let winterRequest: AbortController | undefined
  function cancelWinter() {
    winterRequest?.abort()
    winterRequest = undefined
  }
  onBeforeUnmount(cancelWinter)
  async function prepareWinter(settings: ObservationBookmark) {
    const request = (winterRequest = new AbortController())
    try {
      const scenario = winterSky(settings.lunarEclipses)
      const events = await prepareAuthored(
        scenario.meteors,
        scenario.sky.epochUtcMs,
        request.signal,
      )
      request.signal.throwIfAborted()
      const { opening, presentation } = scenario
      installObservation({
        ...settings,
        authored: events,
        aurora: scenario.aurora!,
        playing: opening.autoplay,
        profile: scenario.sky.profile,
        minimumMg: scenario.sky.minimumMg,
        scenario: { opening, display: presentation },
      })
      links.current.value.baseline = scenario
    } catch (error) {
      if (!request.signal.aborted)
        failExample(error instanceof Error ? error.message : 'The example could not be prepared.')
    } finally {
      if (winterRequest === request) winterRequest = undefined
    }
  }
  function startExample(id: ExampleId, settings: ObservationBookmark) {
    cancelWinter()
    selectExample(id)
    exampleStatus.value = 'loading'
    exampleError.value = ''
    installObservation(settings)
    const { action, model } = examples[id]
    if (action === 'composition') {
      void prepareWinter(settings)
      return
    }
    if (action === 'sky' || action === 'demo') return
    if (action === 'landscapes') {
      const comparison = landscapeExample(settings.seed, settings.conditions)
      if (!comparison) {
        failExample('The southern Geminid could not be located.')
        return
      }
      allSky.value = true
      inspectEntry(comparison.entry, true, comparison.time)
      Object.assign(view, comparison.view)
      return
    }
    const entry = exampleEntry(entryWindow.value?.timeline ?? [], id)
    if (!entry) {
      playing.value = false
      failExample('This version of the simulation could not find the example entry.')
      return
    }
    if (action === 'watch') {
      pinned.value = featuredMeteor(id, featuredFlight.value)
      return
    }
    inspectEntry(entry, true)
    // A synchronous empirical selection already seeks to its exact peak.
    if (action === 'inspect' && model === 'empirical') {
      if (!inspection.active) failExample('The example meteor did not reach luminous onset.')
      return
    }
    // This request owns the final seek even on a warm worker cache.
    focusOnLoad = null
    if (action === 'split') inspection.editBreakup(splitExampleBreakup)
    whenSolved(action, entry)
  }

  function leaveExample(after?: () => void) {
    if (activation.value !== 'idle') return
    const saved = priorObservation.value
    if (!saved) return
    cancelWinter()
    checkpoint?.depart()
    scenery.navigate(saved.landscapeId, () => {
      const navigation = parkedNavigation
      const origin = links.origin()
      endVisit()
      links.leave()
      const record = links.current.value.record
      installObservation(
        origin?.sky && record && !origin.link.diverged && !origin.link.openingEdited
          ? {
              ...saved,
              scenario: { opening: record.scenario.opening, display: origin.sky.presentation },
            }
          : saved,
      )
      if (navigation?.restoreDrafts) {
        reconstructed = true
        navigation.restoreDrafts()
      } else if (
        !record &&
        links.current.value.custom &&
        !links.current.value.openingEdited &&
        !saved.scenario
      )
        scenarioOpening.value = null
      nav.restore(navigation)
      after?.()
    })
  }

  function retryExample() {
    if (example.value && exampleStatus.value === 'failed') launchExample(example.value)
  }

  watch(
    () => inspection.activeBlocked,
    (blocked) => {
      if (blocked && inspection.inspecting) playing.value = false
    },
  )
  // A swap alone holds the pointing of a paused, tracked camera. An explicit
  // tracking change, a new selection or a different UTC releases the lock.
  watch(
    () => [inspection.follow, inspection.tracking, inspection.trainTarget, inspection.selected?.id],
    () => {
      heldDirectionAt = null
    },
    { flush: 'sync' },
  )
  watch(
    () => inspection.follow,
    (follow) => {
      if (follow) camera.cancel()
    },
    { flush: 'sync' },
  )
  watch(aurora, schedule)
  watch(() => auroraUI.display, invalidateView)
  watch(() => clouds.displayField, invalidateView)
  watch(() => clouds.aim?.view, invalidateView, { deep: true })
  watch(
    () => inspection.inspecting,
    (active) => {
      if (active && (clouds.editing || clouds.pending)) clouds.cancel()
    },
  )
  watch(view, invalidateView)
  watch(conditions, invalidateView)
  // Reuse the cached sky and projected guides when only the meteor light changes.
  watch(
    [
      () => inspection.skyEmission,
      () => inspection.selectedEmission,
      () => inspection.appearance,
      () => inspection.skyAppearance,
      environmentalFlashes,
    ],
    schedule,
  )
  // A reset or faster trial may shorten the union while paused near its end.
  watch(
    () => [inspection.stop, inspection.trialStatus] as const,
    ([stop, state]) => {
      if (!inspection.inspecting || focusOnLoad || restoring) return
      if (state === 'calculating' && inspection.current === 'experiment') {
        playing.value = false
        return
      }
      if (inspection.utcMs > stop) seekFlight(stop)
    },
  )
  watch(
    [entriesEnabled, () => inspection.flightsEnabled],
    () => {
      if (installing) return
      cancelAction()
      if (!inspection.flightsEnabled) {
        allSky.value = false
        buffer.reset()
        lastViewed.value = null
        hits = []
      }
      if (!active.value) inspection.dismiss()
      else if (!inspection.flightsEnabled) inspection.leave()
      refreshLayers()
    },
    { flush: 'sync' },
  )
  watch([navigating, fastTrain], ([fast, accelerated]) => {
    if (fast || accelerated) {
      buffer.cancel()
      lastViewed.value = null
      hits = []
    }
    invalidateView()
  })
  function resetPopulation() {
    cancelAction()
    clearRestoration()
    buffer.reset()
    focusOnLoad = null
    lastViewed.value = null
    hits = []
    inspection.navigationRevision++
    inspection.dismiss()
    refreshLayers()
  }
  watch(
    [
      seed,
      minimumMg,
      () => inspection.skyModel,
      () => inspection.profile,
      () => inspection.structure,
    ],
    () => {
      if (!installing) resetPopulation()
    },
    { flush: 'sync' },
  )

  // Changes to the display never replace a witnessed flight or the weather.
  // Batch a seed and a distribution change into one stream replacement.
  function adjustMeteors(
    change: Partial<Omit<MeteorControls, 'originalSeed'>> | 'regenerate' | 'natural' | 'undo',
    done?: () => void,
  ) {
    if (
      !skyTime ||
      inspection.inspecting ||
      installing ||
      activation.value !== 'idle' ||
      travel.editor
    )
      return
    const before = adjustments.value
    const original = before.originalSeed ?? seed.value
    const nextSeed =
      change === 'regenerate'
        ? nextMeteorSeed(seed.value)
        : change === 'natural'
          ? original
          : change === 'undo'
            ? previousSeed.value
            : seed.value
    if (nextSeed === null) return
    const next =
      change === 'natural'
        ? naturalMeteors
        : {
            ...before,
            ...(typeof change === 'object' ? change : {}),
            ...(nextSeed !== original ? { originalSeed: original } : {}),
          }
    const replacement =
      nextSeed !== seed.value ||
      next.activity !== before.activity ||
      next.fireballs !== before.fireballs
    const oldSeed = seed.value
    const revision = observationRevision.value
    ask(
      replacement && !!history.last.value,
      {
        title: 'Change the meteor population?',
        detail:
          'The new population replaces the meteor associated with your previous private study. The study will be cleared.',
        action: 'Change meteors',
      },
      () => {
        if (revision !== observationRevision.value || inspection.inspecting) return
        if (typeof change === 'string')
          previousSeed.value = change === 'regenerate' ? oldSeed : null
        const { originalSeed: _, ...values } = next
        const binding = withMeteorControls(shower.value, nextSeed === original ? values : next)
        rebindStream(binding, minimumMg.value)
        inspection.enhanced = next.brightness === 40
        if (nextSeed !== oldSeed) seed.value = nextSeed
        else if (replacement) resetPopulation()
        else invalidateView()
        done?.()
      },
    )
  }
  const previousSeed = ref<number | null>(null)
  watch(observationRevision, () => (previousSeed.value = null), { flush: 'sync' })
  watch(
    () => [
      inspection.enhanced,
      inspection.follow,
      inspection.paths,
      inspection.showComponents,
      inspection.active,
      inspection.subject,
      inspection.tracking,
      inspection.trainMode,
      inspection.trainRecord,
      inspection.recoveryMode,
      recovery.settings,
      recovery.target,
      recovery.showGaze,
      inspection.trainSettings,
      inspection.trainTarget,
      inspection.flashProbe,
      inspection.solutions,
      inspection.compare,
      inspection.preview,
    ],
    invalidateView,
  )
  watch([playing, rate], (_, [wasPlaying]) => {
    if (watchState.value === 'watching') {
      const item = opportunity.value
      // The eclipse clock can hold its guided rate while paused. A manual
      // rate change still ends guided playback without changing the cursor.
      if (item?.eclipse && skyTime) {
        if (rate.value !== eclipseRate(item, skyTime.bookmark().utcMs)) watchState.value = 'idle'
      } else if (rate.value !== item?.playback?.speed) watchState.value = 'idle'
      else if (!playing.value) interruptWatch()
    }
    if (playing.value && (restoring || focusOnLoad)) cancelDeferredNavigation()
    const now = performance.now()
    // A pause can fall between two rendered frames. Keep the displayed
    // instant stable for a workspace captured before the next paint.
    if (wasPlaying && !playing.value && clock.running) {
      clock.seek(clock.presentedSeconds, now)
      if (skyTime) displayUtc.value = skyTime.bookmark().utcMs
    }
    if (playing.value && !inspection.inspecting) inspection.selected = null
    if (
      playing.value &&
      !wasPlaying &&
      skyTime &&
      inspection.inspecting &&
      skyTime.utc(clock.seconds(now)) >= inspection.stop
    )
      skyTime.seek(inspection.start, now)
    clock.setTransport(playing.value, rate.value, now)
    schedule()
  })

  onBeforeUnmount(() => {
    if (travel.editor) travel.cancel()
    camera.cancel()
    horizons.discard()
    buffer.reset()
    service.close()
  })

  return {
    travel,
    guideSource,
    opportunity,
    lunarVisit,
    visitMissing,
    enableSubject,
    watchState,
    watchOpportunity,
    launchOpportunity,
    nav,
    aurora,
    auroraUI,
    clouds,
    observing,
    // Read once at the last presented instant. Never subscribe the Help
    // overlay or visibility workers to every frame of the playing sky.
    currentOptics() {
      const sky = snapshot.value
      return sky && skyTime && clouds.field
        ? environment(sky, observing.value, skyTime.bookmark().utcMs)
        : optics.value
    },
    stars,
    relationship,
    view,
    allSky,
    example,
    openingComet,
    exampleStatus,
    exampleError,
    visitOrigin,
    featured,
    adjustments,
    previousSeed,
    adjustMeteors,
    authored,
    environmentalFlashes,
    authoring,
    watchAgain,
    applyOpening,
    replayOpening,
    inspectFeatured,
    launchExample,
    leaveExample,
    retryExample,
    tryFireball,
    playing,
    rate,
    seconds,
    skip,
    preparation,
    skyFailure,
    skyTiming: buffer.timing,
    ask,
    confirmation,
    resolveConfirmation,
    protectExample,
    experimentNeedsConfirmation,
    hasInvestigationDrafts: () => !!investigation()?.drafts.length,
    hasObservationDrafts: (applying = false) =>
      drafts('observation').some((d) => !applying || d.editor !== 'setup'),
    userNavigation,
    navigating,
    numerical,
    retrySky,
    ready,
    canvasKey,
    graphics,
    graphicsPhase,
    galaxyStatus: computed(() => (snapshot.value && stars.milkyWay ? galaxy.status.value : 'off')),
    galaxyFallback: computed(() => stars.milkyWay && galaxy.status.value === 'fallback'),
    retryGraphics,
    prepareTerrain,
    terrainStatus: deferred.status,
    terrainPhase: deferred.phase,
    retryTerrain: deferred.retry,
    cancelTerrain: deferred.cancel,
    holdWorkspace,
    holdSettings: (active: boolean) => holdControls('settings', active),
    holdExplore: (active: boolean) => holdControls('explore', active),
    holdComposition: (active: boolean) => holdControls('composition', active),
    previewResources,
    thumbnails,
    holdLibrary: (active: boolean) => holdControls('library', active),
    links,
    onCheckpointBoundary(hooks: NonNullable<typeof checkpoint>) {
      checkpoint = hooks
    },
    underlyingSky,
    holdCamera: (active: boolean) => holdControls('camera', active),
    holdGraphZoom: (active: boolean) => holdControls('graphZoom', active),
    // Read the same cached projection the renderer will use. A settings edit
    // can land between frames while the study is paused at the same UTC.
    currentTrainSample: () => train.value,
    captureScenario,
    captureWorkspace,
    restoreWorkspace,
    restoreReviewedWorkspace,
    activateScenario,
    cancelActivation,
    activation,
    openingProgress,
    scenarioOpening,
    observationSetup,
    observationRevision,
    setupHasSavedWork,
    setupDiscardsWork,
    mapPreparation,
    cancelMap,
    retryMap: () => {
      if (mapPreparation.value?.error) retryMap?.()
    },
    snapshot,
    conditions,
    optics,
    readFlightAssessment: () => flightAssessment.value,
    terrain,
    scenery,
    marker,
    openMap,
    returnToDemo,
    centerRadiant,
    entriesEnabled,
    entryWindow,
    seed,
    minimumMg,
    points,
    inspection,
    inspectEntry,
    restoreExperiment,
    restorationFeedback,
    canRestore,
    restoreLabel,
    resetStudy,
    inspectRecent,
    lastViewed,
    pick,
    jumpPeak,
    recovery,
    beginRecovery,
    leaveRecovery,
    switchObserver,
    toggleTrain,
    beginTrain,
    cancelStudyLaunch,
    leaveTrain,
    frameFlight,
    centerMeteor,
    exitFlight,
    cancelFocus: camera.cancel,
    seekFlight,
  }
}
