import type { ObserverSite } from '../../astronomy/earth'
import type { Vec3 } from '../../astronomy/vector'

/** The historical 9F reference scenes omit these values. The portable
 * configuration expands every control, including the two phase anchors. */
export interface AuroraControls {
  readonly enabled: boolean
  readonly phaseUtcMs: number
  readonly driftOffsetS: number
  readonly wavesOffsetS: number
  readonly pulsesOffsetS: number
  readonly coverage: number
  readonly bands: number
  readonly baseKm: number
  readonly extentKm: number
  readonly inclinationDeg: number
  readonly folds: number
  readonly foldScale: number
  readonly thickness: number
  readonly variation: number
  readonly green: number
  readonly red: number
  readonly violet: number
  readonly drift: number
  readonly waves: number
  readonly pulses: number
  readonly rays: number
  readonly definition: number
  readonly saturation: number
  readonly glow: number
  readonly palette: 'simulated' | 'custom'
  readonly lowerColor: string
  readonly primaryColor: string
  readonly upperColor: string
}

export interface AuroraSettings extends Partial<AuroraControls> {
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
