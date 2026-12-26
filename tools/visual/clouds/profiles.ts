import {
  resolveProfiles,
  type Profile,
  type CompositeStage,
} from '../../../src/renderer/clouds/profiles.ts'
import type { Settings } from './weather.ts'
export {
  benchmarkSettings,
  profileSettings,
  type Profile,
  type ProfileView,
  type ProfileVariant,
} from '../../../src/renderer/clouds/profiles.ts'

export function profileView(s: Settings, stage?: CompositeStage) {
  return resolveProfiles(s, s.method === 'B', stage)
}

export const benchmarkLabels = {
  detail: 'Detail 512',
  smooth: 'Smooth 384',
  linear: 'Linear 384',
  balanced: 'Balanced 448',
} as const
export type BenchmarkProfile = keyof typeof benchmarkLabels
export const profileLabels = {
  ...benchmarkLabels,
  high: 'High 640',
} as const satisfies Record<Profile, string>
export const profileScenes = [
  'CL02',
  'CL03',
  'CL04',
  'CL06',
  'CL07',
  'CL08',
  'CL11',
  'CL18',
  'CL22',
  'CL23',
  'CL24',
  'CL27',
  'CL29',
  'CL31',
  'CL32',
  'CL33',
  'CL34',
]
