import type { PlateId } from './reference'
import { cometAt } from './motion'

export const methods = { A: 'Analytical', B: 'Particles', C: 'Hybrid', off: 'Sky only' }
export type Method = keyof typeof methods
export interface Settings {
  primary: Method
  secondary: Method
  split: boolean
  divider: number
  freeze: boolean
}
export function settings(): Settings {
  return { primary: 'C', secondary: 'B', split: false, divider: 0.5, freeze: false }
}

// Keep the GPU draw and observer-facing measurements on the same sample.
export let comparison: { id: PlateId; settings: Settings } | null = null
export function configure(id: PlateId, values: Settings) {
  comparison = { id, settings: { ...values } }
  return null
}
let last: { id: PlateId; at: number; head: ReturnType<typeof cometAt> } | undefined
export function sample(id: PlateId, at: number) {
  if (last?.id !== id || last.at !== at) last = { id, at, head: cometAt(id, at) }
  return last.head
}
