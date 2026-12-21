export type SceneId =
  'AU01' | 'AU02' | 'AU03' | 'AU04' | 'AU05' | 'AU06' | 'AU07' | 'AU08' | 'AU09' | 'AU10'
export type Method = 'off' | 'A' | 'B'
export type Form = 'arc' | 'curtain' | 'active' | 'corona' | 'storm'
export interface Settings {
  method: Method
  form: Form
  brightness: number
  activity: number
  motion: number
  seed: number
}
export const defaults: Settings = Object.freeze({
  method: 'B',
  form: 'curtain',
  brightness: 1,
  activity: 1,
  motion: 1,
  seed: 1729,
})
