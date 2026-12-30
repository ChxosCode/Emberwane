/** Simulation epochs are UTC Unix milliseconds. Durations are SI seconds on
 * the JS time line (86400 seconds per day, no separately addressable 23:59:60). */
// Inclusive and exclusive bounds for civil navigation and new observations.
// Internal ephemerides can sample adjoining moments for exposure and daylight.
export const firstUtcMs = Date.UTC(1900, 0, 1)
export const afterLastUtcMs = Date.UTC(2101, 0, 1)
export const MS_PER_DAY = 86_400_000
export const J2000_JD = 2_451_545
// The same Julian date number on the UTC scale. The J2000 epoch itself uses TT.
export const J2000_NOON_UTC_MS = Date.UTC(2000, 0, 1, 12)

// IERS Bulletin C 72. Each effective Modified Julian Date increases TAI−UTC
// by one second from 10 s at 1972-01-01 through 37 s at 2017-01-01.
// https://hpiers.obspm.fr/iers/bul/bulc/Leap_Second.dat
const effectiveMjd = [
  41317, 41499, 41683, 42048, 42413, 42778, 43144, 43509, 43874, 44239, 44786, 45151, 45516, 46247,
  47161, 47892, 48257, 48804, 49169, 49534, 50083, 50630, 51179, 53736, 54832, 56109, 57204, 57754,
]

/** Hold the most recent announced offset for future dates. Before 1972
 * callers use the ephemeris ΔT model. TT = TAI + 32.184 seconds. */
export function ttMinusUtcSeconds(utcMs: number): number | null {
  const mjd = Math.floor(utcMs / MS_PER_DAY) + 40587
  const count = effectiveMjd.findIndex((start) => start > mjd)
  if (count === 0) return null
  return 32.184 + 9 + (count === -1 ? effectiveMjd.length : count)
}

export function utcAt(epochUtcMs: number, elapsedSeconds: number) {
  const utcMs = epochUtcMs + elapsedSeconds * 1000
  if (!Number.isFinite(utcMs) || Math.abs(utcMs) > 8.64e15) {
    throw new RangeError('Time is outside the supported UTC range')
  }
  return utcMs
}

export function julianDateUtc(utcMs: number) {
  return J2000_JD + (utcMs - J2000_NOON_UTC_MS) / MS_PER_DAY
}

/** Interpret the two date and time fields in UTC, regardless of browser time zone. */
export function parseUtc(date: string, time: string) {
  const iso = date + 'T' + time + (time.length === 5 ? ':00Z' : 'Z')
  const ms = Date.parse(iso)
  // Reject normalization of impossible dates such as Feb 30 and 24:00.
  if (!Number.isFinite(ms) || new Date(ms).toISOString().replace('.000Z', 'Z') !== iso) {
    throw new RangeError('Enter a valid UTC date and time')
  }
  return ms
}
