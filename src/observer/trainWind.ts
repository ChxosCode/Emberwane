import { computed, inject, provide, shallowReactive, ref, type InjectionKey } from 'vue'
import { windProfiles, type TrainSettings } from '../simulation/trains'
import { sameSettings, useProtection } from './workProtection'

export const windNames = { still: 'Still', east: 'East', shear: 'Shear' } as const

export function windProfileLabel(wind: TrainSettings['wind']) {
  for (const key of Object.keys(windNames) as (keyof typeof windNames)[])
    if (sameSettings(windProfiles[key], wind)) return windNames[key]
  return 'Custom'
}

const key: InjectionKey<ReturnType<typeof provideTrainWind>> = Symbol('Train wind editor')

// The full editor owns the six text fields. Either preset control may replace
// them, even while a graph visit has temporarily covered the editor.
export function provideTrainWind() {
  const { ask } = useProtection()
  const revision = ref(0)
  const unfinished = shallowReactive(new Set<string>())
  const pending = computed(() => unfinished.size > 0)
  function draft(field: string, pending: boolean) {
    if (pending) unfinished.add(field)
    else unfinished.delete(field)
  }
  function replace(commit: () => void) {
    ask(
      unfinished.size > 0,
      {
        title: 'Replace unfinished wind values?',
        detail: 'This will discard the wind values you have not applied.',
        action: 'Replace wind values',
      },
      () => {
        unfinished.clear()
        revision.value++
        commit()
      },
    )
  }
  const model = { revision, draft, replace, pending }
  provide(key, model)
  return model
}
export function useTrainWind() {
  return inject(key)!
}
