import { computed, inject, provide, reactive, ref, type InjectionKey, type Ref } from 'vue'
import { useReducedMotion } from './useReducedMotion'

export type StarAppearance = 'natural' | 'detailed'
export interface StarPreferences {
  appearance: StarAppearance
  milkyWay: boolean
  planets: boolean
  twinkling: boolean
}

const key: InjectionKey<ReturnType<typeof createStarPreferences>> = Symbol('starPreferences')

// Keep display choices outside the scientific observer, experiment and example bookmarks.
// Follow the system motion preference until the user explicitly chooses a setting.
export function createStarPreferences(reduced = useReducedMotion()) {
  const override = ref<boolean | null>(null)
  const preferences = {
    appearance: 'natural' as StarAppearance,
    milkyWay: true,
    planets: true,
    twinkling: computed({
      get: () => override.value ?? !reduced.value,
      set: (value: boolean) => (override.value = value),
    }),
    get twinklingIntent() {
      return override.value
    },
  }
  // Only effective display changes should reach the observer's deep redraw watch.
  Object.defineProperty(preferences, 'twinklingIntent', { enumerable: false })
  return reactive(preferences)
}

export function provideStars(reduced: Ref<boolean>) {
  const stars = createStarPreferences(reduced)
  provide(key, stars)
  return stars
}

export function useStars() {
  return inject(key)!
}
