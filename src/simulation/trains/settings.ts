import type { TrainSettings } from './types'

export const trainVersion = 1
function wind(eastMS: number, northMS: number) {
  return Object.freeze({ eastMS, northMS })
}

/** Synthetic local winds at geodetic heights 85, 90 and 95 km. */
export const windProfiles = Object.freeze({
  still: Object.freeze([wind(0, 0), wind(0, 0), wind(0, 0)] as const),
  east: Object.freeze([wind(30, 0), wind(30, 0), wind(30, 0)] as const),
  shear: Object.freeze([wind(-20, 5), wind(30, -10), wind(-15, 12)] as const),
})

export const defaultTrain: TrainSettings = Object.freeze({
  centerKm: 90,
  spreadKm: 3.5,
  ozone: 1,
  wind: windProfiles.shear,
  radiusM: 15,
  diffusivity: 60,
  afterglow: 1,
  afterglowS: 2,
  persistent: 1,
  riseS: 6,
  decayS: 140,
})

export function checkSettings(s: TrainSettings) {
  if (!(
    Number.isFinite(s.centerKm) &&
    s.centerKm >= 0 &&
    s.centerKm <= 120 &&
    [s.radiusM, s.spreadKm, s.afterglowS, s.riseS, s.decayS].every(
      (x) => Number.isFinite(x) && x > 0,
    ) &&
    [s.diffusivity, s.ozone, s.afterglow, s.persistent].every(
      (x) => Number.isFinite(x) && x >= 0,
    ) &&
    s.wind.length === 3 &&
    s.wind.every((v) => Number.isFinite(v.eastMS) && Number.isFinite(v.northMS))
  ))
    throw new RangeError('Invalid train settings')
}

/** Smoothly join three measured-in-m/s controls. Keep the extreme winds
 * beyond the outer nodes instead of extrapolating an unbounded gradient. */
export function windAt(wind: TrainSettings['wind'], heightKm: number) {
  if (heightKm <= 85) return wind[0]
  if (heightKm >= 95) return wind[2]
  const low = heightKm < 90
  const a = low ? wind[0] : wind[1]
  const b = low ? wind[1] : wind[2]
  const t = (heightKm - (low ? 85 : 90)) / 5
  const mix = t * t * (3 - 2 * t)
  return {
    eastMS: a.eastMS + (b.eastMS - a.eastMS) * mix,
    northMS: a.northMS + (b.northMS - a.northMS) * mix,
  }
}
