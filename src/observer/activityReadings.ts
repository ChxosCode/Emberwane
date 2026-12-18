import { FIELD_ALTITUDE_DEG, FIELD_RADIUS_DEG } from '../simulation/visibility/sightings'

/** Activity is the incoming flux relative to its maximum, not detection probability. */
export function activityLabel(fraction: number) {
  if (fraction > 0 && fraction < 0.001) return '<0.1%'
  return (100 * fraction).toFixed(1) + '%'
}

export function expectedLabel(expected: number) {
  if (expected === 0) return '0'
  return expected < 0.01 ? '<0.01' : expected.toFixed(2)
}

const compass = [
  'North',
  'Northeast',
  'East',
  'Southeast',
  'South',
  'Southwest',
  'West',
  'Northwest',
]
export function compassDirection(azimuthDeg: number) {
  return compass[Math.round(azimuthDeg / 45) % compass.length]!
}
export function fieldDirection(azimuthDeg: number, expanded = false) {
  const direction = compassDirection(azimuthDeg)
  if (expanded)
    return `${direction}, ${azimuthDeg} degrees azimuth, ${FIELD_ALTITUDE_DEG} degrees altitude, ${FIELD_RADIUS_DEG} degrees radius`
  return `${direction} · ${azimuthDeg}° AZ · ${FIELD_ALTITUDE_DEG}° ALT · ${FIELD_RADIUS_DEG}° radius`
}

export const simulationSeedHint = 'The simulation seed determines which meteors occur.'
export const observerSeedHint = 'Determines which meteors the reference observer reports.'
