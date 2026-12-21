import { defaults, type SceneId, type Settings } from './settings'

interface Configuration {
  settings: Settings
  scene: SceneId
  azimuth: number
  startUtcMs: number
}

// Only the local study build imports this module. The QA page mounts the real
// controls at the ordinary Geminid opening and uses a deliberately bright fold.
export let configuration: Configuration = {
  settings: { ...defaults, brightness: 1.65 },
  scene: 'AU02',
  azimuth: 349,
  startUtcMs: Date.UTC(2026, 11, 14, 8, 1, 20),
}
export function configure(next: Configuration) {
  configuration = next
}
const observers = new Set<(time: number) => void>()
export function onTime(update: (utcMs: number) => void) {
  observers.add(update)
  return () => observers.delete(update)
}
export function presented(utcMs: number) {
  for (const update of observers) update(utcMs)
}
