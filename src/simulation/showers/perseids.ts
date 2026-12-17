import type { Kinematics } from '../arrivals/kinematics'
import type { Shower } from '../arrivals/profile'
import { perseidFlux, perseidMass, perseidReference } from './perseidActivity'

// Moorhead, Clements & Vida, tables 1–2. The speed scatter and angular
// cutoff are Emberwane assumptions documented in docs/perseids/kinematics.md.
export const perseidKinematics: Kinematics = Object.freeze({
  referenceLongitudeDeg: 140.1,
  sunRelativeLongitudeDeg: 283.531,
  longitudeDrift: 0.068,
  latitudeDeg: 38.362,
  latitudeDrift: -0.059,
  geocentricKmS: 58.68,
  speedDriftKmSPerDeg: -0.011,
  speedSigmaKmS: 0.8,
  coreScaleDeg: 0.77,
  haloScaleDeg: 1.53,
  haloWeight: 0.39,
  maxOffsetDeg: 8,
})

/** Physical crossings only. Catalog registration requires a supported flight model. */
export const perseids = {
  id: perseidReference.id,
  version: perseidReference.version,
  name: 'Perseids',
  populations: [
    {
      id: 'stream',
      motion: perseidKinematics,
      mass: perseidMass,
      activity: { profile: perseidFlux },
    },
  ],
} as const satisfies Shower
