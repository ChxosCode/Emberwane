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
// Only a local choice can opt into twinkling under reduced motion.
export function createStarPreferences(reduced = useReducedMotion()) {
  const override = ref<boolean | null>(null)
  // undefined outside a scenario, null for an automatic scenario setting.
  const suggestion = ref<boolean | null>()
  const twinklingFor = (value: boolean | null | undefined) =>
    override.value ?? (!reduced.value && (value ?? true))
  const preferences = {
    twinklingFor,
    appearance: 'natural' as StarAppearance,
    milkyWay: true,
    planets: true,
    twinkling: computed({
      get: () => twinklingFor(suggestion.value),
      set(value: boolean) {
        override.value = value
        if (suggestion.value !== undefined) suggestion.value = value
      },
    }),
    get twinklingSuggestion() {
      return suggestion.value
    },
    setTwinklingSuggestion(value: boolean | null | undefined) {
      suggestion.value = value
    },
    get twinklingIntent() {
      return suggestion.value === undefined ? override.value : suggestion.value
    },
  }
  // Only effective display changes should reach the observer's deep redraw watch.
  Object.defineProperties(preferences, {
    twinklingFor: { enumerable: false },
    twinklingIntent: { enumerable: false },
    twinklingSuggestion: { enumerable: false },
    setTwinklingSuggestion: { enumerable: false },
  })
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
