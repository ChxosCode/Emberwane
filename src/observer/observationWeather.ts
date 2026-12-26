import { computed, onBeforeUnmount, reactive, ref, shallowRef } from 'vue'
import type { Observation } from '../astronomy/observation'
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
  const [flashes] = await Promise.all([
    import('../renderer/clouds/flashes'),
    field && prepareCloudRenderer(),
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

export function useObservationWeather(hooks: {
  editable(): boolean
  elapsedMs(): number
  paint(apply: () => void, undo: () => void): void
}) {
  const saved = shallowRef<CloudConfig>()
  const origin = shallowRef<Observation>()
  const field = computed(() =>
    origin.value
      ? resolveClouds(saved.value, origin.value.epochUtcMs, origin.value.site.elevationM)
      : null,
  )
  const pending = ref(false)
  const requested = ref(false)
  const enabled = computed(() => (pending.value ? requested.value : !!saved.value?.enabled))
  const error = ref('')
  let generation = 0
  let retry: (() => Promise<void>) | undefined

  function cancel() {
    generation++
    pending.value = false
    error.value = ''
    retry = undefined
  }
  onBeforeUnmount(cancel)

  function install(config: CloudConfig | undefined, observation: Observation | null) {
    cancel()
    origin.value = observation ?? undefined
    saved.value = config
  }

  async function change(choice: CloudPreset | 'on' | 'off' | 'reset') {
    const observation = origin.value
    if (!observation || !hooks.editable()) return
    cancel()
    const token = generation
    const previous = saved.value
    const current = previous ?? defaultClouds()
    const next =
      choice === 'reset'
        ? undefined
        : choice === 'off' || choice === 'on'
          ? { ...current, enabled: choice === 'on' }
          : {
              ...applyCloudPreset(current, choice, hooks.elapsedMs(), observation.site.elevationM),
              enabled: true,
            }
    requested.value = !!next?.enabled
    pending.value = true
    try {
      if (next)
        await prepareWeather(
          resolveClouds(next, observation.epochUtcMs, observation.site.elevationM),
        )
      if (generation !== token || !hooks.editable()) return
      hooks.paint(
        () => {
          saved.value = next
        },
        () => {
          saved.value = previous
        },
      )
    } catch {
      if (generation === token) {
        error.value = 'Could not prepare this weather. The previous settings are still applied.'
        retry = () => change(choice)
      }
    } finally {
      if (generation === token) pending.value = false
    }
  }

  return reactive({
    saved,
    field,
    pending,
    enabled,
    error,
    change,
    cancel,
    install,
    retry: () => retry?.(),
    label: computed(() => weatherLabel(saved.value)),
  })
}
