import type { ObserverSite } from '../astronomy/earth'
import { observeAt } from '../astronomy/observation'
import { civilDay } from './civil'

const phase = (altitude: number) =>
  altitude >= 0
    ? 'Daylight'
    : altitude >= -6
      ? 'Civil twilight'
      : altitude >= -12
        ? 'Nautical twilight'
        : altitude >= -18
          ? 'Astronomical twilight'
          : 'Night'
const color = (altitude: number) =>
  altitude < -18
    ? '#263144'
    : altitude < -12
      ? '#3c5274'
      : altitude < -6
        ? '#8a8392'
        : altitude < 0
          ? '#d09576'
          : altitude < 3
            ? '#e4b789'
            : altitude < 10
              ? '#adbdd1'
              : '#8ab8dc'

/** Use the same geometric solar altitude as the sky. Clouds, terrain and
 * display overrides never alter this astronomical reference. */
export function solarPhase(site: ObserverSite, utcMs: number) {
  return phase(observeAt({ epochUtcMs: utcMs, site }, 0).sun.altitudeDeg)
}

export function daylightStrip(site: ObserverSite, date: string, zone: string) {
  const day = civilDay(date, zone)
  if (!day) return null
  return { ...day, gradient: daylightGradient(site, day.start, day.end) }
}

/** A span can cross local midnight, a clock change or two simultaneous stops. */
export function daylightGradient(site: ObserverSite, start: number, end: number) {
  const colors = []
  const samples = Math.max(1, Math.ceil((end - start) / 900000))
  for (let i = 0; i <= samples; i++) {
    const epochUtcMs = start + ((end - start) * i) / samples
    colors.push(color(observeAt({ epochUtcMs, site }, 0).sun.altitudeDeg))
  }
  return 'linear-gradient(to right,' + colors.join(',') + ')'
}
