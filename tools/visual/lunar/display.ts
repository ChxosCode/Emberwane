import { shallowReactive, shallowRef } from 'vue'
import type { Environment } from '../../../src/simulation/visibility/environment'
import type { View } from '../../../src/observer/view'
import { eclipseAt } from './geometry'

// Private to this Vite entry. The renderer reads these values before it
// draws, so a wipe never advances another camera, weather field or clock.
export const display = shallowReactive({
  follow: true,
  enhanced: true,
  reference: false,
  left: 0,
  right: 2,
  divider: 0,
})
export const currentSky = shallowRef<Environment | null>(null)
let lastTime = NaN
let sample: ReturnType<typeof eclipseAt>
export function shadowSample(utcMs: number) {
  if (utcMs !== lastTime) {
    sample = eclipseAt(utcMs)
    lastTime = utcMs
  }
  return sample
}
export function moonlightFactor(utcMs: number) {
  return display.reference ? 1 : shadowSample(utcMs).light
}

export function aim(view: View, moon: { azimuthDeg: number; altitudeDeg: number }) {
  // Use the lower edge for context in a wide field. Center the Moon
  // when examining the limb. Stay on the horizon after moonset.
  const wide = Math.max(0, Math.min(1, (view.fov - 72) / 22))
  const offset = Math.min(1, Math.max(0, (view.fov - 18) / 54)) * (0.29 + 0.053 * wide) * view.fov
  view.altitude = Math.min(90, Math.max(0, moon.altitudeDeg - offset))
  view.azimuth = moon.azimuthDeg
}
export function track(view: View, env: Environment | null) {
  currentSky.value = env
  if (!display.follow || !env) return
  aim(view, env.moon)
}
