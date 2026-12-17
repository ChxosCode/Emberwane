import { band, type EquirectangularBand } from './projection'

export type LandscapeId = 'mountain-valley' | 'open-prairie'
export const defaultLandscape: LandscapeId = 'open-prairie'

export interface LandscapeDefinition {
  readonly id: LandscapeId
  /** Visual updates may reuse the same scientific rays and sighting histories. */
  readonly appearanceRevision: number
  /** Increment for a changed silhouette, angular projection or heading. */
  readonly obstructionRevision: number
  readonly name: string
  readonly description: string
  /** Measured from the canonical mask, so setup needs only the thumbnail. */
  readonly previewVisiblePercent: number
  readonly previewHighestDeg: number
  readonly illustrative: true
  readonly credit: string
  readonly projection: EquirectangularBand
  /** World azimuth of the horizontal center of the source image. */
  readonly centerAzimuthDeg: number
  /** Canonical PNG under src/assets, identical for every display tier. */
  readonly mask: {
    readonly file: string
    readonly width: number
    readonly height: number
    readonly sha256: string
    /** FNV-1a of the binary obstruction bits after browser canvas readback. */
    readonly packedChecksum: number
  }
  readonly lighting: {
    readonly material: 'mountain' | 'prairie'
    /** Display reference for baked nighttime color. Never an incident-light measurement. */
    readonly ambientLux: number
  }
  readonly framing: {
    readonly azimuth: number
    readonly altitude: number
    readonly fov: number
  }
}

export const landscapes: Readonly<Record<LandscapeId, LandscapeDefinition>> = {
  'mountain-valley': {
    id: 'mountain-valley',
    appearanceRevision: 5,
    obstructionRevision: 4,
    name: 'Mountain Valley',
    description: 'Illustrative valley with sheltered ridges and tall trees.',
    previewVisiblePercent: 91.9,
    previewHighestDeg: 26.74,
    illustrative: true,
    credit: 'Painted mountain panorama with layered blue ridges',
    centerAzimuthDeg: 0,
    projection: band(-54, 36),
    mask: {
      file: 'landscapes/mountain-valley-mask.png',
      width: 8192,
      height: 816,
      sha256: 'aea8eddaf72e83e3a2781c1dce1c1b39f71871e38d6d4f15c82dc259fbc1976c',
      packedChecksum: 0xd0c23628,
    },
    lighting: { material: 'mountain', ambientLux: 0.001 },
    framing: { azimuth: 120, altitude: 4, fov: 36 },
  },
  'open-prairie': {
    id: 'open-prairie',
    appearanceRevision: 4,
    obstructionRevision: 1,
    name: 'Open Prairie',
    description: 'Illustrative prairie with an open southern horizon.',
    previewVisiblePercent: 97.1,
    previewHighestDeg: 7.12,
    illustrative: true,
    credit: 'Painted grassland with procedural trees and grasses',
    centerAzimuthDeg: 0,
    projection: band(-56, 16),
    mask: {
      file: 'landscapes/open-prairie-mask.png',
      width: 8192,
      height: 364,
      sha256: '5979ef3c3728f359d73ae950f86fc93a30f2f99dd3fa1320c21794e51750d241',
      packedChecksum: 0x9fdbc165,
    },
    lighting: { material: 'prairie', ambientLux: 0.0014 },
    framing: { azimuth: 180, altitude: 3, fov: 40 },
  },
}
