import type { Conditions } from '../simulation/visibility/environment'

export const brightnessPresets = [
  { name: 'Pristine', skyMag: 22 },
  { name: 'Dark rural', skyMag: 21.7 },
  { name: 'Rural', skyMag: 21 },
  { name: 'Suburban', skyMag: 19 },
  { name: 'Urban', skyMag: 17 },
]
export const clarityPresets = [
  { name: 'Clear', k: 0.12 },
  { name: 'Typical', k: 0.2 },
  { name: 'Hazy', k: 0.45 },
]

export function conditionsSummary({ skyMag, extinction, sunlight, moonlight }: Conditions) {
  return [
    brightnessPresets.find((p) => p.skyMag === skyMag)?.name ?? skyMag.toFixed(1) + ' mag/arcsec²',
    clarityPresets.find((p) => p.k === extinction)?.name ?? extinction.toFixed(2) + ' mag/airmass',
    !sunlight && 'Forced night',
    !moonlight && 'Moonlight off',
  ]
    .filter(Boolean)
    .join(' · ')
}
