import { band, type EquirectangularBand } from './projection'

export type PanoramaId = 'mountain-valley' | 'open-prairie'
export type LandscapeId = 'open-sky' | PanoramaId
// Historical guides and research recipes retain their original painted foreground.
export const defaultLandscape: PanoramaId = 'open-prairie'

interface LandscapeBase {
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
  readonly framing: {
    readonly azimuth: number
    readonly altitude: number
    readonly fov: number
  }
}

interface PanoramaDefinition extends LandscapeBase {
  readonly id: PanoramaId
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
}

interface ClearDefinition extends LandscapeBase {
  readonly id: 'open-sky'
}

export type LandscapeDefinition = PanoramaDefinition | ClearDefinition

export const panoramas: Readonly<Record<PanoramaId, PanoramaDefinition>> = {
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
      sha256: '3e5765894711420f56de84826b8697d714704a089b30a79575761f18c4eeb300',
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
      sha256: '77147448e3e4f12b03547d0f60cfc01a670cc2ef8200bb58f4b00f1bb56fa513',
      packedChecksum: 0x9fdbc165,
    },
    lighting: { material: 'prairie', ambientLux: 0.0014 },
    framing: { azimuth: 180, altitude: 3, fov: 40 },
  },
}

// Open Sky is a deliberate, unobstructed horizon with no source images.
// Missing or invalid panoramas must still interrupt the requested transition.
export const landscapes = {
  'open-sky': {
    id: 'open-sky',
    appearanceRevision: 1,
    obstructionRevision: 1,
    name: 'Open Sky',
    description: 'An unobstructed view down to the astronomical horizon.',
    previewVisiblePercent: 100,
    previewHighestDeg: 0,
    illustrative: true,
    credit: 'No foreground terrain',
    framing: { azimuth: 180, altitude: 3, fov: 40 },
  },
  ...panoramas,
} as const satisfies Readonly<Record<LandscapeId, LandscapeDefinition>>
