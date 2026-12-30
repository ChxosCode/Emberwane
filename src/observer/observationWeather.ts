import { computed, onBeforeUnmount, reactive, ref, shallowRef } from 'vue'
import type { Observation } from '../astronomy/observation'
import type { Horizontal } from '../astronomy/frames'
import type { View } from './view'
import { sameSettings } from './sameSettings'
import { regionLimit, type Region } from '../simulation/clouds/weather'
import {
  editClouds,
  locateRegion,
  readCloudConditions,
  type CloudEdit,
} from '../simulation/clouds/edit'
import type { FlightFrame } from '../renderer/flights'
import type { Environment } from '../simulation/visibility/environment'
import type { Weather } from '../simulation/clouds/weather'
import {
  applyCloudPreset,
  cloudPreset,
  cloudPresets,
  defaultClouds,
  resolveClouds,
  type CloudConfig,
  type CloudPreset,
} from '../simulation/clouds/config'
import { prepareCloudRenderer } from '../renderer/clouds/production'
import type { InteractionFlash } from '../renderer/clouds/flashes'

type FlashFactory = (typeof import('../renderer/clouds/flashes'))['createInteractionFlash']
let buildFlash: FlashFactory | undefined

// The optional configuration owns the new flash policy even when parked.
// A legacy clear sky never asks for either module.
export async function prepareWeather(field: Weather | null) {
  return prepareResources(!!field)
}
async function prepareResources(render: boolean) {
  const [flashes] = await Promise.all([
    import('../renderer/clouds/flashes'),
    render && prepareCloudRenderer(),
  ])
  buildFlash = flashes.createInteractionFlash
}

export function weatherLight() {
  let sample: ReturnType<FlashFactory> | undefined
  // Keep only the most recent world-space shutter. Avoid retaining a
  // trajectory history or resampling a stationary flash during a camera pan.
  let previous: { inputs: unknown[]; light: InteractionFlash } | undefined
  function reset() {
    previous = undefined
    sample = undefined
  }
  function at(frame: FlightFrame, env: Environment): InteractionFlash | null {
    if (!frame.flights.length) {
      previous = undefined
      return null
    }
    if (!buildFlash) throw Error('Cloud lighting was not prepared.')
    const inputs: unknown[] = [frame.utcMs, frame.observer, env, frame.blocked]
    for (const flight of frame.flights) {
      if (!('model' in flight) || (flight.model !== 'thermal' && flight.model !== 'experiment'))
        continue
      const { id, populationId } = flight.entry
      const color = frame.eventEmission?.(id)
      inputs.push(
        flight,
        color === undefined ? (frame.emissionFor?.(populationId) ?? frame.emission) : color,
      )
    }
    const prior = previous
    if (
      prior &&
      prior.inputs.length === inputs.length &&
      inputs.every((v, i) => v === prior.inputs[i])
    )
      return prior.light
    previous = undefined
    sample ??= buildFlash()
    const light = sample(frame, env, env.clouds?.weather ?? null)
    if (light) previous = { inputs, light }
    return light
  }
  return Object.assign(at, { reset })
}

export function weatherLabel(config?: CloudConfig) {
  if (!config) return 'Off'
  if (!config.enabled) return 'Off · settings retained'
  const preset = cloudPreset(config)
  const label = preset ? cloudPresets[preset].name : 'Custom'
  const count = config.regions.length
  return count ? label + ' · ' + count + (count === 1 ? ' placement' : ' placements') : label
}

type SavedEdit = { config: CloudConfig | undefined; selected: number | null }
type Action = CloudPreset | 'on' | 'off' | 'reset'
type Aim = {
  type: Region['kind']
  id?: number
  view: View
  target: Horizontal | null
  radius: number
  drift: boolean
  origin: HTMLElement | null
}

export function useObservationWeather(hooks: {
  editable(): boolean
  elapsedMs(): number
  paint(apply: () => void, undo: () => void): void
  view: View
  holdPlacement(held: boolean): void
  blocked(d: Horizontal): boolean
  locate(d: Horizontal): void
  environment(): Environment | null
}) {
  const saved = shallowRef<CloudConfig>()
  const origin = shallowRef<Observation>()
  const history = shallowRef<SavedEdit>()
  const selected = ref<number | null>(null)
  const aim = shallowRef<Aim>()
  const slider = shallowRef<CloudEdit>()
  const pending = ref(false)
  const requested = ref(false)
  const enabled = computed(() => (pending.value ? requested.value : !!saved.value?.enabled))
  const error = ref('')
  const notice = ref('')
  const beyondHorizon = ref(false)
  const readyToPreview = ref(false)
  let generation = 0
  let retry: (() => Promise<void>) | undefined
  let anchor = 0

  const height = () => origin.value?.site.elevationM ?? 0
  const now = () => (origin.value?.epochUtcMs ?? 0) + hooks.elapsedMs()
  function resolve(c?: CloudConfig) {
    return origin.value ? resolveClouds(c, origin.value.epochUtcMs, height()) : null
  }
  const field = computed(() => resolve(saved.value))
  const target = computed(() => {
    const a = aim.value
    return a ? (a.target ?? { azimuthDeg: a.view.azimuth, altitudeDeg: a.view.altitude }) : null
  })
  const invalid = computed(() => {
    const dir = target.value
    if (!dir) return ''
    if (dir.altitudeDeg < 0) return 'Aim above the horizon.'
    if (hooks.blocked(dir)) return 'Aim above the landscape.'
    return ''
  })
  // Previews always derive from the last applied definition and one motion
  // anchor. A hundred pointer events do not create a hundred wind changes.
  const draft = computed(() => {
    const a = aim.value
    if (a && target.value && !invalid.value) {
      const base = saved.value ?? defaultClouds('clear')
      const next = editClouds(
        base,
        {
          kind: 'place',
          type: a.type,
          direction: target.value,
          radius: a.radius,
          drift: a.drift,
          ...(a.id !== undefined && { id: a.id }),
        },
        anchor,
        height(),
      )
      if (next !== base) return { ...next, enabled: true }
    }
    if (slider.value && saved.value) return editClouds(saved.value, slider.value, anchor, height())
    return undefined
  })
  const editing = computed(() => !!aim.value || !!slider.value)
  const previewing = computed(() => readyToPreview.value && !!draft.value)
  const displayField = computed(() => (previewing.value ? resolve(draft.value) : field.value))
  const current = computed(() => draft.value ?? saved.value ?? defaultClouds())
  const placementId = computed(() => aim.value?.id ?? saved.value?.nextId ?? 1)
  const footprint = computed(() =>
    aim.value && draft.value
      ? locateRegion(draft.value, placementId.value, anchor, height())
      : null,
  )

  function closePreview(accept = false) {
    const a = aim.value
    readyToPreview.value = false
    slider.value = undefined
    aim.value = undefined
    if (a) {
      if (accept) Object.assign(hooks.view, a.view)
      hooks.holdPlacement(false)
    }
  }
  function cancel() {
    generation++
    closePreview()
    pending.value = false
    error.value = ''
    notice.value = ''
    beyondHorizon.value = false
    retry = undefined
  }
  onBeforeUnmount(cancel)

  function install(config: CloudConfig | undefined, observation: Observation | null) {
    cancel()
    origin.value = observation ?? undefined
    saved.value = config
    history.value = undefined
    selected.value = config?.regions.at(-1)?.id ?? null
  }

  function previewFailed() {
    cancel()
    error.value = 'Cloud preview unavailable. Your settings are unchanged.'
  }
  async function preparePreview() {
    const token = ++generation
    error.value = notice.value = ''
    try {
      // Slider gestures on an active field need no module requests.
      if (!field.value) {
        await prepareResources(true)
      }
      if (generation === token) readyToPreview.value = true
    } catch {
      if (generation === token) previewFailed()
    }
  }

  async function commit(
    next: CloudConfig | undefined,
    message: string,
    select = selected.value,
    undoing = false,
  ) {
    if (!origin.value || !hooks.editable() || pending.value) return
    const previous = saved.value
    const intendedView = aim.value ? { ...aim.value.view } : undefined
    const oldSelection = selected.value
    if (sameSettings(previous, next)) {
      cancel()
      return
    }
    const token = ++generation
    error.value = notice.value = ''
    requested.value = !!next?.enabled
    pending.value = true
    try {
      // Active weather already owns both lazy modules. A warmed edit
      // verifies synchronously, so native range controls keep their focus.
      if (next && !field.value && !readyToPreview.value) await prepareWeather(resolve(next))
      if (generation !== token || !hooks.editable()) return
      // Keep the temporary camera through verification. Store the new
      // framing only after the requested weather has drawn successfully.
      readyToPreview.value = false
      hooks.paint(
        () => {
          saved.value = next
        },
        () => {
          saved.value = previous
        },
      )
      history.value = undoing ? undefined : { config: previous, selected: oldSelection }
      selected.value =
        next?.regions.find((r) => r.id === select)?.id ?? next?.regions.at(-1)?.id ?? null
      closePreview(true)
      beyondHorizon.value = false
      notice.value = message
      retry = undefined
    } catch {
      if (generation === token) {
        closePreview()
        error.value = 'Could not prepare this weather. The previous settings are still applied.'
        retry = async () => {
          await commit(next, message, select, undoing)
          if (intendedView && saved.value === next) Object.assign(hooks.view, intendedView)
        }
      }
    } finally {
      if (generation === token) pending.value = false
    }
  }
  function change(choice: Action) {
    if (!origin.value || !hooks.editable()) return
    cancel()
    const c = saved.value ?? defaultClouds()
    if (choice === 'reset') return commit(undefined, 'Cloud settings removed.')
    if (choice === 'on' || choice === 'off')
      return commit(
        { ...c, enabled: choice === 'on' },
        choice === 'on' ? 'Clouds enabled.' : 'Clouds off. Settings retained.',
      )
    return commit(
      { ...applyCloudPreset(c, choice, hooks.elapsedMs(), height()), enabled: true },
      cloudPresets[choice].name + ' applied.',
    )
  }
  function edit(action: CloudEdit, message: string) {
    if (!saved.value || !hooks.editable() || editing.value) return
    return commit(editClouds(saved.value, action, hooks.elapsedMs(), height()), message)
  }
  function undo() {
    const prior = history.value
    if (prior && !editing.value)
      return commit(prior.config, 'Last weather edit undone.', prior.selected, true)
  }
  function slide(action: CloudEdit) {
    if (pending.value || aim.value || !hooks.editable() || !saved.value?.enabled) return
    const first = !slider.value
    if (first) anchor = hooks.elapsedMs()
    slider.value = action
    if (first) void preparePreview()
  }
  function finishSlider() {
    if (slider.value && draft.value) return commit(draft.value, 'Adjustment applied.')
  }
  function position(id: number) {
    return locateRegion(current.value, id, hooks.elapsedMs(), height())
  }
  function locate(id: number) {
    const d = position(id)
    beyondHorizon.value = !d
    if (!d) return false
    hooks.locate(d)
    return true
  }

  function startPlacement(type: Region['kind'], opener: HTMLElement | null, id?: number) {
    if (!origin.value || !hooks.editable() || editing.value || pending.value) return
    const existing = saved.value?.regions.find((r) => r.id === id)
    if (
      id !== undefined ? existing?.kind !== type : (saved.value?.regions.length ?? 0) >= regionLimit
    )
      return
    hooks.holdPlacement(true)
    anchor = hooks.elapsedMs()
    const location = existing ? position(existing.id) : null
    // Moving a region starts on its actual center without changing the
    // camera. Locate is the independent action that changes framing.
    aim.value = reactive({
      type,
      ...(id !== undefined && { id }),
      origin: opener,
      view: { ...hooks.view },
      target: location && { azimuthDeg: location.azimuthDeg, altitudeDeg: location.altitudeDeg },
      radius: existing?.radius ?? 0.8,
      drift: existing?.drift ?? type === 'cloud',
    })
    void preparePreview()
  }
  function confirmPlacement() {
    if (!aim.value || invalid.value || !previewing.value || !draft.value) return
    const id = placementId.value
    const label = aim.value.type === 'cloud' ? 'Cloud' : 'Clearing'
    return commit(draft.value, label + ' ' + id + (aim.value.id ? ' moved.' : ' placed.'), id)
  }
  function read() {
    const env = hooks.environment()
    if (!env || editing.value || pending.value) return null
    const utcMs = now()
    const direction = { azimuthDeg: hooks.view.azimuth, altitudeDeg: hooks.view.altitude }
    return {
      utcMs,
      direction,
      ...readCloudConditions(env, utcMs, direction, hooks.blocked),
    }
  }
  return reactive({
    saved,
    field,
    pending,
    enabled,
    error,
    notice,
    change,
    cancel,
    install,
    relocate(observation: Observation) {
      origin.value = observation
    },
    edit,
    slide,
    finishSlider,
    editing,
    previewing,
    displayField,
    current,
    read,
    previewFailed,
    selected,
    position,
    locate,
    beyondHorizon,
    aim,
    footprint,
    target,
    invalid,
    startPlacement,
    confirmPlacement,
    undo,
    canUndo: computed(() => !!history.value),
    retry: () => retry?.(),
    canRetry: computed(() => !!error.value && !!retry),
    label: computed(() => weatherLabel(saved.value)),
  })
}
