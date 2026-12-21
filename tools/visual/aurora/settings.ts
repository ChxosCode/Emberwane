import type { AuroraSettings } from '../../../src/simulation/aurora/types'

type SceneNumber = '01' | '02' | '03' | '04' | '05' | '06' | '07' | '08' | '09' | '10'
export type SceneId = `AU${SceneNumber}` | `AF${SceneNumber | '11' | '12'}`
export type Method = 'off' | 'A' | 'B' | 'F'
export type Form = AuroraSettings['form']
export interface Settings {
  method: Method
  form: Form
  placement: AuroraSettings['placement']['kind']
  kp: number
  quality: AuroraSettings['quality']
  brightness: number
  activity: number
  motion: number
  seed: number
}
export const defaults: Settings = Object.freeze({
  method: 'F',
  form: 'curtain',
  placement: 'oval',
  kp: 3,
  quality: 'standard',
  brightness: 1,
  activity: 1,
  motion: 1,
  seed: 1729,
})
