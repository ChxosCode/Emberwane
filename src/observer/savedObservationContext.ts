import type { InjectionKey } from 'vue'
import type { Observer } from './scenarioPreview'

/** The lazy library borrows the existing canvas only while its preview owns it. */
export const observationContext: InjectionKey<Observer> = Symbol('Saved observation')
