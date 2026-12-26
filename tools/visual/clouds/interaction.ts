import { active } from '../../../src/simulation/clouds/weather.ts'
import { resolveField } from './morphology.ts'
import type { Settings } from './weather.ts'

export const interactionEdition = 'D.2.5'
export const treatments = {
  clear: 'Clear',
  direct: 'Direct',
  integrated: 'Integrated',
} as const
export type Treatment = keyof typeof treatments
export function chooseTreatment(s: Settings, next: Treatment, right = false) {
  const key = right ? 'treatmentOther' : 'treatment'
  const other = right ? 'treatment' : 'treatmentOther'
  if (s[other] === next) s[other] = s[key]
  s[key] = next
  s.split = false
  s.method = 'B'
  s.profileView = 'final'
}

export function interactionField(s: Settings) {
  if (s.treatment === 'clear' || s.method === 'off') return null
  const w = resolveField(s, 'left')
  return active(w, 'low') ? w : null
}
