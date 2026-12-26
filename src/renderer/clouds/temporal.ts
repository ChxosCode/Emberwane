import { Matrix4, Vector2, Vector4, type PerspectiveCamera, type Texture } from 'three'
import type { Layer, Weather } from '../../simulation/clouds/weather'

export type TemporalProfile = 'detail' | 'smooth' | 'linear' | 'camera' | 'sequence' | 'wind'
export type TemporalView =
  'final' | 'weight' | 'rejected' | 'difference' | 'rendered' | 'transmission'
export interface TemporalStudy {
  pair: readonly [TemporalProfile, TemporalProfile]
  aurora: boolean
  view: TemporalView
  strength: number
  mode: 'paused' | 'live' | 'track' | 'fast'
  revision: string
  step: number
}
export const temporalMaps: Record<TemporalView, number> = {
  final: 0,
  weight: 1,
  rejected: 2,
  difference: 3,
  rendered: 0,
  transmission: 0,
}

export function temporalProfile(p?: TemporalProfile) {
  return p === 'camera' || p === 'sequence' || p === 'wind'
}

// Only this frame's program, projection and clock need to accompany a
// retained diffuse texture. No captured sky, flight, or observer results.
export interface Sample {
  profile: TemporalProfile
  mode: TemporalStudy['mode']
  strength: number
  key: string
  utc: number
  step: number
  transient: boolean
  fov: number
  rotation: PerspectiveCamera['quaternion']
  projection: Matrix4
}
export function historyDecision(previous: Sample | undefined, next: Sample) {
  const fresh = (reason: string) => ({ reason, weight: 0, dt: 0, duplicate: false })
  if (!(next.strength >= 0 && next.strength <= 85 && Number.isFinite(next.utc)))
    throw RangeError('Invalid temporal sample')
  if (!temporalProfile(next.profile)) return fresh('Independent')
  if (next.mode === 'paused') return fresh('Paused')
  if (next.mode === 'fast') return fresh('Fast playback')
  if (next.strength === 0) return fresh('Disabled')
  if (next.transient) return fresh('Transient light')
  if (
    !previous ||
    previous.transient ||
    previous.key !== next.key ||
    previous.mode !== next.mode ||
    previous.profile !== next.profile ||
    previous.strength !== next.strength
  )
    return fresh('Fresh')
  const elapsed = next.utc - previous.utc
  if (elapsed < 0 || elapsed > 80) return fresh('Time jump')
  if (elapsed === 0 && previous.projection.equals(next.projection)) {
    // A repeated draw of the same scripted step must not integrate twice.
    return {
      ...fresh('Stationary'),
      duplicate: next.mode === 'track' && next.step === previous.step,
    }
  }
  const turn = previous.rotation.angleTo(next.rotation)
  if (
    turn > (0.16 * next.fov * Math.PI) / 180 ||
    Math.max(previous.fov / next.fov, next.fov / previous.fov) > 1.12
  )
    return fresh('Rapid motion')
  const weight = next.strength * 0.01 * Math.exp(-Math.max(0, elapsed - 1000 / 60) / 54)
  return {
    reason:
      next.profile === 'wind' ? 'Wind' : next.profile === 'sequence' ? 'Sequence' : 'Reprojecting',
    weight,
    dt: elapsed / 1000,
    duplicate: false,
  }
}

export function windStep(layer: Layer, dt: number) {
  const a = (layer.heading * Math.PI) / 180,
    km = layer.speed * 0.001 * dt
  return [km * Math.sin(a), -km * Math.cos(a)] as const
}

export function temporalUniforms() {
  return {
    previousCloud: { value: null as Texture | null },
    previousClip: { value: new Matrix4() },
    previousLimits: { value: new Vector2() },
    temporalWeight: { value: 0 },
    temporalOffset: { value: new Vector2() },
    temporalWind: { value: new Vector4() },
    temporalMoving: { value: false },
    temporalMap: { value: 0 },
    showHistory: { value: false },
  }
}

export function bindHistory(
  u: ReturnType<typeof temporalUniforms>,
  prev: Sample | undefined,
  sample: Sample,
  decision: ReturnType<typeof historyDecision>,
  texture: Texture,
  weather: Weather,
  from: number,
  to: number,
) {
  const { weight, dt } = decision
  u.previousCloud.value = weight ? texture : null
  u.temporalWeight.value = weight
  u.temporalMoving.value = dt > 0
  u.previousLimits.value.set(from, to)
  if (prev && weight) u.previousClip.value.copy(prev.projection)
  u.temporalOffset.value.set(0, 0)
  u.temporalWind.value.set(0, 0, 0, 0)
  if (weight && dt > 0) {
    // Isolate wind correction from complementary sampling. Only vary
    // liquid-layer placement in an evolving or advecting low layer.
    if (sample.profile === 'sequence' && (weather.low.speed > 0 || weather.low.evolution > 0)) {
      const phase = (((sample.utc - weather.epochMs) % 2000) * Math.PI) / 1000
      u.temporalOffset.value.set(Math.cos(phase), Math.sin(phase))
    }
    if (sample.profile === 'wind') {
      // A pinned object shares its deck with wind-driven material. Avoid
      // applying a single wind velocity to contradictory motion.
      const offset = (deck: 'low' | 'high') =>
        weather.regions.some((r) => r.deck === deck && !r.drift)
          ? ([0, 0] as const)
          : windStep(weather[deck], dt)
      u.temporalWind.value.set(...offset('low'), ...offset('high'))
    }
  }
}
