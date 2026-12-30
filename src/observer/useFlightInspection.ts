import type { AirProfile } from '../simulation/optics/profile'
import { sameSettings } from './workProtection'
import type { PreviewRect } from './view'
import { emptyAuthored, type AuthoredSky, type AppliedMeteor } from './authoredSky'
import { computed, reactive, ref, shallowRef, watch, type Ref } from 'vue'
import { resolveMaterial } from '../simulation/materials'
import type { Entry } from '../simulation/arrivals'
import { createFlight } from '../simulation/flights/model'
import { LIGHT_HISTORY_MS } from '../simulation/flights/exposure'
import type { FlightReading } from '../simulation/flights/observer'
import type { SkyModel, SkyPeak } from './skyReport'
import { structuralSettings } from '../simulation/fragmentation/settings'
import {
  assertEntryShower,
  geminidShower,
  initialChoices,
  modelReason,
  resolveDefaults,
  showerKey,
  type ProfileChoice,
  type ShowerDefinition,
  type StructureChoice,
} from '../simulation/showers'
import { componentSolution, type Model } from '../simulation/solutions'
import type { PathGuide, SkyPoint } from './flights'
import { useTimelineSteps } from './timelineSteps'
import {
  useSolutions,
  thermalLabel,
  type SolutionRestore,
  type PreparedFlight,
} from './useSolutions'
import { useAppearance } from './useAppearance'
import { preparationMs } from './useRecovery'
import { useTrain, trainDurationS } from './useTrain'
import { compileEmission, emissionProfiles, type EmissionSettings } from '../simulation/emission'
import {
  compileComposition,
  compositionProfiles,
  type CompositionSettings,
} from '../simulation/composition'
import { compileMaterialEmission } from '../simulation/emission/composition'
import type { ElementGraph, ElementMetric } from './elementPlot'

export type EmissionTab = 'spectrum' | 'composition' | 'evolution'

export interface PeakPoint extends SkyPoint {
  model: Model
  utcMs: number
}
export type InspectorPanel =
  | 'flight'
  | 'observation'
  | 'summary'
  | 'conditions'
  | 'experiment'
  | 'breakup'
  | 'emission'
  | 'appearance'
  | 'after'
  | 'illumination'
  | 'info'
  | 'material'
  | 'entry'
  | null
export function useFlightInspection(
  onResetTrial?: () => void,
  shower: Readonly<Ref<ShowerDefinition>> = shallowRef(geminidShower),
  authored: Readonly<Ref<AuthoredSky>> = shallowRef(emptyAuthored),
  air?: Readonly<Ref<AirProfile | null>>,
) {
  const selected = shallowRef<Entry | null>(null)
  const applied = computed(() =>
    selected.value ? authored.value.find(selected.value.id) : undefined,
  )
  const sourceShower = computed(() => applied.value?.shower ?? shower.value)
  const navigationRevision = ref(0)
  const initial = initialChoices(shower.value)
  const structure = ref<StructureChoice>(initial.structure)
  const profile = ref<ProfileChoice>(initial.profile)
  const populationId = computed(
    () => selected.value?.populationId ?? shower.value.primaryPopulationId,
  )
  const defaults = computed(() =>
    resolveDefaults(
      sourceShower.value,
      populationId.value,
      applied.value?.definition.profile ?? profile.value,
      applied.value ? 'intact' : structure.value,
    ),
  )
  const resolvedProfile = computed(() => defaults.value.profile)
  const resolvedStructure = computed(() => defaults.value.structure)
  const material = computed(() =>
    selected.value ? resolveMaterial(selected.value, resolvedProfile.value) : null,
  )
  const skyModel = ref<SkyModel>(shower.value.defaults.model)
  function unsupportedReason(model: Model) {
    return modelReason(
      sourceShower.value,
      model === 'experiment' ? 'thermal' : model,
      selected.value?.populationId,
    )
  }
  const thermalReason = computed(() => unsupportedReason('thermal'))
  // Spectra are independent of the physical worker jobs. A local edit follows
  // the selected entry across model and component changes, just for this visit.
  const skySpectral = ref(false)
  const spectral = ref(false)
  const emissionDefaults = computed(() => emissionProfiles[defaults.value.emission])
  const emissionSettings = shallowRef<EmissionSettings>(emissionDefaults.value)
  const spectra = computed(
    () =>
      new Map(
        shower.value.populations.map(({ id }) => [
          id,
          compileEmission(emissionProfiles[resolveDefaults(shower.value, id).emission]),
        ]),
      ),
  )
  function skyEmissionFor(id: string) {
    return skySpectral.value ? spectra.value.get(id) : undefined
  }
  const skyEmission = computed(() => skyEmissionFor(shower.value.primaryPopulationId))
  const emission = computed(() =>
    sourceShower.value === shower.value && emissionSettings.value === emissionDefaults.value
      ? spectra.value.get(populationId.value)!
      : compileEmission(emissionSettings.value),
  )
  const emissionTab = ref<EmissionTab>('spectrum')
  const useMaterial = ref(false)
  const compositionSettings = shallowRef<CompositionSettings>(
    compositionProfiles[defaults.value.composition],
  )
  const elementMetric = ref<ElementMetric | null>(null)
  function resetEmission() {
    emissionSettings.value = emissionDefaults.value
    spectral.value = skySpectral.value
    compositionSettings.value = compositionProfiles[defaults.value.composition]
    emissionTab.value = 'spectrum'
    useMaterial.value = false
    elementMetric.value = null
  }
  // Anchor navigation to the original sky prediction even when inspection
  // changes the photometry, shell, model or playhead.
  const skyPeak = shallowRef<SkyPeak | null>(null)
  const selectedFlight = computed(
    () =>
      skyPeak.value ??
      applied.value?.solution ??
      (selected.value && skyModel.value === 'empirical' && !unsupportedReason('empirical')
        ? createFlight(selected.value, shower.value)
        : null),
  )
  const entryMinute = shallowRef<readonly Entry[]>([])
  const inspecting = ref(false)
  const reading = shallowRef<FlightReading | null>(null)
  const utcMs = ref(0)
  const guides = shallowRef<PathGuide[]>([])
  const peakPoints = shallowRef<PeakPoint[]>([])
  const head = shallowRef<SkyPoint | null>(null)
  const follow = ref(false),
    loop = ref(false),
    paths = ref(false),
    enhanced = ref(false),
    flightsEnabled = ref(false)
  const compare = ref(false)
  const panel = ref<InspectorPanel>(null)
  const preview = shallowRef<PreviewRect | null>(null)
  const tracks = useSolutions(onResetTrial, sourceShower)
  const experimentReason = computed(
    () =>
      thermalReason.value ??
      (tracks.outsideTrialRange.value
        ? 'This entry is outside the supported trial range. Its original models remain available.'
        : null),
  )
  const canCompare = computed(() => {
    const supported = (['empirical', 'classical', 'thermal'] as const).filter(
      (model) => !unsupportedReason(model),
    )
    return supported.length > 1 || !!tracks.trial.value
  })
  watch(canCompare, (enabled) => {
    if (!enabled) compare.value = false
  })
  const looks = useAppearance(air)
  // Rendering and detection always retain the root. A component selection
  // only changes the diagnostics, plot and tracked point.
  const componentId = ref('')
  const tracking = ref<'leader' | 'remnant' | 'centroid'>('leader')
  const subject = computed(() => {
    const event = tracks.active.value
    return event && componentId.value
      ? (componentSolution(event, componentId.value) ?? event)
      : event
  })
  // Compile once per physical solution and recipe. Diagnostics can follow a
  // single group while the renderer keeps every branch of the original event.
  const thermal = computed(() => {
    const s = tracks.active.value
    return s && (s.model === 'thermal' || s.model === 'experiment') ? s : null
  })
  const canStudy = computed(
    () =>
      !!thermal.value &&
      !tracks.activeBlocked.value &&
      !tracks.pending.value.includes('experiment'),
  )
  const thermalPreview = computed(() =>
    tracks.thermalUnapplied.value && tracks.appliedThermal.value
      ? 'Last Thermal result · ' + thermalLabel(tracks.appliedThermal.value)
      : '',
  )
  const activeError = computed(() => {
    const model = tracks.current.value
    return model === 'empirical' ? undefined : tracks.errors.value[model]
  })
  function resetOriginalModels() {
    if (!selected.value) return
    componentId.value = ''
    tracking.value = 'leader'
    tracks.load(
      selected.value,
      skyModel.value,
      resolvedProfile.value,
      tracks.skyBreakup.value ?? undefined,
    )
  }
  const inventory = computed(
    () => thermal.value && compileComposition(thermal.value, compositionSettings.value),
  )
  const train = useTrain(inventory)
  const materialEmission = computed(
    () =>
      thermal.value &&
      inventory.value &&
      compileMaterialEmission(thermal.value, inventory.value, emissionSettings.value),
  )
  const source = computed(() => (useMaterial.value && materialEmission.value) || emission.value)
  const selectedEmission = computed(() => (spectral.value ? source.value : null))
  const elementGraph = computed<ElementGraph | null>(() => {
    if (!elementMetric.value || !subject.value || !inventory.value || !materialEmission.value)
      return null
    return {
      metric: elementMetric.value,
      solution: subject.value,
      inventory: inventory.value,
      light: materialEmission.value,
      branchId: componentId.value,
    }
  })
  function chooseElements(metric: ElementMetric) {
    looks.flashMetric.value = null
    elementMetric.value = metric
  }
  function setEmissionTab(tab: EmissionTab) {
    emissionTab.value = tab
  }
  function setSource(material: boolean) {
    if (material && thermalReason.value) return
    useMaterial.value = material
    spectral.value = true
  }
  const graphSolutions = computed(() =>
    tracks.solutions.value.map((s) =>
      s === tracks.active.value && subject.value ? subject.value : s,
    ),
  )
  watch(
    tracks.active,
    () => {
      componentId.value = ''
      tracking.value = 'leader'
    },
    { flush: 'sync' },
  )
  const selectedBranch = computed(() =>
    tracks.active.value?.system?.branches.find((b) => b.id === componentId.value),
  )
  const breakup = computed(() =>
    tracks.trial.value ? tracks.trialBreakup.value : tracks.skyBreakup.value,
  )
  watch(
    tracks.solutions,
    (options) => {
      if (skyPeak.value) return
      const applied = tracks.appliedThermal.value
      if (skyModel.value === 'thermal' && (applied?.camo || applied?.shell)) return
      const original = options.find((s) => s.model === skyModel.value)
      if (original) skyPeak.value = { entry: original.entry, peakMs: original.peakMs }
    },
    { flush: 'sync' },
  )
  const recoveryMode = ref(false)
  // A replay belongs to one witnessed solution. Research comparisons still
  // use the union of their trajectories, even when a later solve is longer.
  const replayOnly = ref(false)
  const recoveryWindow = ref<2 | 60 | 600>(60)
  const start = computed(
    () => (selected.value?.utcMs ?? 0) - (recoveryMode.value ? preparationMs : 0),
  )
  const flightStop = computed(() => {
    const end =
      replayOnly.value && tracks.active.value
        ? tracks.active.value.endMs
        : Math.max(start.value, ...tracks.solutions.value.map((s) => s.endMs))
    return end + LIGHT_HISTORY_MS
  })
  const stop = computed(() =>
    recoveryMode.value && thermal.value
      ? thermal.value.endMs + recoveryWindow.value * 1000
      : train.trainMode.value && thermal.value
        ? thermal.value.endMs + trainDurationS * 1000
        : flightStop.value,
  )
  function leave() {
    recoveryMode.value = false
    train.clearTrain()
    resetEmission()
    looks.beginAppearance()
    inspecting.value = false
    follow.value = loop.value = false
    panel.value = null
    reading.value = head.value = null
    preview.value = null
    peakPoints.value = []
    guides.value = []
    tracks.clear()
    skyPeak.value = null
  }
  function dismiss() {
    leave()
    selected.value = null
    entryMinute.value = []
  }
  watch(
    () => showerKey(shower.value),
    () => {
      selected.value = null
      dismiss()
      const choices = initialChoices(shower.value)
      profile.value = choices.profile
      structure.value = choices.structure
      skyModel.value = shower.value.defaults.model
      compare.value = false
    },
    { flush: 'sync' },
  )
  function select(
    entry: Entry,
    asFlight: boolean,
    restore?: SolutionRestore & { readonly skyPeakMs: number | null },
    prepared?: PreparedFlight,
  ) {
    const authoredEvent = authored.value.find(entry.id)
    assertEntryShower(authoredEvent?.shower ?? shower.value, entry)
    const reason = asFlight && !authoredEvent && modelReason(shower.value, skyModel.value)
    if (reason) throw new RangeError(reason)
    recoveryMode.value = false
    train.clearTrain()
    looks.clearFlash()
    if (panel.value === 'after') panel.value = null
    selected.value = entry
    if (!asFlight) {
      leave()
      return
    }
    resetEmission()
    flightsEnabled.value = true
    if (!inspecting.value) looks.beginAppearance()
    inspecting.value = true
    // A replacement Thermal request may be the first model loaded. Keep
    // navigation anchored to the original event, even on a cold restore.
    skyPeak.value = restore?.skyPeakMs != null ? { entry, peakMs: restore.skyPeakMs } : null
    if (authoredEvent) {
      loadApplied(authoredEvent, restore, prepared)
      return
    }
    tracks.load(
      entry,
      skyModel.value,
      resolvedProfile.value,
      !thermalReason.value
        ? structuralSettings(entry, resolvedStructure.value, resolvedProfile.value)
        : undefined,
      restore,
      prepared,
      undefined,
      replayOnly.value,
    )
    if (panel.value === 'entry' || panel.value === 'experiment') panel.value = null
  }
  function loadApplied(
    event: AppliedMeteor,
    restore?: SolutionRestore,
    prepared?: PreparedFlight,
    keepLook = false,
  ) {
    const { incident, solution, definition } = event
    selected.value = incident
    skyPeak.value = { entry: incident, peakMs: solution.peakMs }
    tracks.load(
      incident,
      'thermal',
      definition.profile,
      undefined,
      restore,
      prepared,
      solution,
      replayOnly.value,
    )
    if (restore || keepLook) return
    const recipe = definition.spectrum
    spectral.value = !!recipe
    useMaterial.value = recipe?.kind === 'material'
    emissionSettings.value = { ...emissionDefaults.value, ...recipe?.settings }
    compositionSettings.value =
      recipe?.kind === 'material'
        ? recipe.composition
        : compositionProfiles[defaults.value.composition]
    if (definition.appearance) looks.editAppearance(definition.appearance)
  }
  function cursor(at: number) {
    if (at < stop.value) return { utcMs: Math.max(start.value, at), finished: false }
    if (!loop.value) return { utcMs: stop.value, finished: true }
    const restart =
      replayOnly.value && tracks.active.value && !train.trainMode.value && !recoveryMode.value
        ? tracks.active.value.onsetMs
        : start.value
    return {
      utcMs: restart + ((at - restart) % (stop.value - restart)),
      finished: false,
    }
  }
  const appliedMatch = computed(() => {
    const def = applied.value?.definition
    if (
      !def ||
      !sameSettings(def.experiment, tracks.trial.value) ||
      !sameSettings(def.breakup, tracks.trialBreakup.value)
    )
      return false
    const color = def.spectrum
    if (!spectral.value) return !color
    if (!color || useMaterial.value !== (color.kind === 'material')) return false
    return color.kind === 'lines'
      ? sameSettings(color.settings, emissionSettings.value)
      : color.settings.lines === emissionSettings.value.lines &&
          color.settings.evolution === emissionSettings.value.evolution &&
          sameSettings(color.composition, compositionSettings.value)
  })
  return reactive({
    appliedMatch,
    ...tracks,
    ...looks,
    ...train,
    ...useTimelineSteps(recoveryWindow),
    recoveryMode,
    recoveryWindow,
    selected,
    selectedFlight,
    // Capture only the original peak already established by selection or a
    // solver reply. Asking for selectedFlight can evaluate an empirical model.
    originalSkyPeakMs: computed(() => skyPeak.value?.peakMs ?? null),
    shower: sourceShower,
    observationShower: shower,
    applied,
    authored,
    loadApplied,
    unsupportedReason,
    thermalReason,
    experimentReason,
    canCompare,
    resolvedProfile,
    resolvedStructure,
    skyModel,
    skySpectral,
    spectral,
    emissionSettings,
    emission,
    thermal,
    thermalPreview,
    activeError,
    canStudy,
    resetOriginalModels,
    emissionTab,
    setEmissionTab,
    setSource,
    useMaterial,
    compositionSettings,
    inventory,
    materialEmission,
    source,
    elementMetric,
    elementGraph,
    chooseElements,
    skyEmission,
    skyEmissionFor,
    selectedEmission,
    resetEmission,
    structure,
    componentId,
    tracking,
    subject,
    graphSolutions,
    selectedBranch,
    breakup,
    profile,
    material,
    navigationRevision,
    editorRevision: ref(0),
    entryMinute,
    inspecting,
    replayOnly,
    reading,
    utcMs,
    guides,
    head,
    peakPoints,
    follow,
    loop,
    paths,
    enhanced,
    flightsEnabled,
    compare,
    panel,
    preview,
    start,
    flightStop,
    stop,
    leave,
    dismiss,
    select,
    cursor,
  })
}
export type FlightInspection = ReturnType<typeof useFlightInspection>
