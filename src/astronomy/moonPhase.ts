import { AstroTime, MoonPhase } from 'astronomy-engine'
import { J2000_JD } from './time'

// The Moon's illuminated fraction alone cannot distinguish waxing and
// waning. Use the geocentric longitude difference for the conventional name.
export function moonPhaseName(jdTt: number) {
  const angle = MoonPhase(AstroTime.FromTerrestrialTime(jdTt - J2000_JD))
  const quarter = Math.round(angle / 90)
  // Reserve the principal phases for conjunction, opposition and quadrature
  // to the nearest tenth of a degree.
  if (Math.abs(angle - quarter * 90) < 0.05)
    return ['New moon', 'First quarter', 'Full moon', 'Last quarter'][quarter % 4]!
  if (angle < 90) return 'Waxing crescent'
  if (angle < 180) return 'Waxing gibbous'
  if (angle < 270) return 'Waning gibbous'
  return 'Waning crescent'
}
