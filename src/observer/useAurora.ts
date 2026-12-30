import { computed, inject, provide, ref, shallowRef, type InjectionKey } from 'vue'
import { horizontalToEnu, type Horizontal } from '../astronomy/frames'
import { cloudDirection } from '../simulation/clouds/direct'
import type { ObserverSite } from '../astronomy/earth'
import type { Environment } from '../simulation/visibility/environment'
import { auroraDisplay } from '../renderer/aurora'
import { auroraColumns, auroraRows, auroraPair } from '../simulation/aurora/field'
import {
  auroraScience,
  defaultAurora,
  parseAurora,
  type AuroraConfig,
  type AuroraPreset,
} from '../simulation/aurora/config'
import type { AuroraSettings } from '../simulation/aurora/types'
import { sameSettings } from './sameSettings'
import { J2000_NOON_UTC_MS } from '../astronomy/time'
import type { View } from './view'

interface Hooks {
  site: () => ObserverSite | undefined
  sky: () => Environment | null
  instant: () => number
  blocked: (d: Horizontal) => boolean
  view: View
  look: (d: Horizontal) => void
}
const key: InjectionKey<ReturnType<typeof provideAurora>> = Symbol('aurora')

/** Find the strongest unobstructed patch without moving the sky. */
export function locateAurora(env: Environment, utcMs: number, blocked: Hooks['blocked']) {
  const cfg = env.conditions.aurora
  const field = cfg && auroraPair(cfg, env.sky.site, utcMs, env.conditions.extinction)
  const absent = (status: string, outsideOval = false) => ({
    target: null,
    status,
    light: null,
    outsideOval,
  })
  if (!field || (!cfg?.green && !cfg?.violet && !cfg?.red))
    return absent('No emission. Increase brightness or coverage, or restore the preset.')
  const { before, after, mix } = field
  let peak = 1e-7,
    hidden = false,
    clouded = false
  let target: Horizontal | null = null
  for (let j = 1; j < auroraRows; j++) {
    for (let i = 0; i < auroraColumns; i++) {
      const index = j * auroraColumns + i
      const light = before.luminance[index]! * (1 - mix) + after.luminance[index]! * mix
      if (light <= peak) continue
      const direction = {
        azimuthDeg: (i * 360) / auroraColumns,
        altitudeDeg: (j * 90) / (auroraRows - 1),
      }
      if (blocked(direction)) {
        hidden = true
        continue
      }
      if (env.clouds) {
        const ray = cloudDirection(horizontalToEnu(direction))
        // Compare direct ribbon light. The broad glow can still illuminate
        // an intervening bank without revealing the curtain itself.
        if (light * env.clouds.skyOptics.ray(ray, utcMs) <= peak) {
          clouded = true
          continue
        }
        const observed = light * env.clouds.optics.ray(ray, utcMs)
        if (observed <= peak) {
          clouded = true
          continue
        }
        peak = observed
      } else peak = light
      target = direction
    }
  }
  if (!target) {
    if (clouded) return absent('Clouds hide the display.')
    if (hidden) return absent('The landscape hides the display.')
    if (cfg.placement.kind === 'oval')
      return absent(
        'The oval is out of sight at Kp ' + cfg.kp + '. Raise Kp or switch to Creative placement.',
        true,
      )
    return absent('The display is out of sight. Try relocating it or restoring the preset.')
  }
  const light = env.sample(target, utcMs)
  if (light.skyMag < 13.5 && light.sunFraction > 0.5)
    return absent('Daylight overwhelms the aurora. Try a darker time.')
  const influence = light.auroraFraction
  return {
    target,
    outsideOval: false,
    light,
    status:
      influence < 0.15
        ? light.moonFraction > 0.5
          ? 'Moonlight reduces contrast.'
          : light.sunFraction > 0.5
            ? 'Twilight reduces contrast.'
            : 'Faint against this sky.'
        : influence > 0.55
          ? 'Bright curtains above the horizon.'
          : 'Visible above the horizon.',
  }
}

export function withAurora(config: AuroraConfig | undefined, quality: AuroraSettings['quality']) {
  return config?.enabled ? auroraDisplay({ ...config, quality }) : null
}

export function provideAurora(hooks: Hooks) {
  const saved = shallowRef<AuroraConfig>()
  const fallback = defaultAurora()
  const quality = ref<AuroraSettings['quality']>('standard')
  const config = computed(() => saved.value ?? fallback)
  const display = computed(() => withAurora(saved.value, quality.value))
  const science = computed<AuroraSettings | undefined>((previous) => {
    const next = auroraScience(config.value)
    return sameSettings(previous, next) ? previous : next
  })
  function read() {
    const sky = hooks.sky()
    return config.value.enabled && sky
      ? locateAurora(sky, hooks.instant(), hooks.blocked)
      : { status: 'Off', target: null, light: null, outsideOval: false }
  }
  const reading = computed(read)
  function install(next?: AuroraConfig) {
    saved.value = next
  }
  function patch(change: Partial<AuroraConfig>) {
    const old = config.value
    const next = { ...old, ...change }
    if (
      change.motion !== undefined &&
      change.motion !== old.motion &&
      change.motionOriginUtcMs === undefined
    ) {
      const instant = hooks.instant()
      next.phaseUtcMs = old.phaseUtcMs + (instant - old.motionOriginUtcMs) * old.motion
      next.motionOriginUtcMs = instant
    }
    // Each secondary motion has an independent continuous phase. Editing
    // one rate must not advance the other components or reset their clocks.
    if (change.motionOriginUtcMs === undefined) {
      const seconds =
        (old.phaseUtcMs +
          (hooks.instant() - old.motionOriginUtcMs) * old.motion -
          J2000_NOON_UTC_MS) *
        0.001
      for (const rate of ['drift', 'waves', 'pulses'] as const) {
        if (change[rate] !== undefined) next[`${rate}OffsetS`] += seconds * (old[rate] - next[rate])
      }
    }
    const safe = parseAurora(next)
    if (!safe) throw new RangeError('Unsupported aurora settings')
    saved.value = safe
  }
  function nearby(preset: AuroraPreset): AuroraConfig['placement'] {
    const anchor = hooks.site()
    if (!anchor) return { kind: 'oval' }
    return {
      kind: 'creative',
      anchor: { ...anchor },
      bearingDeg: hooks.view.azimuth,
      distanceKm:
        preset === 'corona'
          ? 25
          : preset === 'creative'
            ? 122
            : Math.min(
                800,
                Math.max(
                  36,
                  Math.round(115 / Math.tan((Math.max(8, hooks.view.altitude) * Math.PI) / 180)),
                ),
              ),
    }
  }
  function place() {
    patch({ placement: nearby(config.value.preset), enabled: true })
  }
  function select(preset: AuroraPreset) {
    const old = config.value.placement
    const next = defaultAurora(preset)
    const placement = preset === 'creative' && old.kind !== 'creative' ? nearby(preset) : old
    patch({ ...next, enabled: true, placement })
  }
  function baseline() {
    const old = config.value
    const placement =
      old.placement.kind === 'creative'
        ? {
            ...old.placement,
            distanceKm: old.preset === 'corona' ? 25 : old.preset === 'creative' ? 122 : 231,
          }
        : old.placement
    return { ...defaultAurora(old.preset), enabled: old.enabled, placement }
  }
  function reset() {
    patch(baseline())
  }
  const controller = {
    get config() {
      return config.value
    },
    get saved() {
      return saved.value
    },
    get display() {
      return display.value
    },
    get science() {
      return science.value
    },
    get quality() {
      return quality.value
    },
    set quality(v: AuroraSettings['quality']) {
      quality.value = v
    },
    get status() {
      return reading.value.status
    },
    get outsideOval() {
      return reading.value.outsideOval
    },
    get target() {
      return reading.value.target
    },
    get targetLight() {
      return reading.value.light
    },
    get modified() {
      return !sameSettings(baseline(), config.value)
    },
    install,
    patch,
    select,
    place,
    reset,
    read,
    find() {
      const target = read().target
      if (target) hooks.look(target)
    },
  }
  provide(key, controller)
  return controller
}
export function useAurora() {
  return inject(key)!
}
