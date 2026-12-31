// Screen dimensions are CSS pixels. DPR is not a physical measurement.
// The ruler bypasses both the reported screen size and diagonal estimate.
export const profiles = {
  phone: { name: 'Phone', inches: 6.1, distance: 60 },
  tablet: { name: 'Tablet', inches: 11, distance: 50 },
  laptop: { name: 'Laptop', inches: 13.6, distance: 55 },
  desktop: { name: 'Monitor', inches: 27, distance: 65 },
}
export type Profile = keyof typeof profiles
export interface Calibration {
  profile: Profile
  inches: number
  distance: number
  rulerPx: number | null
}

export function defaults(profile: Profile): Calibration {
  const { inches, distance } = profiles[profile]
  return { profile, inches, distance, rulerPx: null }
}

export function suggestProfile(width: number, height: number): Profile {
  if (Math.min(width, height) < 560) return 'phone'
  if (Math.max(width, height) <= 1200) return 'tablet'
  return Math.max(width, height) <= 1728 ? 'laptop' : 'desktop'
}
export const rulerMm = 20
export function pixelDensity(settings: Calibration, screenWidth: number, screenHeight: number) {
  const density =
    settings.rulerPx === null
      ? Math.hypot(screenWidth, screenHeight) / (settings.inches * 25.4)
      : settings.rulerPx / rulerMm
  if (!Number.isFinite(density) || density <= 0) throw RangeError('Check the display measurements.')
  return density
}

// Enhanced is an automatic presentation candidate. Keep it independent
// of all manual calibration in Adaptive, including changes of preset.
// These are design assumptions, not measurements of a person's setup.
const enhancedDistanceCm = { phone: 40, tablet: 45, laptop: 50, desktop: 60 }
export function enhancedDisplay(screenWidth: number, screenHeight: number) {
  const profile = suggestProfile(screenWidth, screenHeight)
  return {
    name: profiles[profile].name,
    distance: enhancedDistanceCm[profile],
    density: pixelDensity(defaults(profile), screenWidth, screenHeight),
  }
}
