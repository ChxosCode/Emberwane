import { ecefDirectionToEnu, ecefToEnu, geodeticToEcef, type ObserverSite } from './earth'
import { eciToEcef, ephemerisAt, galacticToEci } from './ephemeris'
import {
  enuToHorizontal,
  equatorialToEci,
  rotate,
  transformBasis,
  wrapDegrees,
  type Basis,
} from './frames'
import { geminidShower, type ShowerDefinition } from '../simulation/showers'
import { calendarRadiant, type Equatorial } from './radiant'
import { utcAt } from './time'

export interface Observation {
  readonly exploration?: import('../exploration/seasons').Exploration
  readonly epochUtcMs: number
  readonly site: ObserverSite
}

export function equatorialToHorizontal(direction: Equatorial, eciToEnu: Basis) {
  return enuToHorizontal(rotate(equatorialToEci(direction), eciToEnu))
}

/** One absolute sample of the astronomical environment. No UI, camera or mutable clock. */
export function observeAt(
  { epochUtcMs, site, exploration }: Observation,
  elapsedSeconds: number,
  shower: ShowerDefinition = geminidShower,
) {
  const sky = ephemerisAt(utcAt(epochUtcMs, elapsedSeconds))
  const observerEcefKm = geodeticToEcef(site)
  const eciToEnu = transformBasis(sky.eciToEcefBasis, (axis) => ecefDirectionToEnu(axis, site))
  const galacticToEnu = transformBasis(galacticToEci, (axis) => rotate(axis, eciToEnu))
  const calendar = calendarRadiant(sky.solarLongitudeJ2000Deg, shower.guide.calendar)
  const radiant = calendar && { ...calendar, ...equatorialToHorizontal(calendar, eciToEnu) }
  const sunEnu = ecefToEnu(eciToEcef(sky.sunEciKm, sky), site)
  return {
    ...sky,
    ...(exploration && { exploration }),
    site,
    observerEcefKm,
    eciToEnu,
    galacticToEnu,
    localSiderealDeg: wrapDegrees(sky.gastDeg + site.longitudeDeg),
    sun: enuToHorizontal(sunEnu),
    shower,
    radiant,
    // Legacy callers use this property on Geminid observations only.
    geminids: shower.id === geminidShower.id ? radiant : null,
  }
}

export type SkySnapshot = ReturnType<typeof observeAt>
