import { AstroTime, GeoMoon, KM_PER_AU } from 'astronomy-engine'
import { ecefToEnu } from './earth'
import { eciToEcef } from './ephemeris'
import { DEG, enuToHorizontal, rotate } from './frames'
import type { SkySnapshot } from './observation'
import { J2000_JD } from './time'
import { dot, magnitude, subtract } from './vector'

const MOON_RADIUS_KM = 1737.4

/** Geometric disk and phase at the observer. All vectors use the sky's TT
 * instant and J2000 axes before the shared site rotation. */
export function lunarAt(sky: SkySnapshot) {
  const time = AstroTime.FromTerrestrialTime(sky.jdTt - J2000_JD)
  const { x, y, z } = GeoMoon(time)
  const moonEciKm = { x: x * KM_PER_AU, y: y * KM_PER_AU, z: z * KM_PER_AU }
  const enu = ecefToEnu(eciToEcef(moonEciKm, sky), sky.site)
  const distanceKm = magnitude(enu)
  const toSun = rotate(subtract(sky.sunEciKm, moonEciKm), sky.eciToEnu)
  const sunRange = magnitude(toSun)
  const sunDirectionEnu = { x: toSun.x / sunRange, y: toSun.y / sunRange, z: toSun.z / sunRange }
  // Phase angle is measured at the Moon, between the Sun and the site.
  const cosPhase = Math.max(-1, Math.min(1, -dot(enu, sunDirectionEnu) / distanceKm))
  return {
    ...enuToHorizontal(enu),
    distanceKm,
    diameterDeg: (2 * Math.asin(MOON_RADIUS_KM / distanceKm)) / DEG,
    phaseDeg: Math.acos(cosPhase) / DEG,
    fraction: (1 + cosPhase) / 2,
    sunDirectionEnu,
  }
}
