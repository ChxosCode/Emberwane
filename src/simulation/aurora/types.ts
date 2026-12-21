import type { ObserverSite } from '../../astronomy/earth'
import type { Vec3 } from '../../astronomy/vector'

/** Private 9F input. The public scenario and checkpoint formats have no aurora yet. */
export interface AuroraSettings {
  readonly revision: 1
  readonly seed: number
  readonly form: 'arc' | 'curtain' | 'active' | 'corona' | 'storm'
  readonly kp: number
  readonly motion: number
  readonly motionOriginUtcMs?: number
  readonly activity: number
  readonly brightness: number
  readonly quality: 'standard' | 'low'
  readonly placement:
    | { readonly kind: 'oval' }
    | {
        readonly kind: 'creative'
        readonly anchor: ObserverSite
        readonly bearingDeg: number
        readonly distanceKm: number
      }
}

/** A finite emitting column in the local east, north, up frame (km).
 * The two endpoints correspond to the same altitudes in every strip.
 * The material coordinate follows the region even when a fold doubles back. */
export interface Column {
  readonly bottom: Vec3
  readonly top: Vec3
  readonly along: number
  readonly green: number
  readonly violet: number
  readonly red: number
}

export interface AuroraFrame {
  readonly strips: readonly (readonly Column[])[]
  readonly seconds: number
  readonly excitation: number
  readonly quiet: boolean
}

export const bottomKm = 80
export const topKm = 420
