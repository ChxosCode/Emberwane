import type { FlashSettings } from '../illumination/types'

// Ground-relative heights in km. Optical depth is dimensionless. A local
// extinction value already accounts for site altitude. The radius changes
// the geometry, never the specified amount of air above the observer.
export interface AirControls {
  molecules: number
  aerosols: number
  ozone: number
  albedo: number
  directionality: number
  aerosolHeight: number
  ground: number
}
export const normalAir: Readonly<AirControls> = Object.freeze({
  molecules: 1,
  aerosols: 1,
  ozone: 1,
  albedo: 0.9,
  directionality: 0.7,
  aerosolHeight: 1.2,
  ground: 0.1,
})
export type Bands = readonly [number, number, number]
export const tauPerMag = 0.4 * Math.LN10
export interface AirProfile extends Readonly<AirControls> {
  readonly radius: number
  readonly extinction: number
  readonly molecularDepth: number
  readonly aerosolDepth: number
  readonly ozoneDepth: number
  readonly molecularRGB: Bands
  readonly aerosolRGB: Bands
  readonly ozoneRGB: Bands
}
function rgb(t: number, r: number, b: number): Bands {
  return Object.freeze([r * t, t, b * t] as const)
}

export function airProfile(
  k: number,
  elevationM: number,
  settings: Readonly<AirControls> = normalAir,
): AirProfile {
  const { molecules, aerosols, ozone, albedo, directionality, aerosolHeight, ground } = settings
  if (
    ![
      k,
      elevationM,
      molecules,
      aerosols,
      ozone,
      albedo,
      directionality,
      aerosolHeight,
      ground,
    ].every(Number.isFinite) ||
    Math.min(k, molecules, aerosols, ozone, albedo, directionality, ground) < 0 ||
    albedo > 1 ||
    ground > 1 ||
    directionality >= 1 ||
    aerosolHeight <= 0
  )
    throw new RangeError('Invalid optical profile')
  // Keep the nominal aerosol fraction of the existing flash calibration
  // at k=.20. At clearer settings reduce the non-aerosol column as needed.
  const tau = k * tauPerMag
  const dry = 0.2 * tauPerMag * 0.543
  const fraction = Math.min(1, tau / dry)
  const molecularDepth = (dry - 0.015) * fraction * molecules
  const ozoneDepth = 0.015 * fraction * ozone
  const aerosolDepth = Math.max(0, tau - dry) * aerosols
  // Three representative bands for color only. Their vertical integrals
  // are distinct from the independently calibrated broadband readings.
  return Object.freeze({
    ...settings,
    radius: 6371 + Math.max(0, elevationM * 0.001),
    extinction:
      settings === normalAir ? k : (molecularDepth + ozoneDepth + aerosolDepth) / tauPerMag,
    molecularDepth,
    aerosolDepth,
    ozoneDepth,
    molecularRGB: rgb(molecularDepth / 8, 0.42, 2.44),
    aerosolRGB: rgb(aerosolDepth / aerosolHeight, 0.94, 1.085),
    ozoneRGB: rgb(ozoneDepth / 15, 0.35, 0.045),
  })
}

// The existing finite flash solver divides the local broadband extinction
// between two effective components. Keep its reference phase law and albedo.
export function flashForAir(settings: FlashSettings, air: AirProfile | null): FlashSettings {
  if (!air || settings.localAir) return settings
  const aerosolShare = air.extinction ? air.aerosolDepth / (tauPerMag * air.extinction) : 0
  if (
    Math.abs(aerosolShare - settings.aerosolShare) < 1e-12 &&
    settings.scaleHeightKm === air.aerosolHeight &&
    settings.directionality === air.directionality
  )
    return settings
  return {
    ...settings,
    aerosolShare,
    directionality: air.directionality,
    scaleHeightKm: air.aerosolHeight,
  }
}
