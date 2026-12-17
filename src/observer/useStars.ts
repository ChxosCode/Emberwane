import { computed, inject, provide, reactive, ref, type InjectionKey, type Ref } from 'vue'
import { useReducedMotion } from './useReducedMotion'

export type StarAppearance = 'natural' | 'detailed'
export interface StarPreferences {
  appearance: StarAppearance
  milkyWay: boolean
  planets: boolean
  twinkling: boolean
}

const key: InjectionKey<StarPreferences> = Symbol('starPreferences')

// Keep display choices outside the scientific observer, experiment and example bookmarks.
// Follow the system motion preference until the user explicitly chooses a setting.
export function createStarPreferences(reduced = useReducedMotion()): StarPreferences {
  const override = ref<boolean>()
  return reactive({
    appearance: 'natural' as StarAppearance,
    milkyWay: true,
    planets: true,
    twinkling: computed({
      get: () => override.value ?? !reduced.value,
      set: (value: boolean) => (override.value = value),
    }),
  })
}

export function provideStars(reduced: Ref<boolean>) {
  const stars = createStarPreferences(reduced)
  provide(key, stars)
  return stars
}

export function useStars() {
  return inject(key)!
}
