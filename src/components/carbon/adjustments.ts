import type { MeteorControls } from '../../simulation/arrivals/controls'
import { brightnessLevels, fireballLevels } from '../../simulation/arrivals/streams'

export const meteorKeys = ['activity', 'brightness', 'fireballs'] as const
export type MeteorKey = (typeof meteorKeys)[number]
export const channels = {
  shower: meteorKeys,
  aurora: ['brightness', 'coverage', 'activity', 'motion'],
  clouds: ['coverage', 'scale', 'speed'],
} as const
export type LiveLayer = keyof typeof channels
export type Channel = (typeof channels)[LiveLayer][number]
export const labels: Record<Channel, string> = {
  activity: 'Activity',
  brightness: 'Brightness',
  fireballs: 'Fireballs',
  coverage: 'Coverage',
  scale: 'Size',
  speed: 'Wind',
  motion: 'Movement',
}
export const meteorPresets = {
  Natural: { activity: 100, brightness: 1, fireballs: 0 },
  Lively: { activity: 200, brightness: 1, fireballs: 1 },
  Dramatic: { activity: 300, brightness: 5, fireballs: 2 },
} as const satisfies Record<string, MeteorControls>

export function meteorAdjustment(key: MeteorKey, value: number): Partial<MeteorControls> {
  if (key === 'activity') return { activity: value }
  if (key === 'brightness') return { brightness: brightnessLevels[value]! }
  return { fireballs: fireballLevels[value]! }
}
export function sliderReading(key: MeteorKey, n: number) {
  if (key === 'activity') return n + '%'
  if (key === 'brightness') return n ? brightnessLevels[n] + '× display' : 'Natural'
  return ['Natural', 'Occasional', 'More frequent', 'Frequent'][n]!
}
