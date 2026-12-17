import { inject, shallowRef, type InjectionKey, type Ref } from 'vue'
import { geminidShower, type ShowerDefinition } from '../simulation/showers'

export const showerContext: InjectionKey<Readonly<Ref<ShowerDefinition>>> = Symbol('active shower')
export function useShower() {
  return inject(showerContext, () => shallowRef(geminidShower), true)
}
