import { directCrossing } from './measurements'
import { resolveField } from './morphology'
import { profileDisplay } from './profileReview'
import type { Settings } from './weather'
import type { CloudScene } from './scenes'

export const directChoices = {
  direct: 'D.1 direct',
  previous: 'C.5.5',
  clear: 'Clear',
} as const
export type DirectChoice = keyof typeof directChoices

export function chooseDirect(s: Settings, key: DirectChoice) {
  if (key !== 'clear') s.directMode = key
  profileDisplay(s, key === 'clear' ? 'off' : 'B')
}

// Both crossing scenes share one flight, site and key UTC. Keep this
// bookmark independent of rendering choices and quality. The weather can
// change, so never store its peak as the scene's fixed calibration instant.
let previous: { key: string; utc: number | null } | undefined
export function crossingAnchor(s: Settings, extinction = 0.2) {
  const field = resolveField(s, 'left')
  const key = JSON.stringify([field, extinction])
  if (key !== previous?.key)
    previous = { key, utc: directCrossing(field, extinction)?.cloudy?.utc ?? null }
  return previous.utc
}

// New close-ups should open on the example itself. Keep the ordinary
// start instant and transport settings for the remaining archived skies.
export function directOpening(scene: CloudScene, settings: Settings) {
  const key = scene.startUtcMs + scene.peakMs
  if (scene.id === 'CL22') return crossingAnchor(settings) ?? key
  if (scene.id === 'CL36' || scene.id === 'CL37' || scene.id === 'CL38') return key
  return undefined
}
