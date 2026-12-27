import { sameSettings } from './workProtection'
import { computed, reactive, ref, shallowRef, unref, type MaybeRef, type Ref } from 'vue'
import { DEG, enuToHorizontal, horizontalToEnu, type Horizontal } from '../astronomy/frames'
import { dot } from '../astronomy/vector'
import { flightObserver } from '../simulation/flights/observer'
import { showerKey } from '../simulation/showers'
import { sampleFlash, type SurfaceBeam } from '../simulation/illumination'
import {
  createStarStudy,
  defaultPerception,
  starDirection,
  type PerceptionHistory,
  type PerceptionSettings,
  type Star,
  type StarTarget,
} from '../simulation/perception'
import { environmentAtPeak, FIELD_RADIUS_DEG } from '../simulation/visibility/sightings'
import type {
  ObservingConditions as Conditions,
  Environment,
} from '../simulation/visibility/environment'
import type { FlightInspection } from './useFlightInspection'
import type { SkyPoint } from './flights'
import { recoveryChartSteps, type EyeMetric } from './recoveryPlot'
import type { RecoveryWindow } from './timelineSteps'
import { type PreparedRecovery, useRecoveryHistory } from './useRecoveryHistory'
import { wrap, type View } from './view'

export const recoveryRates = [0.01, 0.1, 0.25, 0.5, 1, 2, 5, 10, 30, 60, 120]
export const preparationMs = 1000
export const suggestedStars = [104756, 760, 112519]
export type RecoveryTab = 'gaze' | 'response' | 'target' | 'readings'
export type RecoverySlot = 'A' | 'B'

/** Saved controls for a single entry. Rebuild exposure and star readings from
 * the active solution, which may have a different flight duration. */
interface StudyInputs {
  readonly a: PerceptionSettings
  readonly b: PerceptionSettings
  readonly target: StarTarget
  readonly nextMag: number
  readonly showGaze: boolean
  readonly showTarget: boolean
}
export interface RecoverySession extends StudyInputs {
  readonly showerKey: string
  readonly defaults: StudyInputs
  readonly edited: boolean
  readonly entryId: string
  readonly slot: RecoverySlot
  readonly tab: RecoveryTab
  readonly metric: EyeMetric
  readonly panelOpen: boolean | null
  readonly conditionsOpen: boolean
  /** Completed settings for the selected slot when its replacement is unapplied. */
  readonly previousObserver: PerceptionSettings | null
  readonly view: Readonly<View>
  readonly windowS: RecoveryWindow
  readonly rate: number
  readonly loop: boolean
  readonly endOffsetMs: number
}

/** Outline the fixed counting cone in the same off-axis projection as the sky.
 * Clipped arcs must never draw across an unrelated part of the viewport. */
export function gazeField(gaze: Horizontal, project: (d: Horizontal) => SkyPoint | null) {
  const axis = horizontalToEnu(gaze),
    a = gaze.azimuthDeg * DEG,
    h = gaze.altitudeDeg * DEG
  const r = Math.sin(FIELD_RADIUS_DEG * DEG),
    l = Math.cos(FIELD_RADIUS_DEG * DEG)
  let path = '',
    joined = false
  for (let i = 0; i <= 360; i++) {
    const u = r * Math.cos(i * DEG),
      v = r * Math.sin(i * DEG)
    const d = enuToHorizontal({
      x: l * axis.x + u * Math.cos(a) - v * Math.sin(a) * Math.sin(h),
      y: l * axis.y - u * Math.sin(a) - v * Math.cos(a) * Math.sin(h),
      z: l * axis.z + v * Math.cos(h),
    })
    const p = d.altitudeDeg < 0 ? null : project(d)
    if (p) path += (joined ? 'L' : 'M') + p.x.toFixed(3) + ' ' + p.y.toFixed(3)
    joined = !!p
  }
  return path
}

export function groundDirection(dir: Horizontal): Horizontal {
  return {
    azimuthDeg: wrap(dir.azimuthDeg),
    altitudeDeg: Math.min(90, Math.max(0, dir.altitudeDeg)),
  }
}
export function oppositeDirection(face: Horizontal): Horizontal {
  return groundDirection({ ...face, azimuthDeg: face.azimuthDeg + 180 })
}

export function responseSettings(settings: PerceptionSettings): PerceptionSettings {
  return settings.mode === 'reference'
    ? { ...settings, initialMag: 0, strength: 0, glare: false }
    : settings
}

export function useRecovery(
  ui: FlightInspection,
  view: View,
  conditions: Ref<Conditions>,
  optics: Ref<Environment | null>,
  blocked: MaybeRef<(d: Horizontal) => boolean>,
  hold?: (held: boolean) => void,
) {
  const catalog = shallowRef<readonly Star[]>([])
  const ids = computed(() => new Map(catalog.value.map((s) => [s.hip, s])))
  const study = computed(() => createStarStudy(catalog.value))
  const slot = ref<RecoverySlot>('A')
  const a = shallowRef(defaultPerception),
    b = shallowRef(defaultPerception)
  const requested = computed(() => (slot.value === 'A' ? a.value : b.value))
  const target = shallowRef<StarTarget>({ hip: null, magnitude: 6 })
  const star = computed(() =>
    target.value.hip === null ? null : (ids.value.get(target.value.hip) ?? null),
  )
  const tab = ref<RecoveryTab>('target')
  const metric = ref<EyeMetric>('margin')
  const panelOpen = ref<boolean | null>(null)
  const nextMag = ref(3)
  const showGaze = ref(true),
    showTarget = ref(true)
  const gazePoint = shallowRef<SkyPoint | null>(null)
  const targetPoint = shallowRef<SkyPoint | null>(null)
  const ring = ref('')
  const beams = shallowRef<readonly SurfaceBeam[]>([])
  const site = computed(() => optics.value?.sky.site)
  const observer = computed(() => (site.value ? flightObserver(site.value) : null))
  const environment = computed(() =>
    site.value && ui.thermal
      ? environmentAtPeak(ui.thermal, site.value, conditions.value, ui.shower)
      : null,
  )
  const face = computed(() => {
    if (!ui.thermal || !observer.value) return defaultPerception.gaze
    const v = sampleFlash(
      ui.thermal,
      ui.thermal.peakMs,
      observer.value,
      ui.appearance.illumination,
      conditions.value.extinction,
    )
    return groundDirection(
      v.direction ??
        observer.value.measureSolution(ui.thermal, ui.thermal.peakMs) ??
        defaultPerception.gaze,
    )
  })
  const source = computed(() =>
    ui.recoveryMode && ui.thermal && observer.value && environment.value
      ? {
          slot: slot.value,
          solution: ui.thermal,
          observer: observer.value,
          environment: environment.value,
          flash: ui.appearance.illumination,
          blocked: unref(blocked),
        }
      : null,
  )
  // Margin sampling follows every branch of the flight at each graph point.
  // Capture chart-only dependencies separately from the history inputs.
  const marginPlot = computed(() => {
    const input = source.value
    if (!input || metric.value !== 'margin') return null
    const flight = {
      start: ui.start,
      stop: ui.stop,
      thermal: input.solution,
      shower: ui.shower,
      appearance: { illumination: input.flash },
    }
    const eye = {
      observer: input.observer,
      environment: input.environment,
      star: star.value,
      target: target.value,
    }
    return (history: PerceptionHistory, configured: PerceptionSettings) =>
      recoveryChartSteps(flight, { ...eye, history, configured }, input.blocked, 'margin')
  })
  const {
    settings,
    history,
    margin,
    updating,
    failed,
    previousObserver,
    retry,
    markDrag,
    flush,
    adopt,
    retain,
  } = useRecoveryHistory(source, requested, marginPlot, responseSettings, hold)
  const canRevert = computed(() => failed.value && !!previousObserver())
  function revert() {
    const previous = previousObserver()
    if (!failed.value || !previous) return
    if (slot.value === 'A') a.value = previous
    else b.value = previous
  }
  const configured = computed(() => responseSettings(settings.value))
  const notice = computed(() => {
    if (!updating.value && !failed.value) return ''
    const operation = failed.value ? 'Recovery update failed' : 'Updating observer ' + slot.value
    return operation + (history.value ? ' · Previous readings shown' : ' · Time held')
  })
  const state = computed(() => history.value?.sample(ui.utcMs) ?? null)
  const readings = computed(() =>
    state.value && optics.value
      ? study.value(
          optics.value,
          configured.value,
          state.value,
          ui.flashField,
          beams.value,
          target.value,
          unref(blocked),
        )
      : null,
  )
  const preview = computed(() => {
    if (!ui.recoveryMode || settings.value.mode === 'reference' || !readings.value || !state.value)
      return null
    return {
      margins: readings.value.margins,
      baselineMargins: readings.value.baselineMargins,
      deficitMag: state.value.deficitMag,
      diagnostic: settings.value.mode === 'diagnostic',
    }
  })
  function edit(change: Partial<PerceptionSettings>) {
    const lens = slot.value === 'A' ? a : b
    lens.value = { ...lens.value, ...change }
  }
  function adjust(change: Partial<PerceptionSettings>) {
    markDrag()
    edit(change)
  }
  function aim(d: Horizontal) {
    view.azimuth = d.azimuthDeg
    view.altitude = Math.max(0, d.altitudeDeg)
  }
  // Point once at the direction shown in the controls. The applied gaze,
  // reticle and readings still belong to the last finished history.
  function centerGaze() {
    aim(requested.value.gaze)
  }
  function setTarget(hip: number | null) {
    if (hip !== null && !ids.value.has(hip)) return false
    target.value = { hip, magnitude: target.value.magnitude }
    return true
  }
  function copy() {
    if (slot.value === 'A') b.value = a.value
    else a.value = b.value
  }
  function reset() {
    edit({
      ...defaultPerception,
      gaze: face.value,
      mode: slot.value === 'A' ? 'adaptation' : 'reference',
    })
  }
  function inputs(): StudyInputs {
    return {
      a: a.value,
      b: b.value,
      target: target.value,
      nextMag: nextMag.value,
      showGaze: showGaze.value,
      showTarget: showTarget.value,
    }
  }
  const defaults = shallowRef(inputs())
  const edited = computed(() => !sameSettings(inputs(), defaults.value))
  const other = computed(() => (slot.value === 'A' ? 'B' : 'A'))
  const overwrites = computed(() => {
    const key = other.value === 'A' ? 'a' : 'b'
    const current = key === 'a' ? a.value : b.value
    return !sameSettings(current, defaults.value[key]) && !sameSettings(current, requested.value)
  })
  function initialize() {
    ui.recoveryWindow = 60
    ui.loop = false
    slot.value = 'A'
    tab.value = 'target'
    metric.value = 'margin'
    panelOpen.value = null
    nextMag.value = 3
    a.value = { ...defaultPerception, gaze: face.value }
    b.value = { ...a.value, mode: 'reference' }
    showTarget.value = showGaze.value = true
    // Use the documented faint star near the Chicago example when it is in
    // the patch. Else choose a nearby catalog target just above threshold.
    const env = environment.value!
    const center = horizontalToEnu(face.value)
    let best = Infinity,
      hip: number | null = null
    for (const s of catalog.value) {
      const dir = starDirection(s, env)
      if (dir.altitudeDeg <= 0) continue
      const cosine = dot(center, horizontalToEnu(dir))
      if (cosine < 0.98 || unref(blocked)(dir)) continue
      if (s.hip === 104756) {
        hip = s.hip
        break
      }
      const cost = Math.abs(s.magnitude - 5.9) + 20 * (1 - cosine)
      if (cost < best) {
        hip = s.hip
        best = cost
      }
    }
    target.value = { hip, magnitude: 6 }
    defaults.value = inputs()
    aim(face.value)
    view.fov = 28
  }

  function save(rate: number): RecoverySession {
    const flight = ui.thermal!
    return {
      showerKey: showerKey(ui.shower),
      entryId: flight.entry.id,
      defaults: defaults.value,
      edited: edited.value,
      a: a.value,
      b: b.value,
      slot: slot.value,
      target: target.value,
      tab: tab.value,
      metric: metric.value,
      panelOpen: panelOpen.value,
      conditionsOpen: ui.panel === 'conditions',
      previousObserver: previousObserver(),
      nextMag: nextMag.value,
      showGaze: showGaze.value,
      showTarget: showTarget.value,
      view: { ...view },
      windowS: ui.recoveryWindow,
      rate,
      loop: ui.loop,
      endOffsetMs: ui.utcMs - flight.endMs,
    }
  }

  function restore(session: RecoverySession, prepared?: PreparedRecovery): number {
    const flight = ui.thermal!
    if (flight.entry.id !== session.entryId || showerKey(ui.shower) !== session.showerKey) {
      initialize()
      return flight.peakMs
    }
    defaults.value = session.defaults
    a.value = session.a
    b.value = session.b
    slot.value = session.slot
    target.value = session.target
    tab.value = session.tab
    metric.value = session.metric
    panelOpen.value = session.panelOpen
    nextMag.value = session.nextMag
    showGaze.value = session.showGaze
    showTarget.value = session.showTarget
    Object.assign(view, session.view)
    ui.recoveryWindow = session.windowS
    ui.loop = session.loop
    ui.panel = session.conditionsOpen ? 'conditions' : null
    if (prepared) adopt(prepared)
    else retain(session.previousObserver)
    return Math.max(ui.start, Math.min(ui.stop, flight.endMs + session.endOffsetMs))
  }

  return reactive({
    catalog,
    inputs,
    edited,
    overwrites,
    other,
    ids,
    slot,
    settings,
    requested,
    updating,
    failed,
    notice,
    retry,
    canRevert,
    revert,
    adjust,
    flush,
    configured,
    target,
    star,
    tab,
    metric,
    panelOpen,
    nextMag,
    showGaze,
    showTarget,
    gazePoint,
    targetPoint,
    ring,
    beams,
    observer,
    environment,
    face,
    history,
    margin,
    state,
    readings,
    preview,
    edit,
    aim,
    centerGaze,
    setTarget,
    copy,
    reset,
    initialize,
    save,
    restore,
  })
}
export type Recovery = ReturnType<typeof useRecovery>
