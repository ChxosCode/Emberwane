import { defaultLandscape, landscapes, type LandscapeId } from '../landscapes/registry'
import { provideLandscape } from './useLandscape'
import { provideLunarSurface } from './useLunarSurface'
import { provideCelestial, type SavedNavigation } from './useCelestial'
import { provideRadiantStudy } from './useRadiantStudy'
import { skyTurn, separation } from './celestialGeometry'
import { provideStars } from './useStars'
import { useReducedMotion } from './useReducedMotion'
import { provideProtection, sameSettings, useFeedback } from './workProtection'
import { defaultTrain } from '../simulation/trains'
import { computed, provide, onBeforeUnmount, reactive, ref, shallowRef, watch, type Ref } from 'vue'
import { observeAt, type Observation, type SkySnapshot } from '../astronomy/observation'
import { enuToHorizontal, type Horizontal } from '../astronomy/frames'
import type { createRenderer } from '../renderer/renderer'
import { GraphicsError } from '../renderer/skyAssets'
import { useSkyLifecycle } from './useSkyLifecycle'
import { sampleMeteors } from '../simulation'
import type { Entry } from '../simulation/arrivals'
import { createEntryView, directionOf, MINUTE_MS, streamSky, type EntryWindow } from './entries'
import { createFlightView, projectGuide, type SkyPoint } from './flights'
import {
  fitTrajectory,
  longestTrack,
  flightDirection,
  solutionPath,
  viewedFlights,
  type ViewedFlight,
} from './inspectionView'
import { createSkyService, skyServiceKey } from './skyService'
import { createSkyBuffer } from './skyBuffer'
import { modelReason, showerKey } from '../simulation/showers'
import { showerContext } from './shower'
import type { ObservationSetup } from './observationSetup'
import type { Model, MotionSolution } from '../simulation/solutions'
import { useFlightInspection } from './useFlightInspection'
import { initialExperiment } from './useSolutions'
import {
  erosionExampleOffsetMs,
  initialObservation,
  newObservation,
  type ObservationStart,
  type ShowerConfiguration,
  exampleEntry,
  examples,
  exampleObservation,
  landscapeExample,
  splitExampleBreakup,
  type ExampleId,
  type ExampleStatus,
  type ObservationBookmark,
} from './examples'
import { sampleFlash } from '../simulation/illumination'
import { sampleTrain } from '../simulation/trains'
import { createSceneLighting, toggleLandscapeView } from './landscape'
import type { LandscapeLight } from '../renderer/landscape'
import { useExperimentHistory, type SavedExperiment } from './experimentHistory'
import { useRecovery, gazeField, type RecoverySlot, type RecoverySession } from './useRecovery'
import { exposurePresets } from '../simulation/appearance'
import { fitTrain } from './useTrain'
import { branchName, systemTarget } from './breakup'
import { Playback } from './playback'
import { initialView, minInspectionFov, wrap, type View } from './view'
import {
  defaultConditions,
  environment,
  type Conditions,
} from '../simulation/visibility/environment'
import { obstructionFor, terrainMask, terrainBlocks, type Terrain } from './terrain'

export function useObserver(
  canvas: Ref<HTMLCanvasElement | null>,
  startInDemo = false,
  start?: ObservationStart,
) {
  const opening = start ? newObservation(start) : initialObservation('watch')
  const shower = shallowRef(opening.shower)
  provide(showerContext, shower)
  const reducedMotion = useReducedMotion()
  const stars = provideStars(reducedMotion)
  const lunarSurface = provideLunarSurface(invalidateView)
  watch(stars, invalidateView)
  const view = reactive({ ...initialView })
  const seconds = ref(0)
  const playing = ref(true)
  const rate = ref(1)
  const snapshot = shallowRef<SkySnapshot | null>(null)
  // A new sky owns fresh panel drafts even if both applied seeds are unchanged.
  const observationRevision = ref(0)
  const conditions = shallowRef<Conditions>({ ...defaultConditions })
  const optics = computed(() => snapshot.value && environment(snapshot.value, conditions.value))
  const terrain = shallowRef<Terrain | null>(null)
  // Identity changes on each committed mask, including at a paused UTC.
  const obstruction = computed(() => (terrain.value ? obstructionFor(terrain.value) : () => false))
  const blocked = (p: Horizontal) => obstruction.value(p)
  const marker = shallowRef<SkyPoint | null>(null)
  const entriesEnabled = ref(false)
  const allSky = ref(false)
  const example = ref<ExampleId | null>(null)
  const exampleStatus = ref<ExampleStatus>('idle')
  const exampleError = ref('')
  const priorObservation = shallowRef<ObservationBookmark | null>(null)
  let installing = false
  const seed = ref(opening.seed)
  const minimumMg = ref(opening.minimumMg)
  const entryWindow = shallowRef<EntryWindow | null>(null)
  const points = shallowRef<(SkyPoint & { entry: Entry })[]>([])
  const inspection = useFlightInspection(resetExperiment, shower)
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
  const canRestore = computed(
    () => history.last.value !== null && history.compatible(history.last.value),
  )
  let recoverySession: RecoverySession | null = null
  let restoring: SavedExperiment | null = null
  function clearRestoration() {
    history.clear()
    recoverySession = null
    restoring = null
  }
  const recovery = useRecovery(inspection, view, conditions, optics, obstruction)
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
  let focusOnLoad: { entry: Entry; targetMs: number | undefined; from: View | null } | null = null
  const lastViewed = shallowRef<ViewedFlight | null>(null)
  let hits: ViewedFlight[] = []
  let parked: {
    landscapeId: LandscapeId
    observation: Observation
    time: number
    view: View
    rate: number
    playing: boolean
    conditions: Conditions
    enhanced: boolean
    paths: boolean
    flights: boolean
    entries: boolean
    selected: Entry | null
  } | null = null
  const active = computed(() => entriesEnabled.value || inspection.flightsEnabled)
  let sampleEntries: ReturnType<typeof createEntryView> | null = null
  let flightView: ReturnType<typeof createFlightView> | null = null
  // Sample in world space at fractional UTC, independently of camera,
  // aperture visibility, active component and whole-second sky refresh.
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
        )
      : null
  })
  let observation: Observation | null = null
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
        cancelFocus()
        clock.hold('confirmation', performance.now())
      } else {
        clock.release('confirmation', performance.now())
        schedule()
      }
    },
    () =>
      edited() || (!!history.last.value && history.last.value.entry.id === inspection.selected?.id),
    () => canRestore.value,
  )
  function protectExample(commit: () => void) {
    ask(
      !!example.value && exampleStatus.value === 'ready' && (edited() || canRestore.value),
      {
        title: 'Leave this example?',
        detail:
          'Your edits in this example will be discarded. Your previous observation and its saved work will be restored.',
        action: 'Discard example edits',
      },
      commit,
    )
  }
  function beforeLeavingEntry(commit: () => void) {
    ask(
      !!history.last.value && edited(),
      {
        title: 'Replace the saved experiment?',
        detail:
          'Only one experiment can be saved at a time. Leaving this meteor will replace the previously saved settings with your current edits.',
        action: 'Replace saved experiment',
      },
      commit,
    )
  }
  function cancelDeferredNavigation() {
    focusOnLoad = null
    restoring = null
    cancelFocus()
  }
  function userNavigation() {
    cancelDeferredNavigation()
    inspection.navigationRevision++
    if (exampleStatus.value !== 'loading') cancelAction()
  }
  function resetExperiment() {
    clearRestored()
    if (!inspection.inspecting) return
    userNavigation()
    const time = inspection.utcMs
    playing.value = false
    recoverySession = null
    trainOffset = 60_000
    inspection.loop = inspection.follow = false
    inspection.resetEmission()
    inspection.beginAppearance()
    inspection.clearTrain()
    inspection.trainZoom = false
    inspection.resetOriginalModels()
    history.forgetCurrent()
    seekFlight(time)
  }
  let ridge: HTMLImageElement | undefined
  let heldDirectionAt: number | null = null
  let dirty = true
  let focusFrame = 0
  let currentRenderer: Awaited<ReturnType<typeof createRenderer>> | undefined
  const nav = provideCelestial({
    canvas,
    env: optics,
    active,
    view,
    display: stars,
    obstruction,
    inspecting: () => inspection.inspecting,
    move: aimSky,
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
  let parkedNavigation: SavedNavigation | undefined
  function aimSky(to: View) {
    userNavigation()
    const from = { ...view }
    const angle = separation(
      { azimuthDeg: from.azimuth, altitudeDeg: from.altitude },
      { azimuthDeg: to.azimuth, altitudeDeg: to.altitude },
    )
    if (reducedMotion.value) {
      Object.assign(view, to)
      return
    }
    const duration = 300 + (400 * angle) / 180
    const start = performance.now()
    function turnTo(now: number) {
      const t = Math.min(1, Math.max(0, (now - start) / duration))
      Object.assign(view, skyTurn(from, to, t))
      focusFrame = t === 1 ? 0 : requestAnimationFrame(turnTo)
    }
    turnTo(start)
  }
  function cancelFocus() {
    cancelAnimationFrame(focusFrame)
    focusFrame = 0
  }
  function focusFrom(origin: View) {
    if (reducedMotion.value) return
    const target = { ...view }
    const dx = wrap(target.azimuth - origin.azimuth + 180) - 180
    const start = performance.now()
    function advance(now: number) {
      const t = Math.min(1, Math.max(0, (now - start) / 240))
      const fraction = t * t * (3 - 2 * t)
      view.azimuth = wrap(origin.azimuth + dx * fraction)
      view.altitude = origin.altitude + (target.altitude - origin.altitude) * fraction
      view.fov = origin.fov + (target.fov - origin.fov) * fraction
      focusFrame = t === 1 ? 0 : requestAnimationFrame(advance)
    }
    advance(start)
  }

  const {
    ready,
    schedule,
    flushFrame,
    graphics,
    graphicsPhase,
    galaxyStatus,
    retryGraphics,
    canvasKey,
    maxTextureSize,
    publishLandscape,
  } = useSkyLifecycle(canvas, clock, {
    landscapeReady(assets) {
      scenery.installed(assets)
    },
    firstFrame(sky) {
      ridge = sky.assets?.landscape.mask
      recovery.catalog = sky.catalog
      nav.attach(sky.catalog)
      if (!startInDemo) {
        try {
          readTerrain()
        } catch (error) {
          throw new GraphicsError('landscape', error)
        }
        installObservation(opening)
      }
      draw(sky)
    },
    invalidate: invalidateView,
    draw,
    suspend(graphicsLost) {
      cancelFocus()
      if (graphicsLost) {
        scenery.interrupt()
        lunarSurface.interrupt()
      }
      if (graphicsLost && exampleStatus.value !== 'loading') cancelDeferredNavigation()
    },
  })

  const scenery = provideLandscape({
    view,
    reducedMotion: () => reducedMotion.value,
    terrain: () => terrain.value,
    maskImage: () => ridge,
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
        userNavigation()
        clock.hold('landscape', performance.now())
      } else {
        clock.release('landscape', performance.now())
        invalidateView()
      }
    },
    apply(assets, mask) {
      publishLandscape(assets)
      ridge = assets.mask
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
  })
  // A paused sky with the meteor layers off otherwise reuses the current
  // pixels when the rate changes. Update its fast-forward attenuation too.
  watch(() => (scenery.grassMotion ? rate.value : null), invalidateView)
  function holdWorkspace(active: boolean) {
    if (active) clock.hold('workspace', performance.now())
    else {
      clock.release('workspace', performance.now())
      schedule()
    }
  }

  function holdSettings(active: boolean) {
    if (active) {
      cancelFocus()
      clock.hold('settings', performance.now())
    } else {
      clock.release('settings', performance.now())
      invalidateView()
    }
  }

  // Resolve the mask before leaving a working demo or committing setup.
  function readTerrain() {
    if (!terrain.value) {
      const definition = landscapes[scenery.id]
      terrain.value = terrainMask(ridge!, definition.projection, definition.centerAzimuthDeg)
    }
  }

  function invalidateView() {
    dirty = true
    schedule()
  }

  // Keep the physical flight clock at full precision. The static sky is
  // reoriented in whole-second steps and the entry readout refreshes at 10 Hz.
  function sampleMap(time: number, force = false) {
    if (!observation) return
    const utcMs = observation.epochUtcMs + time * 1000
    const tick = Math.floor(time)
    if (force || tick !== seconds.value || !snapshot.value) {
      seconds.value = tick
      const sky = observeAt(observation, tick, shower.value)
      snapshot.value = active.value ? streamSky(sky, shower.value) : sky
      dirty = true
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
      )
    }
    if (inspection.inspecting && flightView) {
      inspection.utcMs = utcMs
      const reading = inspection.subject
        ? flightView.observer.measureSolution(inspection.subject, utcMs)
        : null
      inspection.reading = reading
      inspection.trainSample = train.value
      inspection.flashField = flash.value?.field ?? null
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
      observation && terrain.value && inspection.flightsEnabled
        ? {
            site: observation.site,
            ...configuration.value,
            terrain: terrain.value,
          }
        : null,
    )
  }
  function refreshLayers() {
    configureSky()
    resumeClock(performance.now())
    entryWindow.value = null
    points.value = []
    sampleEntries =
      observation && active.value
        ? createEntryView(
            observation.site,
            observation.epochUtcMs,
            seed.value,
            !numerical.value,
            shower.value,
          )
        : null
    flightView =
      observation && inspection.flightsEnabled
        ? createFlightView(observation.site, seed.value, shower.value)
        : null
    if (observation) sampleMap(clock.seconds(performance.now()), true)
    invalidateView()
  }

  // Hold the wall-clock anchor during a missing interval. Waiting for a worker
  // must never advance the requested UTC, including after a seek while playing.
  function resumeClock(now: number) {
    preparation.value = 'ready'
    clock.release('numerical', now)
  }
  function retrySky() {
    buffer.reset()
    service.restart()
    invalidateView()
  }

  function draw(renderer: Awaited<ReturnType<typeof createRenderer>>) {
    currentRenderer = renderer
    const now = performance.now()
    let time = clock.seconds(now)
    if (observation && inspection.inspecting && playing.value) {
      const utcMs = observation.epochUtcMs + time * 1000
      const cursor = inspection.cursor(utcMs)
      if (cursor.utcMs !== utcMs || cursor.finished) {
        time = (cursor.utcMs - observation.epochUtcMs) / 1000
        clock.seek(time, now)
        if (cursor.finished) {
          clock.setTransport(false, rate.value, now)
          playing.value = false
        }
      }
    }

    let motions: readonly MotionSolution[] | null = null
    if (
      observation &&
      numerical.value &&
      !navigating.value &&
      !fastTrain.value &&
      !inspection.recoveryMode
    ) {
      motions = buffer.read(observation.epochUtcMs + time * 1000, minimumMg.value, playing.value)
      if (!motions) {
        clock.hold('numerical', now)
        preparation.value = buffer.failed() ? 'failed' : 'waiting'
      } else resumeClock(now)
    } else resumeClock(now)

    const previous = entryWindow.value
    if (observation) sampleMap(time)
    else seconds.value = Math.floor(time)
    if (dirty) {
      renderer.setView(
        view,
        snapshot.value,
        optics.value,
        relationship.active ? null : inspection.preview,
      )
      lunarSurface.frame(optics.value, renderer)
      const surface = canvas.value
      if (surface && inspection.inspecting) {
        inspection.viewportHeight = inspection.preview?.height ?? surface.clientHeight
        inspection.resolutionScale = surface.width / Math.max(1, surface.clientWidth)
      }
    }
    if (observation) {
      renderer.setSceneTime(
        observation.epochUtcMs + time * 1000,
        rate.value,
        stars,
        scenery.grassMotion,
      )
      const radiant = snapshot.value?.radiant
      if (radiant && !blocked(radiant)) {
        const point = renderer.project(radiant, true)
        if (marker.value?.x !== point?.x || marker.value?.y !== point?.y) marker.value = point
      } else marker.value = null
    } else {
      marker.value = null
    }
    if (observation && entryWindow.value && (dirty || previous !== entryWindow.value)) {
      const projected = []
      if (entriesEnabled.value && !inspection.inspecting) {
        for (const entry of entryWindow.value.recent) {
          const direction = directionOf(entry, observation.site)
          const point = blocked(direction) ? null : renderer.project(direction)
          if (point) projected.push({ ...point, entry })
        }
      }
      points.value = projected
    }

    if (observation && flightView) {
      const utcMs = observation.epochUtcMs + time * 1000
      const light =
        numerical.value || fastTrain.value || inspection.recoveryMode || !inspection.flightsEnabled
          ? {
              flights: motions ?? [],
              observer: flightView.observer,
              utcMs,
              enhanced: inspection.enhanced,
            }
          : flightView.sample(utcMs, minimumMg.value, inspection.enhanced)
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
            hit.mag < lastViewed.value.mag)
        )
          lastViewed.value = hit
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
      renderer.render(
        [],
        {
          ...light,
          // A pending or failed trial has no valid foreground. Suppress the
          // corresponding original as well, so it cannot pass for that trial.
          flights:
            inspection.inspecting && !selected
              ? light.flights.filter((flight) => flight.entry.id !== inspection.selected?.id)
              : light.flights,
          selected,
          emission: inspection.skyEmission,
          emissionFor: inspection.skyEmissionFor,
          selectedEmission: inspection.selectedEmission,
          appearance: inspection.inspecting ? inspection.appearance : inspection.skyAppearance,
          blocked: obstruction.value,
        },
        inspection.trainSample,
        inspection.flashField,
        landscape.value,
        recovery.preview,
      )
    } else if (!observation || dirty || clock.running) {
      nav.render(renderer, [], null)
      renderer.render(observation ? [] : sampleMeteors(time))
    }
    if (exampleStatus.value === 'loading' && !pendingAction) {
      if (preparation.value === 'failed') failExample('The example sky could not be calculated.')
      else if (preparation.value === 'ready') {
        history.begin()
        exampleStatus.value = 'ready'
      }
    }
    dirty = false
    if (clock.running) schedule()
    return time
  }

  function skip(delta: number) {
    if (inspection.inspecting) {
      seekFlight(inspection.utcMs + delta)
      return
    }
    inspection.navigationRevision++
    inspection.dismiss()
    lastViewed.value = null
    hits = []
    const now = performance.now()
    clock.seek(clock.seconds(now) + delta, now)
    if (observation) sampleMap(clock.seconds(now), true)
    schedule()
  }

  function seekFlight(utcMs: number, play = false) {
    if (play && inspection.activeBlocked) return
    cancelDeferredNavigation()
    inspection.navigationRevision++
    if (!observation) return
    if (inspection.inspecting) utcMs = Math.min(inspection.stop, Math.max(inspection.start, utcMs))
    const now = performance.now()
    playing.value = play
    clock.setTransport(play, rate.value, now)
    clock.seek((utcMs - observation.epochUtcMs) / 1000, now)
    sampleMap(clock.seconds(now), true)
    invalidateView()
  }

  function rememberExperiment() {
    if (!inspection.inspecting) return
    if (inspection.recoveryMode) recoverySession = recovery.save(rate.value)
    if (inspection.trainMode) trainOffset = inspection.utcMs - inspection.thermal!.endMs
    history.remember(
      flightBookmark?.utcMs ?? inspection.utcMs,
      flightBookmark?.view ?? view,
      recoverySession,
      trainOffset,
    )
  }

  function restoreExperiment() {
    const saved = history.last.value
    if (saved && observation && history.compatible(saved))
      inspectEntry(saved.entry, true, saved.utcMs, saved)
  }

  function inspectEntry(
    entry: Entry,
    asFlight = inspection.flightsEnabled,
    targetMs?: number,
    saved?: SavedExperiment,
  ) {
    const identity = showerKey(shower.value)
    const visit = () => {
      if (
        identity !== showerKey(shower.value) ||
        entry.showerId !== shower.value.id ||
        entry.showerVersion !== shower.value.version ||
        (saved && !history.compatible(saved))
      )
        return
      visitEntry(entry, asFlight, targetMs, saved)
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
  ) {
    if (!observation) return
    cancelAction()
    cancelFocus()
    const from = asFlight && !parked && playing.value ? { ...view } : null
    if (asFlight && !parked) {
      parked = {
        landscapeId: scenery.id,
        observation,
        time: clock.seconds(performance.now()),
        view: { ...view },
        rate: rate.value,
        playing: playing.value,
        conditions: conditions.value,
        enhanced: inspection.enhanced,
        paths: inspection.paths,
        flights: inspection.flightsEnabled,
        entries: entriesEnabled.value,
        selected: inspection.selected,
      }
      rate.value = 0.1
      view.fov = 30
      inspection.paths = true
    }
    // A fading entry may precede the starting instant of the first minute.
    if (entry.utcMs < observation.epochUtcMs) {
      const minutes = Math.ceil((observation.epochUtcMs - entry.utcMs) / MINUTE_MS)
      observation = { ...observation, epochUtcMs: observation.epochUtcMs - minutes * MINUTE_MS }
      sampleEntries = createEntryView(
        observation.site,
        observation.epochUtcMs,
        seed.value,
        !numerical.value,
        shower.value,
      )
    }
    focusOnLoad = null
    rememberExperiment()
    recoverySession = null
    restoring = null
    trainOffset = 60_000
    inspection.select(entry, asFlight)
    history.begin()
    // A crossing just before a minute boundary can peak in the next minute.
    // Keep its original neighbors while the live clock and markers advance.
    if (inspection.inspecting && sampleEntries && snapshot.value) {
      inspection.entryMinute = sampleEntries(
        entry.utcMs,
        snapshot.value.solarLongitudeJ2000Deg,
        minimumMg.value,
      ).timeline
    }
    if (inspection.inspecting && !flightView)
      flightView = createFlightView(observation.site, seed.value, shower.value)
    if (saved) {
      inspection.panel = null
      inspection.follow = inspection.loop = false
      recoverySession = saved.recovery
      trainOffset = saved.trainOffsetMs
      history.apply(saved)
      restoring = saved
      // Do not clamp to a shorter reference trajectory while the trial solves.
      playing.value = false
      const now = performance.now()
      clock.setTransport(false, rate.value, now)
      clock.seek((saved.utcMs - observation.epochUtcMs) / 1000, now)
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
      clock.seek(((targetMs ?? entry.utcMs) - observation.epochUtcMs) / 1000, now)
      sampleMap(clock.seconds(now), true)
      invalidateView()
      return
    }
    focusFlight(entry, targetMs, from)
  }
  function finishRestoration() {
    const saved = restoring
    if (
      !saved ||
      !history.compatible(saved) ||
      inspection.pending.length ||
      inspection.selected?.id !== saved.entry.id
    )
      return
    restoring = null
    if (inspection.trialStatus === 'failed') inspection.panel = 'experiment'
    else if (saved.model !== 'empirical' && inspection.errors[saved.model])
      inspection.panel = 'info'
    else {
      inspection.activate(saved.model)
      restored('Experiment restored')
    }
    Object.assign(view, saved.view)
    seekFlight(saved.utcMs)
  }
  watch(() => inspection.pending, finishRestoration)
  watch(() => inspection.activationRevision, cancelDeferredNavigation, { flush: 'sync' })
  watch(
    [() => inspection.panel, () => inspection.trial, conditions],
    () => {
      if (inspection.inspecting && (focusOnLoad || restoring)) cancelDeferredNavigation()
    },
    { flush: 'sync' },
  )

  function focusFlight(entry: Entry, targetMs: number | undefined, from: View | null) {
    if (!observation) return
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
    const direction = visible ?? inspection.reading ?? directionOf(entry, observation.site)
    view.azimuth = direction.azimuthDeg
    view.altitude = Math.max(0, direction.altitudeDeg)
    if (from) focusFrom(from)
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
    if (!canvas.value || inspection.inspecting || !observation || !currentRenderer) return
    // A return from inspection or a new bearing can precede its scheduled
    // draw. Resolve that frame before testing the projected sky positions.
    if (dirty) flushFrame()
    const { clientWidth: w, clientHeight: h } = canvas.value
    const hit = hits.find((p) => Math.hypot(x - (p.x * w) / 100, y - (p.y * h) / 100) < 20)
    if (hit && inspection.flightsEnabled && !nav.identifying) {
      inspectRecent(hit)
      return
    }
    nav.pick(currentRenderer, x, y, touch)
  }

  function exitFlight(restore: boolean) {
    beforeLeavingEntry(() => {
      const original = parked
      if (restore && original) scenery.navigate(original.landscapeId, () => finishExit(true))
      else {
        scenery.cancel()
        finishExit(restore)
      }
    })
  }
  function finishExit(restore: boolean) {
    const saved = parked
    if (!saved) return
    cancelAction()
    focusOnLoad = null
    cancelFocus()
    parked = null
    rememberExperiment()
    restoring = recoverySession = flightBookmark = recoveryEpoch = null
    inspection.dismiss()
    const now = performance.now()
    if (restore) {
      observation = saved.observation
      Object.assign(view, saved.view)
      conditions.value = saved.conditions
      entriesEnabled.value = saved.entries
      inspection.flightsEnabled = saved.flights
      inspection.selected = saved.selected
      clock.seek(saved.time, now)
    } else {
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
    )
  }

  function centerMeteor() {
    cancelDeferredNavigation()
    const reading = trackingDirection()
    if (reading)
      Object.assign(view, {
        azimuth: reading.azimuthDeg,
        altitude: Math.max(0, reading.altitudeDeg),
      })
  }

  function frameFlight() {
    cancelDeferredNavigation()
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
  let flightBookmark: {
    utcMs: number
    view: View
    rate: number
    paths: boolean
    components: boolean
    follow: boolean
    loop: boolean
  } | null = null
  let trainOffset = 60_000
  function bookmarkFlight() {
    cancelFocus()
    flightBookmark = {
      utcMs: inspection.utcMs,
      view: { ...view },
      rate: rate.value,
      paths: inspection.paths,
      components: inspection.showComponents,
      follow: inspection.follow,
      loop: inspection.loop,
    }
  }
  function beginTrain() {
    if (!inspection.canStudy) return
    if (!inspection.thermal || inspection.trainMode || inspection.recoveryMode) return
    bookmarkFlight()
    if (!inspection.trainEnabled) {
      trainOffset = 60_000
      inspection.trainZoom = false
      inspection.trainTarget = 'centroid'
    }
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
    flightBookmark = null
    trainOffset = inspection.utcMs - inspection.thermal!.endMs
    inspection.trainMode = false
    inspection.panel = null
    if (remove) inspection.clearTrain()
    inspection.follow = saved.follow
    inspection.paths = saved.paths
    inspection.showComponents = saved.components
    inspection.loop = saved.loop
    rate.value = saved.rate
    Object.assign(view, saved.view)
    seekFlight(inspection.utcMs <= inspection.flightStop ? inspection.utcMs : saved.utcMs)
  }
  let recoveryEpoch: Observation | null = null
  let previousPanel: typeof inspection.panel = null
  function beginRecovery() {
    if (!inspection.canStudy) return
    if (!observation || inspection.recoveryMode || inspection.trainMode || !inspection.thermal)
      return
    bookmarkFlight()
    previousPanel = inspection.panel === 'after' ? null : inspection.panel
    recoveryEpoch = observation
    inspection.recoveryMode = true
    // Playback clamps negative seconds. Move the time origin back a whole
    // minute when necessary, preserving stellar animation and absolute UTC.
    if (inspection.start < observation.epochUtcMs)
      observation = { ...observation, epochUtcMs: observation.epochUtcMs - MINUTE_MS }
    buffer.cancel()
    inspection.panel = null
    inspection.paths = inspection.showComponents = inspection.loop = inspection.follow = false
    if (
      recoverySession?.entryId === inspection.thermal.entry.id &&
      recoverySession.showerKey === showerKey(shower.value)
    ) {
      rate.value = recoverySession.rate
      seekFlight(recovery.restore(recoverySession))
    } else resetStudy()
  }
  function resetStudy() {
    if (!inspection.recoveryMode || !inspection.thermal) return
    recoverySession = null
    recovery.initialize()
    rate.value = 1
    seekFlight(inspection.thermal.peakMs)
  }
  function leaveRecovery() {
    const saved = flightBookmark
    if (!saved || !inspection.recoveryMode) return
    recoverySession = recovery.save(rate.value)
    flightBookmark = null
    if (recoveryEpoch) observation = recoveryEpoch
    recoveryEpoch = null
    inspection.recoveryMode = false
    recovery.beams = noBeams
    inspection.panel = previousPanel
    inspection.follow = saved.follow
    inspection.paths = saved.paths
    inspection.showComponents = saved.components
    inspection.loop = saved.loop
    rate.value = saved.rate
    Object.assign(view, saved.view)
    seekFlight(
      inspection.utcMs >= inspection.start && inspection.utcMs <= inspection.flightStop
        ? inspection.utcMs
        : saved.utcMs,
    )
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
    inspection.follow = false
    nav.centeredRadiant = true
    view.azimuth = radiant.azimuthDeg
    view.altitude = radiant.altitudeDeg
  }

  function bookmarkObservation(): ObservationBookmark {
    return {
      landscapeId: scenery.id,
      observation,
      time: clock.seconds(performance.now()),
      playing: playing.value,
      rate: rate.value,
      view: { ...view },
      conditions: conditions.value,
      entries: entriesEnabled.value,
      flights: inspection.flightsEnabled,
      ...configuration.value,
      allSky: allSky.value,
      selected: inspection.selected,
      recent: lastViewed.value,
      paths: inspection.paths,
      enhanced: inspection.enhanced,
      spectral: inspection.skySpectral,
      optics: inspection.skyOptics,
      experiment: history.last.value,
    }
  }

  // Replace all fields as one transaction. Layer and population watchers
  // must not clear a just-restored experiment or start an intermediate sky.
  function installObservation(saved: ObservationBookmark) {
    const unsupported = modelReason(saved.shower, saved.model)
    if (unsupported) throw new RangeError(unsupported)
    cancelFocus()
    nav.restore()
    pendingAction = null
    parked = focusOnLoad = flightBookmark = recoveryEpoch = null
    clearRestoration()
    inspection.navigationRevision++
    inspection.dismiss()
    hits = []
    buffer.reset()
    installing = true
    try {
      shower.value = saved.shower
      observation = saved.observation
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
      lastViewed.value = saved.recent
      history.last.value =
        saved.experiment && history.compatible(saved.experiment) ? saved.experiment : null
      Object.assign(view, saved.view)
      playing.value = saved.playing
      rate.value = saved.rate
      const now = performance.now()
      clock.setTransport(saved.playing, saved.rate, now)
      clock.seek(saved.time, now)
      seconds.value = Math.floor(saved.time)
      snapshot.value = null
      refreshLayers()
      observationRevision.value++
    } finally {
      installing = false
    }
  }

  function observationSetup(): ObservationSetup {
    const fallback = exampleObservation('watch')
    return {
      ...configuration.value,
      observation: observation ?? {
        ...fallback,
        epochUtcMs: shower.value.guide.chicagoUtcMs ?? fallback.epochUtcMs,
      },
      landscapeId: scenery.id,
      conditions: conditions.value,
      entries: entriesEnabled.value,
      flights: !observation || inspection.flightsEnabled,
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
  function openMap(settings: ObservationSetup, committed?: () => void) {
    const unsupported = modelReason(settings.shower, settings.model)
    if (unsupported) throw new RangeError(unsupported)
    if (!settings.shower.massThresholds.includes(settings.minimumMg))
      throw new RangeError('Invalid minimum mass for this shower')
    const next = settings.shower.name
    const lost: string[] = []
    if (history.last.value || edited())
      lost.push('your saved ' + shower.value.singular + ' experiment')
    if (priorObservation.value?.experiment)
      lost.push(
        'the saved ' +
          priorObservation.value.shower.singular +
          ' experiment in your previous observation',
      )
    ask(
      setupHasSavedWork.value,
      {
        title: 'Change the observation?',
        detail:
          'Opening ' + next + ' will discard ' + lost.join(' and ') + '. This cannot be undone.',
        action: 'Open ' + next,
      },
      () => {
        readTerrain()
        const previous = bookmarkObservation()
        const original = priorObservation.value ?? previous
        scenery.switchTo(settings.landscapeId, () => {
          if (!original.observation && startInDemo) demo = original
          endVisit()
          installObservation({
            ...settings,
            time: 0,
            rate: 1,
            playing: previous.playing,
            view: previous.view,
            allSky: false,
            selected: null,
            recent: null,
            experiment: null,
          })
          centerRadiant()
          committed?.()
        })
      },
    )
  }

  function returnToDemo() {
    ask(
      setupHasSavedWork.value,
      {
        title: 'Return to the demo?',
        detail: 'Leaving this observation will discard your saved experiment.',
        action: 'Discard saved experiment',
      },
      finishReturnToDemo,
    )
  }
  function finishReturnToDemo() {
    scenery.navigate(defaultLandscape, restoreDemo)
  }
  function restoreDemo() {
    const original = priorObservation.value
    const destination = original && !original.observation ? original : demo
    if (!destination) return
    endVisit()
    installObservation(destination)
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
    cancelFocus()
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

  function launchExample(id: ExampleId, onStart?: () => void) {
    if (!ready.value || (inspection.inspecting && !priorObservation.value)) return
    readTerrain()
    const saved = priorObservation.value ?? bookmarkObservation()
    const settings = initialObservation(id)
    scenery.navigate(settings.landscapeId, () => {
      if (!priorObservation.value) parkedNavigation = nav.save()
      priorObservation.value = saved
      onStart?.()
      startExample(id, settings)
    })
  }
  // The Galactic tour temporarily shows its subject even if it was hidden.
  // Switching examples restores the session preference just like leaving.
  let priorMilkyWay: boolean | null = null
  function selectExample(id: ExampleId | null) {
    if (id === 'galaxy') {
      priorMilkyWay ??= stars.milkyWay
      stars.milkyWay = true
    } else if (priorMilkyWay !== null) {
      stars.milkyWay = priorMilkyWay
      priorMilkyWay = null
    }
    example.value = id
  }
  function startExample(id: ExampleId, settings: ObservationBookmark) {
    selectExample(id)
    exampleStatus.value = 'loading'
    exampleError.value = ''
    installObservation(settings)
    const { action, model } = examples[id]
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
    if (action === 'watch') return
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
    const saved = priorObservation.value
    if (!saved) return
    scenery.navigate(saved.landscapeId, () => {
      const navigation = parkedNavigation
      endVisit()
      installObservation(saved)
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
  watch(
    [
      seed,
      minimumMg,
      () => inspection.skyModel,
      () => inspection.profile,
      () => inspection.structure,
    ],
    () => {
      if (installing) return
      cancelAction()
      clearRestoration()
      buffer.reset()
      focusOnLoad = null
      lastViewed.value = null
      hits = []
      inspection.dismiss()
      refreshLayers()
    },
    { flush: 'sync' },
  )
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
    if (playing.value && (restoring || focusOnLoad)) cancelDeferredNavigation()
    const now = performance.now()
    if (playing.value && !inspection.inspecting) inspection.selected = null
    if (
      playing.value &&
      !wasPlaying &&
      observation &&
      inspection.inspecting &&
      observation.epochUtcMs + clock.seconds(now) * 1000 >= inspection.stop
    )
      clock.seek((inspection.start - observation.epochUtcMs) / 1000, now)
    clock.setTransport(playing.value, rate.value, now)
    schedule()
  })

  onBeforeUnmount(() => {
    cancelFocus()
    buffer.reset()
    service.close()
  })

  return {
    nav,
    relationship,
    view,
    allSky,
    example,
    exampleStatus,
    exampleError,
    launchExample,
    leaveExample,
    retryExample,
    tryFireball,
    playing,
    rate,
    seconds,
    skip,
    preparation,
    skyTiming: buffer.timing,
    confirmation,
    resolveConfirmation,
    protectExample,
    userNavigation,
    navigating,
    numerical,
    retrySky,
    ready,
    canvasKey,
    graphics,
    graphicsPhase,
    galaxyFallback: computed(() => stars.milkyWay && galaxyStatus.value === 'fallback'),
    retryGraphics,
    readTerrain,
    holdWorkspace,
    holdSettings,
    observationSetup,
    observationRevision,
    setupHasSavedWork,
    snapshot,
    conditions,
    optics,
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
    leaveTrain,
    frameFlight,
    centerMeteor,
    exitFlight,
    cancelFocus,
    seekFlight,
  }
}
